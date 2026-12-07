// BOOM OR BUST screenshots — menu + gameplay (for README / demo).
// Usage: node tests/screenshot.mjs   (starts `vite dev`, saves shots/, kills it)

import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT = new URL('..', import.meta.url).pathname;
const BASE_URL = 'http://127.0.0.1:5174/';
const CHROME = path.join(os.homedir(), '.cache/ms-playwright/chromium-1193/chrome-linux/chrome');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer(proc, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(BASE_URL);
      if (res.ok) return true;
    } catch { /* not up yet */ }
    if (proc.exitCode !== null) throw new Error(`dev server exited early (code ${proc.exitCode})`);
    await sleep(400);
  }
  throw new Error('dev server did not come up in time');
}

async function main() {
  const server = spawn(path.join(PROJECT, 'node_modules/.bin/vite'), [], { cwd: PROJECT, stdio: 'ignore' });
  let browser = null;
  try {
    await waitForServer(server);
    browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
    const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menu:not(.hidden)', { timeout: 8000 });
    fs.mkdirSync(path.join(PROJECT, 'shots'), { recursive: true });
    await page.screenshot({ path: path.join(PROJECT, 'shots/menu.png') });
    await page.click('#start-btn');
    await sleep(2500);
    await page.screenshot({ path: path.join(PROJECT, 'shots/gameplay.png') });
    console.log('shots saved to shots/menu.png + shots/gameplay.png');
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((e) => {
  console.error('SCREENSHOT ERROR:', e.message);
  process.exit(1);
});
