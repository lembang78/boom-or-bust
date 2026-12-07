// BOOM OR BUST v1 smoke test — headless Chromium via playwright-core.
// Usage: npm run test:smoke   (starts `vite dev`, runs checks, kills it)
// Exit 0 = all checks pass, 1 = any failure. No console errors allowed.

import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = fileURLToPath(new URL('..', import.meta.url));
const VITE_ENTRY = path.join(PROJECT, 'node_modules', 'vite', 'bin', 'vite.js');
const BROWSER_CANDIDATES = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  process.env.CHROME_PATH,
  ...(process.platform === 'win32'
    ? [
        process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Google', 'Chrome', 'Application', 'chrome.exe'),
        process.env.ProgramFiles && path.join(process.env.ProgramFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        process.env['ProgramFiles(x86)'] && path.join(process.env['ProgramFiles(x86)'], 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      ]
    : []),
  chromium.executablePath(),
].filter(Boolean);
const CHROME = BROWSER_CANDIDATES.find((candidate) => fs.existsSync(candidate)) || chromium.executablePath();

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(proc, baseUrl, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(baseUrl);
      if (res.ok) return true;
    } catch { /* not up yet */ }
    if (proc.exitCode !== null) throw new Error(`dev server exited early (code ${proc.exitCode})`);
    await sleep(400);
  }
  throw new Error('dev server did not come up in time');
}

async function findFreePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const address = probe.address();
  if (!address || typeof address === 'string') throw new Error('could not find a free port');
  await new Promise((resolve, reject) => {
    probe.close((error) => error ? reject(error) : resolve());
  });
  return address.port;
}

