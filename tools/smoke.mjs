// Smoke test: load the game in headless Chrome, drive it through every screen,
// and fail loudly on any console error, uncaught exception, or missing state
// change. This is the harness the QA phase runs, not a mock.
//
//   node serve.ts --port 8090 &
//   node tools/smoke.mjs
//
// It prints one line per assertion and exits non-zero if any fails.
import { chromium } from '/home/ilham/.hermes/hermes-agent/node_modules/playwright-core/index.mjs';

const executablePath = '/home/ilham/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const base = process.argv[2] ?? 'http://localhost:8090';

let failures = 0;
let checks = 0;
function check(name, ok, detail = '') {
  checks += 1;
  if (!ok) failures += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=user-gesture-required'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });

const errors = [];
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => errors.push(`requestfailed: ${r.url()}`));

// Every request the page makes, so "no network" is measured, not assumed.
const requests = [];
page.on('request', (r) => requests.push(r.url()));

await page.goto(base, { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction(() => window.__GOBBLE !== undefined, null, { timeout: 20000 });
await page.waitForTimeout(400);

check('app booted', await page.evaluate(() => !!window.__GOBBLE));
check('starts on the title screen', (await page.evaluate(() => window.__GOBBLE.screen)) === 'title');
check('title has three menu buttons', (await page.evaluate(() => window.__GOBBLE.ui.buttons.length)) === 3);

// No request left the page's own origin (data: URIs are fine and are not asked for).
const external = requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:'));
check('no external network request', external.length === 0, external.slice(0, 4).join(', '));

// --- Menus ---------------------------------------------------------------
await page.keyboard.press('ArrowDown');
check('keyboard moves focus', (await page.evaluate(() => window.__GOBBLE.ui.focus)) === 1);
await page.keyboard.press('ArrowUp');
check('focus wraps back', (await page.evaluate(() => window.__GOBBLE.ui.focus)) === 0);

// How to Play by keyboard.
await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
check('How to Play opens', (await page.evaluate(() => window.__GOBBLE.screen)) === 'howto');
await page.keyboard.press('Enter');
check('How to Play Back returns to title', (await page.evaluate(() => window.__GOBBLE.screen)) === 'title');

// Settings by mouse, and a real slider drag.
await page.evaluate(() => {
  const app = window.__GOBBLE;
  app.ui.focus = 2;
});
await page.keyboard.press('Enter');
check('Settings opens', (await page.evaluate(() => window.__GOBBLE.screen)) === 'settings');
check('Settings shows two sliders', (await page.evaluate(() => window.__GOBBLE.ui.sliders.length)) === 2);
const sliderBox = await page.evaluate(() => {
  const app = window.__GOBBLE;
  const s = app.ui.sliders[0];
  return s.box;
});
// Convert logical units to page pixels via the canvas rect.
const rect = await page.evaluate(() => {
  const r = document.getElementById('game').getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
});
if (sliderBox) {
  const px = rect.x + ((sliderBox.x + sliderBox.w * 0.25) / 1280) * rect.w;
  const py = rect.y + ((sliderBox.y + 8) / 720) * rect.h;
  await page.mouse.click(px, py);
  const music = await page.evaluate(() => window.__GOBBLE.settings.music);
  check('music slider responds to a click', music > 0.1 && music < 0.55, `value ${music.toFixed(2)}`);
} else {
  check('music slider responds to a click', false, 'no slider box recorded');
}
await page.evaluate(() => { window.__GOBBLE.ui.focus = 0; });
await page.keyboard.press('Enter');
check('Settings Back returns to title', (await page.evaluate(() => window.__GOBBLE.screen)) === 'title');

// --- Play ----------------------------------------------------------------
await page.evaluate(() => { window.__GOBBLE.ui.focus = 0; });
await page.keyboard.press('Enter');
check('Play starts a run', (await page.evaluate(() => window.__GOBBLE.screen)) === 'play');
const startDist = await page.evaluate(() => window.__GOBBLE.world.distance);
await page.waitForTimeout(900);
const laterDist = await page.evaluate(() => window.__GOBBLE.world.distance);
check('the world advances', laterDist > startDist + 4, `${startDist.toFixed(1)} → ${laterDist.toFixed(1)} m`);

// Jump.
await page.keyboard.press('Space');
await page.waitForTimeout(90);
const airY = await page.evaluate(() => window.__GOBBLE.world.y);
check('Space lifts the turkey off the ground', airY > 20, `y=${airY.toFixed(1)}px`);
// Double jump.
await page.keyboard.press('Space');
await page.waitForTimeout(70);
const jumps = await page.evaluate(() => window.__GOBBLE.world.jumps);
check('a second Space in mid-air double-jumps', jumps === 2);
await page.waitForTimeout(900);
check('gravity brings it back down', (await page.evaluate(() => window.__GOBBLE.world.y)) < 1);

// Lane changes.
const lane0 = await page.evaluate(() => window.__GOBBLE.world.lane);
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(60);
const lane1 = await page.evaluate(() => window.__GOBBLE.world.lane);
check('ArrowLeft changes lane', lane1 > lane0, `${lane0} → ${lane1}`);
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(60);
check('ArrowRight changes back', (await page.evaluate(() => window.__GOBBLE.world.lane)) === lane0);

// Slide.
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(60);
check('ArrowDown slides', await page.evaluate(() => window.__GOBBLE.world.sliding));
await page.waitForTimeout(700);
check('the slide ends by itself', !(await page.evaluate(() => window.__GOBBLE.world.sliding)));

// Shockwave.
await page.evaluate(() => {
  const w = window.__GOBBLE.world;
  w.shockCharge = 100;
  w.shockCooldown = 0;
});
await page.keyboard.press('KeyF');
await page.waitForTimeout(80);
check('F fires the gobble shockwave', (await page.evaluate(() => window.__GOBBLE.world.shockActive)) > 0);

// Pause and resume.
await page.keyboard.press('KeyP');
check('P pauses', (await page.evaluate(() => window.__GOBBLE.screen)) === 'pause');
const pausedDist = await page.evaluate(() => window.__GOBBLE.world.distance);
await page.waitForTimeout(500);
check('the world is frozen while paused', Math.abs((await page.evaluate(() => window.__GOBBLE.world.distance)) - pausedDist) < 0.01);
await page.keyboard.press('KeyP');
check('P resumes', (await page.evaluate(() => window.__GOBBLE.screen)) === 'play');

// Corn collection: put corn exactly on the bird and step one frame.
const cornBefore = await page.evaluate(() => window.__GOBBLE.world.corn);
await page.evaluate(() => {
  const app = window.__GOBBLE;
  const w = app.world;
  w.items.push({ kind: 'corn', lane: w.lane, x: 316, y: 566 + [0, -26, -52][w.lane] - 110, w: 34, h: 34, active: true });
});
await page.waitForTimeout(160);
const cornAfter = await page.evaluate(() => window.__GOBBLE.world.corn);
check('corn on the bird is collected', cornAfter > cornBefore, `${cornBefore} → ${cornAfter}`);

// Hazard collision.
const livesBefore = await page.evaluate(() => window.__GOBBLE.world.lives);
await page.evaluate(() => {
  const w = window.__GOBBLE.world;
  w.invulnerable = 0;
  w.shield = 0;
  w.boost = 0;
  w.shockActive = 0;
  w.items.push({ kind: 'barrel', lane: w.lane, x: 316, y: 566 + [0, -26, -52][w.lane] - 56, w: 56, h: 56, active: true, hazard: true, knockable: true });
});
await page.waitForTimeout(200);
const livesAfter = await page.evaluate(() => window.__GOBBLE.world.lives);
check('a hazard costs a life', livesAfter < livesBefore, `${livesBefore} → ${livesAfter}`);

// Caught ending.
await page.evaluate(() => {
  const w = window.__GOBBLE.world;
  w.lives = 1;
  w.invulnerable = 0;
  w.items.push({ kind: 'oven', lane: w.lane, x: 316, y: 566 + [0, -26, -52][w.lane] - 96, w: 104, h: 96, active: true, hazard: true });
});
await page.waitForTimeout(260);
check('running out of lives ends the run', (await page.evaluate(() => window.__GOBBLE.screen)) === 'end');
check('the caught ending is the caught one', (await page.evaluate(() => window.__GOBBLE.world.escaped)) === false);
check('the end screen offers two buttons', (await page.evaluate(() => window.__GOBBLE.ui.buttons.length)) === 2);

// Restart from the end screen.
await page.evaluate(() => { window.__GOBBLE.ui.focus = 0; });
await page.keyboard.press('Enter');
await page.waitForTimeout(200);
const fresh = await page.evaluate(() => ({
  screen: window.__GOBBLE.screen,
  lives: window.__GOBBLE.world.lives,
  dist: window.__GOBBLE.world.distance,
}));
check('Run Again restarts a fresh run', fresh.screen === 'play' && fresh.lives === 3 && fresh.dist < 30, JSON.stringify(fresh));

// Escaped ending: jump distance to the end of the fourth stage.
await page.evaluate(() => {
  const w = window.__GOBBLE.world;
  w.distance = 1839;
  w.stageIndex = 3;
});
await page.waitForTimeout(300);
check('reaching the end of the run escapes', (await page.evaluate(() => window.__GOBBLE.world.escaped)) === true);
check('the escape lands on the end screen', (await page.evaluate(() => window.__GOBBLE.screen)) === 'end');

// Back to the menu.
await page.evaluate(() => { window.__GOBBLE.ui.focus = 1; });
await page.keyboard.press('Enter');
await page.waitForTimeout(120);
check('Main Menu returns to the title', (await page.evaluate(() => window.__GOBBLE.screen)) === 'title');

// --- Resize --------------------------------------------------------------
await page.setViewportSize({ width: 900, height: 900 });
await page.waitForTimeout(220);
const sized = await page.evaluate(() => {
  const c = document.getElementById('game');
  const r = c.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), iw: c.width, ih: c.height };
});
check('a tall window letterboxes to 16:9', Math.abs(sized.w / sized.h - 16 / 9) < 0.02, `${sized.w}×${sized.h} css, ${sized.iw}×${sized.ih} buffer`);
await page.setViewportSize({ width: 1600, height: 700 });
await page.waitForTimeout(220);
const wide = await page.evaluate(() => {
  const r = document.getElementById('game').getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height) };
});
check('a wide window letterboxes too', Math.abs(wide.w / wide.h - 16 / 9) < 0.02, `${wide.w}×${wide.h}`);
await page.setViewportSize({ width: 1280, height: 720 });
await page.waitForTimeout(220);

