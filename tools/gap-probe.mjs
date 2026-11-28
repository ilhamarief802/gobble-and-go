// Renders the chase at several farmer gaps so the pitchfork/tail overlap can be
// inspected where it actually happens. Development tool, not part of the game.
import { chromium } from '/home/ilham/.hermes/hermes-agent/node_modules/playwright-core/index.mjs';

const CHROME = '/home/ilham/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const base = process.argv.includes('--base') ? process.argv[process.argv.indexOf('--base') + 1] : 'http://localhost:8090';
const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : '/tmp/art';

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
await page.goto(`${base}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GOBBLE, null, { timeout: 30000 });

// Gaps to sample: the closest the farmer ever gets, and progressively further.
const gaps = [40, 90, 168, 260, 400];
for (const gap of gaps) {
  const shot = await page.evaluate((g) => {
    const app = window.__GOBBLE;
    app.startRun();
    const w = app.world;
    w.farmerGap = g;
    w.farmerLunge = 0;
    w.y = 0;
    w.vy = 0;
    w.laneOffset = 0;
    app.paused = true;
    // Draw the frozen frame through the app's own render path by calling the
    // scheduler once; paused stops the simulation, not the painter.
    app.tick ? app.tick(1 / 60) : null;
    return { gap: w.farmerGap, speed: Math.round(w.speed) };
  }, gap);
  await page.waitForTimeout(160);
  await page.screenshot({ path: `${out}/gap-${gap}.png`, clip: { x: 100, y: 380, width: 340, height: 210 } });
  console.log(`gap ${String(shot.gap).padStart(3)}  speed ${shot.speed}`);
  await page.evaluate(() => { window.__GOBBLE.paused = false; });
}

await browser.close();
console.log(`wrote ${gaps.length} frames to ${out}`);