async function main() {
  if (!fs.existsSync(CHROME)) {
    throw new Error(`Chromium browser not found. Install it with "npx playwright install chromium" or set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH or CHROME_PATH.`);
  }
  const port = await findFreePort();
  const baseUrl = `http://127.0.0.1:${port}/`;
  const server = spawn(process.execPath, [VITE_ENTRY, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: PROJECT,
    stdio: 'ignore',
  });
  let browser = null;
  const consoleErrors = [];
  try {
    await waitForServer(server, baseUrl);
    browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.message}`));

    const state = () => page.evaluate(() => window.__boom.state());
    // Convert game coords (960x540) to page coords via the canvas box.
    const toPage = async (gx, gy) => {
      const box = await page.locator('#game').boundingBox();
      if (!box) throw new Error('no canvas box');
      return { x: box.x + (gx / 960) * box.width, y: box.y + (gy / 540) * box.height };
    };
    const clickGame = async (gx, gy) => {
      const p = await toPage(gx, gy);
      await page.mouse.move(p.x, p.y);
      await page.mouse.click(p.x, p.y);
    };

    // 1. Page loads.
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menu:not(.hidden)', { timeout: 8000 });
    check('page loads, menu visible', await page.locator('#game').isVisible());
    check('menu shows Top 5 section', (await page.locator('#menu-top5').textContent())?.includes('TOP 5') ?? false);

    // 2. Start the round.
    await page.click('#start-btn');
    await sleep(400);
    let s = await state();
    check('round starts (phase=playing)', s.phase === 'playing', `phase=${s.phase}`);
    check('HUD visible', await page.locator('#hud:not(.hidden)').isVisible());

    // 3. Click one normal orb -> pot 10. (orbs<=1: a fresh spawn may appear.)
    await page.evaluate(() => window.__boom.clear());
    const orb1 = await page.evaluate(() => window.__boom.spawn('normal', 300, 270));
    await clickGame(orb1.x, orb1.y);
    await sleep(200);
    s = await state();
    check('click orb chains into pot (pot=10)', s.pot === 10 && s.orbs.length <= 1, `pot=${s.pot} orbs=${s.orbs.length}`);

    // 4. Bank secures the pot.
    await page.evaluate(() => window.__boom.bank());
    await sleep(150);
    s = await state();
    check('bank secures pot (banked=10, pot=0, mult=1)', s.banked === 10 && s.pot === 0 && s.mult === 1,
      `banked=${s.banked} pot=${s.pot} mult=${s.mult}`);

    // 5. Three clustered normals chain together (pot=30, mult grows to 2).
    await page.evaluate(() => window.__boom.clear());
    await page.evaluate(() => window.__boom.spawn('normal', 300, 270));
    await page.evaluate(() => window.__boom.spawn('normal', 340, 270));
    await page.evaluate(() => window.__boom.spawn('normal', 380, 270));
    await clickGame(300, 270);
    await sleep(200);
    s = await state();
    check('3-orb chain (pot=30, mult=2)', s.pot === 30 && s.mult === 2 && s.orbs.length <= 1,
      `pot=${s.pot} mult=${s.mult} orbs=${s.orbs.length} (<=1 allows a fresh spawn)`);
    check('chain feedback scales with chain size', s.lastChainSize === 3 && s.lastChainShake >= 6,
      `size=${s.lastChainSize} shake=${s.lastChainShake}`);
    check('push window active after chain', s.pot > 0, `pot=${s.pot}`);

    // 6. Multiplier grows every three successful chains after the first push.
    await page.evaluate(() => {
      window.__boom.clear();
      const orb = window.__boom.spawn('normal', 500, 270);
      window.__boom.click(orb.x, orb.y);
    });
    await sleep(200);
    s = await state();
    check('first follow-up chain holds multiplier at 2', s.pot === 50 && s.mult === 2, `pot=${s.pot} mult=${s.mult}`);
    await page.evaluate(() => {
      window.__boom.clear();
      const orb = window.__boom.spawn('normal', 500, 270);
      window.__boom.click(orb.x, orb.y);
    });
    await sleep(200);
    s = await state();
    check('second follow-up chain holds multiplier at 2', s.pot === 70 && s.mult === 2, `pot=${s.pot} mult=${s.mult}`);
    await page.evaluate(() => {
      window.__boom.clear();
      const orb = window.__boom.spawn('normal', 500, 270);
      window.__boom.click(orb.x, orb.y);
    });
    await sleep(200);
    s = await state();
    check('third follow-up chain advances multiplier to 3', s.pot === 90 && s.mult === 3, `pot=${s.pot} mult=${s.mult}`);

    await page.evaluate(() => window.__boom.setPushTimer(1.5));
    await sleep(100);
    s = await state();
    let urgency = await page.locator('#push-wrap').getAttribute('data-urgency');
    check('push HUD enters urgent state before expiry', s.pushUrgency === 'urgent' && urgency === 'urgent' && s.pushTicks >= 1,
      `state=${s.pushUrgency} hud=${urgency} ticks=${s.pushTicks}`);
    await page.evaluate(() => window.__boom.setPushTimer(0.6));
    await sleep(100);
    s = await state();
    urgency = await page.locator('#push-wrap').getAttribute('data-urgency');
    const bankIsCritical = await page.locator('#bank-btn').evaluate((el) => el.classList.contains('critical'));
    check('critical push state highlights bank and ticks faster', s.pushUrgency === 'critical' && urgency === 'critical' && bankIsCritical && s.pushTicks >= 2,
      `state=${s.pushUrgency} hud=${urgency} ticks=${s.pushTicks}`);

    // 7. Bank the chain.
    await page.evaluate(() => window.__boom.bank());
    await sleep(150);
    s = await state();
    check('bank chain resets urgency (banked=100)', s.banked === 100 && s.pot === 0 && s.pushUrgency === 'safe',
      `banked=${s.banked} pot=${s.pot} urgency=${s.pushUrgency}`);

    // 8. Push expiry busts and records the lost pot.
    await page.evaluate(() => {
      window.__boom.clear();
      const orb = window.__boom.spawn('normal', 300, 270);
      window.__boom.click(orb.x, orb.y);
    });
    await sleep(100);
    s = await state();
    check('pot builds before push expiry (pot=10)', s.pot === 10, `pot=${s.pot}`);
    await page.evaluate(() => window.__boom.setPushTimer(0.1));
    await sleep(250);
    s = await state();
    check('push timeout busts and records loss', s.pot === 0 && s.busts === 1 && s.lastBustLoss === 10 && s.lastBustReason === 'Push timer ran out',
      `pot=${s.pot} busts=${s.busts} lost=${s.lastBustLoss} reason=${s.lastBustReason}`);

    // 9. Dud busts the pot.
    await page.evaluate(() => window.__boom.clear());
    const orb2 = await page.evaluate(() => window.__boom.spawn('normal', 300, 270));
    await clickGame(orb2.x, orb2.y);
    await sleep(200);
    s = await state();
    check('pot builds before dud (pot=10)', s.pot === 10, `pot=${s.pot}`);
    const dud = await page.evaluate(() => window.__boom.spawn('dud', 400, 270));
    await clickGame(dud.x, dud.y);
    await sleep(200);
    s = await state();
    check('dud busts pot and reports loss (pot=0, busts=2)', s.pot === 0 && s.busts === 2 && s.lastBustLoss === 10 && s.lastBustReason === 'Clicked a DUD',
      `pot=${s.pot} busts=${s.busts} lost=${s.lastBustLoss} reason=${s.lastBustReason}`);

    // 10. Golden orb is worth 100.
    await page.evaluate(() => window.__boom.clear());
    const gold = await page.evaluate(() => window.__boom.spawn('golden', 300, 270));
    await clickGame(gold.x, gold.y);
    await sleep(200);
    s = await state();
    check('golden orb (pot=100)', s.pot === 100, `pot=${s.pot}`);

    // 11. Bank the golden pot.
    await page.evaluate(() => window.__boom.bank());
    await sleep(150);
    s = await state();
    check('bank golden (banked=200)', s.banked === 200, `banked=${s.banked}`);

    // 12. Full round: jump clock to the last 2 seconds, round must end.
    await page.evaluate(() => window.__boom.setTimeLeft(2));
    await sleep(3000);
    s = await state();
    check('round ends (phase=over)', s.phase === 'over', `phase=${s.phase}`);
    const bd = await page.evaluate(() => window.__boom.breakdown());
    check('score computed (total=200, busts=2)', !!bd && bd.total === 200 && bd.busts === 2,
      bd ? `total=${bd.total} chains=${bd.chains} busts=${bd.busts}` : 'no breakdown');
    check('end screen visible', await page.locator('#end:not(.hidden)').isVisible());

    // 13. Top 5: save with initials, persists across reload.
    const saveVisible = await page.locator('#initials-row:not(.hidden)').isVisible().catch(() => false);
    if (saveVisible) {
      await page.fill('#initials', 'TST');
      await page.click('#save-score-btn');
      await sleep(300);
      const endTop5 = (await page.locator('#end-top5').textContent()) ?? '';
      check('Top 5 saves initials', endTop5.includes('TST'), endTop5.slice(0, 80));
    } else {
      check('Top 5 saves initials', true, 'score did not qualify for Top 5 (skipped)');
    }
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menu-top5', { timeout: 8000 });
    const menuTop5 = (await page.locator('#menu-top5').textContent()) ?? '';
    check('Top 5 persists across reload', menuTop5.includes('TST'), menuTop5.slice(0, 80));

    // 14. No console errors anywhere.
    check('no console/page errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
  if (failed.length > 0) {
    console.log('FAILED: ' + failed.map((f) => f.name).join(', '));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error('SMOKE TEST ERROR:', e.message);
  process.exit(1);
});
