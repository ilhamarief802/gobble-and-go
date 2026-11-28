// A rig for looking at the characters on their own: it draws one turkey pose or
// one farmer at large scale on a neutral backdrop, so an art defect can be seen
// at a size the gameplay frame never gives it. Development-only; the game never
// imports this.
//
//   node serve.ts --port 8090 &
//   node tools/art-preview.mjs [--out /tmp/art]

import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '/home/ilham/.hermes/hermes-agent/node_modules/playwright-core/index.mjs';

const executablePath = '/home/ilham/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const args = process.argv.slice(2);
const out = (() => { const i = args.indexOf('--out'); return i === -1 ? '/tmp/art' : args[i + 1]; })();
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 700 } });

const poses = ['idle', 'run', 'jump', 'slide', 'hit', 'happy', 'scared'];

for (const pose of poses) {
  await page.goto('http://localhost:8090/tools/preview.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__PREVIEW_READY === true, null, { timeout: 30000 });
  await page.evaluate((p) => window.__previewTurkey(p), pose);
  const buf = await page.screenshot({ type: 'png' });
  await writeFile(join(out, `turkey-${pose}.png`), buf);
  console.log('turkey', pose);
}

await page.goto('http://localhost:8090/tools/preview.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__PREVIEW_READY === true, null, { timeout: 30000 });
await page.evaluate(() => window.__previewFarmer('run'));
await writeFile(join(out, 'farmer-run.png'), await page.screenshot({ type: 'png' }));
console.log('farmer run');

await browser.close();
console.log('written to', out);
