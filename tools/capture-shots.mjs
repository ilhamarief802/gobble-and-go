// The screenshot rig: captures the entry's 3–4 frames from the running game.
//
// Each frame is the game's own render, staged by app.stageShot() behind
// `?shot=<name>&seed=1`. The page sets window.__SHOT_READY once the staged
// frame has drawn, so this script never captures a half-built canvas.
//
// Frames are 1280x720 JPEG. The gate refuses a screenshot over 256 KiB, so the
// encoder walks quality down until each file fits.
//
//   node serve.ts --port 8090 &
//   node tools/capture-shots.mjs [--base http://localhost:8090] [--out screenshots]

import { mkdirSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '/home/ilham/.hermes/hermes-agent/node_modules/playwright-core/index.mjs';

const executablePath = '/home/ilham/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
}

const base = arg('base', process.env.PROBE_BASE ?? 'http://localhost:8090');
const outDir = arg('out', 'screenshots');

/** The four frames, in the order the entry names them: the cover first. */
const SHOTS = [
  { name: 'start', file: '1-title.jpg' },
  { name: 'hazard', file: '2-kitchen.jpg' },
  { name: 'play', file: '3-chase.jpg' },
  { name: 'end', file: '4-escaped.jpg' },
];

const LIMIT = 262144;
const START_QUALITY = 92;
const FLOOR_QUALITY = 42;
const STEP = 6;

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
});

const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));

mkdirSync(outDir, { recursive: true });
const written = [];
let failed = false;

for (const shot of SHOTS) {
  process.stdout.write(`capturing ${shot.name} ... `);
  await page.goto(`${base}/?shot=${shot.name}&seed=1`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.__SHOT_READY === true, null, { timeout: 60000 });
  await page.waitForTimeout(180);

  const info = await page.evaluate(() => ({
    screen: window.__GOBBLE.screen,
    distance: Math.round(window.__GOBBLE.world.distance),
    lives: window.__GOBBLE.world.lives,
    escaped: window.__GOBBLE.world.escaped,
    stage: window.__GOBBLE.world.stageIndex,
    items: window.__GOBBLE.world.items.length,
    gap: Math.round(window.__GOBBLE.world.farmerGap),
  }));

  const target = join(outDir, shot.file);
  let quality = START_QUALITY;
  let buffer;
  for (;;) {
    buffer = await page.screenshot({ type: 'jpeg', quality });
    if (buffer.byteLength < LIMIT || quality <= FLOOR_QUALITY) break;
    quality -= STEP;
  }
  await writeFile(target, buffer);
  const bytes = statSync(target).size;

  // A frame is only valid if it shows the screen it claims to, with props on it.
  const okScreen = info.screen === (shot.name === 'start' ? 'title' : shot.name === 'end' ? 'end' : 'play');
  const okProps = shot.name === 'start' || shot.name === 'end' || info.items >= 4;
  if (!okScreen || !okProps) failed = true;
  written.push({ ...shot, bytes, quality, okScreen, okProps, ...info });
  process.stdout.write(
    `${bytes} B @q${quality} | ${info.screen} | stage ${info.stage + 1} | ` +
      `${info.distance} m | lives ${info.lives} | items ${info.items} | gap ${info.gap}px` +
      `${okScreen && okProps ? '' : '  <-- FAIL'}\n`,
  );
}

await browser.close();

console.log('');
console.log('screenshot sizes:');
for (const w of written) {
  const kib = (w.bytes / 1024).toFixed(1);
  console.log(
    `  ${w.file.padEnd(16)} ${String(w.bytes).padStart(7)} B  ${kib.padStart(7)} KiB  q${w.quality}  ` +
      `${w.bytes < LIMIT ? 'ok' : 'OVER 256 KiB'}`,
  );
}

if (errors.length) {
  console.log('');
  console.log('console errors during capture:');
  for (const e of errors) console.log(`  ${e}`);
  failed = true;
}

if (failed) {
  console.log('');
  console.log('CAPTURE FAILED');
  process.exit(1);
}
console.log('');
console.log('OK: four real frames, each on the screen it claims');