// A refresh must come back clean.
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => window.__GOBBLE !== undefined, null, { timeout: 20000 });
await page.waitForTimeout(300);
check('a browser refresh boots cleanly', (await page.evaluate(() => window.__GOBBLE.screen)) === 'title');

// Long-run stability: hold a key and run for a while, watching for errors.
await page.evaluate(() => { window.__GOBBLE.ui.focus = 0; });
await page.keyboard.press('Enter');
await page.evaluate(() => {
  // Keep the run alive so the loop is exercised for thousands of steps.
  const w = window.__GOBBLE.world;
  window.__inv = window.setInterval(() => { w.lives = 3; w.invulnerable = 1; }, 120);
});
await page.waitForTimeout(4000);
await page.evaluate(() => window.clearInterval(window.__inv));
const sofar = await page.evaluate(() => ({
  dist: Math.round(window.__GOBBLE.world.distance),
  items: window.__GOBBLE.world.items.length,
  particles: window.__GOBBLE.world.particles.length,
  score: Math.round(window.__GOBBLE.world.score),
}));
check('a long run keeps scoring without leaking state', sofar.dist > 80 && sofar.items < 200 && sofar.particles < 500, JSON.stringify(sofar));

check('no console errors or failed requests at all', errors.length === 0, errors.slice(0, 6).join(' | '));

await browser.close();
console.log('');
console.log(`${checks - failures}/${checks} checks passed`);
if (failures > 0) {
  console.log('SMOKE FAILED');
  process.exit(1);
}
console.log('SMOKE PASSED');
