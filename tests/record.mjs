// Records the board in use (open-board, watch-board, ack-incident) against the live API, with one real Ack.
// The recorder draws a pointer dot and an elapsed-time tag (headless video has no pointer); the board is
// unchanged. Writes the video and a JSON of marks (ms from the start of the video) and the ack reply.
// Usage: node tests/record.mjs <board url> <out dir> <timezone> <locale>
import { chromium } from 'playwright';
import fs from 'node:fs';
const [url, outDir, timezoneId, locale] = process.argv.slice(2);
const browser = await chromium.launch(process.env.PW_EXE ? { executablePath: process.env.PW_EXE } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: outDir, size: { width: 1280, height: 720 } }, timezoneId, locale });
await ctx.addInitScript(() => {
  const start = Number(sessionStorage.getItem('rec-start') || Date.now());
  sessionStorage.setItem('rec-start', String(start));
  addEventListener('DOMContentLoaded', () => {
    const dot = Object.assign(document.createElement('div'), { id: 'rec-dot' });
    dot.style.cssText = 'position:fixed;left:-40px;top:-40px;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;background:rgba(10,98,208,.55);border:2px solid #0a62d0;pointer-events:none;z-index:99999;transition:transform .15s';
    const tag = Object.assign(document.createElement('div'), { id: 'rec-tag' });
    tag.style.cssText = 'position:fixed;right:12px;bottom:10px;font:12px ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.6);padding:3px 8px;border-radius:4px;pointer-events:none;z-index:99999';
    document.body.append(dot, tag);
    addEventListener('mousemove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', () => { dot.style.transform = 'scale(1.8)'; setTimeout(() => (dot.style.transform = ''), 250); }, true);
    const pad = (n) => String(n).padStart(2, '0');
    setInterval(() => { const s = Math.floor((Date.now() - start) / 1000); tag.textContent = `recorder · ${pad(Math.floor(s / 60))}:${pad(s % 60)} · ${Intl.DateTimeFormat().resolvedOptions().timeZone}`; }, 200);
  });
});
const page = await ctx.newPage();
const t0 = Date.now();
const marks = { url, timezoneId, locale };
const mark = (name) => { marks[name] = Date.now() - t0; console.log(name, marks[name]); };
page.on('console', (m) => { if (m.text().startsWith('ack ')) { marks.ackConsole = m.text(); mark('ackLogged'); } });
page.on('response', async (r) => { if (r.url().includes('/ack?')) { try { marks.ackReply = await r.json(); } catch {} } });
mark('goto');
await page.goto(url);
await page.locator('[data-testid="incident-row"]').first().waitFor();
mark('listLoaded');
marks.sha = await page.locator('meta[name="build"]').getAttribute('content');
await page.mouse.move(640, 600);
await page.waitForTimeout(4000);
// watch-board: wait for a new incident at the top
const firstBefore = await page.locator('[data-testid="incident-row"]').first().getAttribute('data-id');
await page.waitForFunction((id) => document.querySelector('[data-testid="incident-row"]')?.dataset.id !== id, firstBefore, { timeout: 60000 });
mark('newArrival');
marks.arrivedId = await page.locator('[data-testid="incident-row"]').first().getAttribute('data-id');
await page.waitForTimeout(3000);
// ack-incident: ack the newest sev1 on the board
const row = page.locator('[data-testid="incident-row"].sev1').first();
marks.ackTarget = await row.getAttribute('data-id');
const box = await row.locator('[data-testid="ack"]').boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
await page.waitForTimeout(700);
mark('ackClick');
await page.mouse.down(); await page.mouse.up();
await page.locator(`[data-testid="incident-row"][data-id="${marks.ackTarget}"] [data-testid="acked"]`).waitFor();
mark('ackedShown');
await page.mouse.move(640, 650, { steps: 15 });
// keep watching: the mark survives refreshes and the next arrival
const top = await page.locator('[data-testid="incident-row"]').first().getAttribute('data-id');
await page.waitForFunction((id) => document.querySelector('[data-testid="incident-row"]')?.dataset.id !== id, top, { timeout: 60000 }).catch(() => {});
mark('secondArrival');
await page.waitForTimeout(4000);
marks.ackedStill = await page.locator(`[data-testid="incident-row"][data-id="${marks.ackTarget}"] [data-testid="acked"]`).count();
mark('end');
const video = page.video();
await ctx.close();
marks.video = await video.path();
await browser.close();
fs.writeFileSync(`${outDir}/marks.json`, JSON.stringify(marks, null, 2));
