import { fetchIncidents, ack } from './api.js';
import { SESSION } from './config.js';
import { localTime, zoneName } from './times.js';

// SCHED-4511..4514 (plan R1–R5) and product's decision of 2026-12-04 (R2b): Ack asks to confirm, and the
// confirm names the incident id. Rows are keyed by incident id and kept between refreshes, so a refresh
// never wipes an acked mark or an Ack in flight; new incidents still land live at the top (R1).

const REFRESH_MS = 2000; // R4
const board = document.querySelector('[data-testid="board"]');
const list = board.querySelector('[data-testid="incident-list"]');
const empty = board.querySelector('[data-testid="empty"]');
const errorBox = document.getElementById('error');
const status = document.getElementById('status');
const confirmBox = document.getElementById('confirm');
let confirming = null; // the incident id the open confirm names; fixed when it opens, rows may move under it

const incidents = new Map(); // id -> incident
const rows = new Map(); // id -> <li>
const ackKey = `sched-prod-board:acked:${SESSION.slice(-24)}`;
const acked = new Map(loadAcked()); // id -> ackedAt (this browser's acks; the API has no ack state to read)
let loaded = false;

function loadAcked() {
  try {
    return Object.entries(JSON.parse(localStorage.getItem(ackKey) || '{}'));
  } catch {
    return [];
  }
}
function saveAcked() {
  try {
    localStorage.setItem(ackKey, JSON.stringify(Object.fromEntries(acked)));
  } catch {
    /* private mode: the mark still holds for this page */
  }
}

function el(tag, attrs = {}, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text; // API text never goes in as HTML
  return node;
}

function newestFirst(a, b) {
  return Date.parse(b.openedAt) - Date.parse(a.openedAt) || String(b.id).localeCompare(String(a.id));
}

function buildRow(i) {
  const li = el('li', { 'data-testid': 'incident-row', 'data-id': i.id });
  li.addEventListener('animationend', () => li.classList.remove('new'));
  li.append(
    el('span', { class: 'id' }),
    el('span', { class: 'sev' }),
    el('span', { class: 'what' }),
    el('time'),
    el('span', { class: 'action' }),
  );
  return li;
}

function fillRow(li, i) {
  li.className = `row ${i.severity}${acked.has(i.id) ? ' is-acked' : ''}${li.classList.contains('new') ? ' new' : ''}`;
  li.querySelector('.id').textContent = i.id;
  li.querySelector('.sev').textContent = i.severity;
  li.querySelector('.what').textContent = `${i.service} · ${i.region} · ${i.summary}`;
  const t = li.querySelector('time');
  if (t.getAttribute('datetime') !== i.openedAt) {
    t.setAttribute('datetime', i.openedAt); // full UTC value stays in the attribute (R5)
    t.textContent = localTime(i.openedAt);
    t.title = `${i.openedAt} (UTC) · shown in ${zoneName(i.openedAt)}`;
  }
  fillAction(li, i.id);
}

function fillAction(li, id) {
  const slot = li.querySelector('.action');
  const ackedAt = acked.get(id);
  if (ackedAt) {
    if (!slot.querySelector('[data-testid="acked"]')) {
      slot.replaceChildren(el('span', { 'data-testid': 'acked', class: 'acked', title: `acked ${localTime(ackedAt)} (${ackedAt} UTC)` }, '✓ Acked'));
    }
    return;
  }
  if (!slot.querySelector('[data-testid="ack"]')) {
    const btn = el('button', { type: 'button', 'data-testid': 'ack', 'aria-label': `Ack ${id}` }, 'Ack');
    btn.addEventListener('click', () => askToConfirm(id));
    slot.replaceChildren(btn);
  }
}

// R2b: the click only opens the confirm. It names the id of the row whose button got the click, so a click
// that landed on a row that just moved under the pointer shows the wrong id before anything is sent.
function askToConfirm(id) {
  const i = incidents.get(id);
  if (!i || acked.has(id)) return;
  confirming = id;
  confirmBox.querySelectorAll('.confirm-id').forEach((n) => (n.textContent = id));
  confirmBox.querySelector('.confirm-what').textContent = `${i.severity} · ${i.service} · ${i.region} · ${i.summary} · opened ${localTime(i.openedAt)}`;
  if (!confirmBox.open) confirmBox.showModal();
  confirmBox.querySelector('[data-testid="confirm-ack"]').focus();
}
function closeConfirm() {
  confirming = null;
  if (confirmBox.open) confirmBox.close();
}
confirmBox.querySelector('[data-testid="confirm-cancel"]').addEventListener('click', closeConfirm);
confirmBox.addEventListener('cancel', () => (confirming = null)); // Escape
confirmBox.querySelector('[data-testid="confirm-ack"]').addEventListener('click', () => {
  const id = confirming;
  closeConfirm();
  const li = rows.get(id);
  const btn = li?.querySelector('[data-testid="ack"]');
  if (li && btn) onAck(li, id, btn);
});

async function onAck(li, id, btn) {
  btn.disabled = true;
  btn.textContent = 'Acking…';
  li.querySelector('.ack-error')?.remove();
  try {
    const reply = await ack(id); // api.js keeps and logs the receipt
    acked.set(id, reply.ackedAt || new Date().toISOString());
    saveAcked();
    li.classList.add('is-acked');
    fillAction(li, id);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Ack';
    li.querySelector('.action').append(el('span', { class: 'ack-error', role: 'alert' }, 'Ack failed, try again'));
    console.error(err);
  }
}

function render(fresh) {
  const sorted = [...incidents.values()].sort(newestFirst);
  sorted.forEach((i, index) => {
    let li = rows.get(i.id);
    if (!li) {
      li = buildRow(i);
      rows.set(i.id, li);
      if (loaded) li.classList.add('new'); // arrivals after the first load flash once
    }
    fillRow(li, i);
    if (fresh.has(i.id) && loaded) li.classList.add('new');
    if (list.children[index] !== li) list.insertBefore(li, list.children[index] || null);
  });
  empty.hidden = sorted.length > 0;
  list.hidden = sorted.length === 0;
}

async function refresh() {
  try {
    const page = await fetchIncidents();
    const fresh = new Set();
    for (const i of page.incidents || []) {
      if (!incidents.has(i.id)) fresh.add(i.id);
      incidents.set(i.id, i);
    }
    render(fresh);
    if (!loaded) {
      board.querySelector('[data-testid="loader"]')?.remove(); // R3: gone once incidents load
      loaded = true;
    }
    errorBox.hidden = true;
    status.textContent = `live · updated ${new Date(page.updatedAt || Date.now()).toLocaleTimeString()}`;
  } catch (err) {
    errorBox.textContent = `Can't reach the incident API, retrying every ${REFRESH_MS / 1000} s. ${loaded ? 'The list below may be out of date.' : ''}`;
    errorBox.hidden = false;
    status.textContent = 'not updating';
    console.error(err);
  } finally {
    setTimeout(refresh, REFRESH_MS); // R4: one request at a time, 2 s apart, while the page is open
  }
}

refresh();
