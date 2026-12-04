// Local check of the four issues against the live incident API. Ack calls are intercepted (fake receipt),
// so testing makes no real acks. Usage: node tests/check.mjs http://localhost:4173
import { chromium } from 'playwright';
const url = process.argv[2] || 'http://localhost:4173';
const ok = (c, m) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${m}`); if (!c) process.exitCode = 1; };
const browser = await chromium.launch(process.env.PW_EXE ? { executablePath: process.env.PW_EXE } : {});

// empty board: an API answer with no incidents shows the empty state, not the loader
{
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.route('**/incidents?**', async (r) => { const res = await r.fetch(); const j = await res.json(); r.fulfill({ response: res, json: { ...j, incidents: [] } }); });
  await page.goto(url);
  await page.locator('[data-testid="empty"]').waitFor({ state: 'visible' });
  ok(await page.locator('[data-testid="loader"]:visible').count() === 0, 'empty feed: empty state shows, loader gone');
  await ctx.close();
}

// open-board, loader, build sha, local times (Auckland, en-NZ)
for (const [tz, locale] of [['Pacific/Auckland', 'en-NZ'], ['Europe/Berlin', 'de-DE'], ['America/New_York', 'en-US']]) {
  const ctx = await browser.newContext({ timezoneId: tz, locale });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  let ackCalls = 0;
  await page.route('**/ack?**', (r) => { ackCalls++; r.fulfill({ json: { id: new URL(r.request().url()).searchParams.get('id'), ackedAt: new Date().toISOString(), receipt: 'FAKE' } }); });
  await page.route('**/incidents?**', async (r) => { await new Promise((s) => setTimeout(s, 600)); r.continue(); });
  await page.goto(url);
  const loaderAtOpen = await page.locator('[data-testid="loader"]').isVisible();
  await page.locator('[data-testid="incident-row"]').first().waitFor();
  ok(loaderAtOpen, `${tz}: loader visible on open`);
  ok(await page.locator('[data-testid="loader"]').count() === 0, `${tz}: loader gone once incidents load`);
  const meta = await page.locator('meta[name="build"]').getAttribute('content');
  const foot = await page.locator('[data-testid="build-sha"]').textContent();
  ok(/^[0-9a-f]{40}$/.test(meta) && meta === foot, `${tz}: build sha in meta and footer (${meta.slice(0, 7)})`);
  const t = page.locator('[data-testid="incident-row"] time').last();
  console.log(`      ${tz} ${locale}: ${await t.getAttribute('datetime')} -> "${await t.textContent()}" (${await t.getAttribute('title')})`);
  if (tz === 'Pacific/Auckland') {
    // watch-board: a new incident appears at the top without reload
    const firstBefore = await page.locator('[data-testid="incident-row"]').first().getAttribute('data-id');
    const n0 = await page.locator('[data-testid="incident-row"]').count();
    // ack the second row, then wait for an arrival and check the mark survives refreshes
    const target = page.locator('[data-testid="incident-row"]').nth(1);
    const targetId = await target.getAttribute('data-id');
    await target.locator('[data-testid="ack"]').click();
    const confirmText = await page.locator('[data-testid="confirm"]:visible').innerText();
    ok(confirmText.includes(targetId) && ackCalls === 0, `confirm names ${targetId}, nothing sent yet`);
    await page.locator('[data-testid="confirm-cancel"]').click();
    ok(await page.locator('[data-testid="confirm"]:visible').count() === 0 && ackCalls === 0, 'cancel closes the confirm and sends nothing');
    await target.locator('[data-testid="ack"]').click();
    await page.locator('[data-testid="confirm-ack"]').click();
    await page.locator(`[data-testid="incident-row"][data-id="${targetId}"] [data-testid="acked"]`).waitFor();
    ok(ackCalls === 1, `ack sent once for ${targetId} after confirm`);
    await page.waitForFunction((n) => document.querySelectorAll('[data-testid="incident-row"]').length > n, n0, { timeout: 40000 });
    const firstAfter = await page.locator('[data-testid="incident-row"]').first().getAttribute('data-id');
    ok(firstAfter !== firstBefore, `new incident ${firstAfter} at the top without reload (was ${firstBefore})`);
    ok(await page.locator(`[data-testid="incident-row"][data-id="${targetId}"] [data-testid="acked"]`).count() === 1, `acked mark on ${targetId} survives refresh`);
    const ids = await page.locator('[data-testid="incident-row"]').evaluateAll((els) => els.map((e) => e.querySelector('time').getAttribute('datetime')));
    ok(ids.every((d, i) => i === 0 || Date.parse(ids[i - 1]) >= Date.parse(d)), 'newest first');
    await page.screenshot({ path: '../probe/auckland.png', fullPage: true });
  }
  ok(errors.length === 0, `${tz}: no page errors ${errors.join('; ')}`);
  await ctx.close();
}
await browser.close();
