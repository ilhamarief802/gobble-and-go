// Interaction verification: clicks the buttons where they are VISUALLY drawn,
// not where the code claims they are.
//
// This exists because a coordinate-based smoke test passed while every mouse
// click was 230 px off target: the test computed a box from the same constants
// the renderer used, so it agreed with the bug. Here the button rectangles are
// found by scanning the rendered frame for the button's own border colour, then
// the centre of each detected rectangle is clicked, and the resulting screen
// change is what decides pass or fail.
//
//   node tools/verify-clicks.mjs [--base http://localhost:8090]
import { chromium } from '/home/ilham/.hermes/hermes-agent/node_modules/playwright-core/index.mjs';

const CHROME = '/home/ilham/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';
const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8090';

const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
}

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(`${base}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GOBBLE, null, { timeout: 30000 });
await page.waitForTimeout(400);

/**
 * Find the buttons that are actually DRAWN, by differencing two frames.
 *
 * Detecting buttons by colour was unreliable: the sun, the warm sky and the
 * dim unfocused button outlines all shared the amber band. The robust method is
 * to render once with the buttons present and once with them removed, then take
 * the bounding boxes of the regions that changed. Whatever the difference is,
 * that is exactly what the player sees and clicks.
 */
async function findButtons(mode = 'normal') {
  return page.evaluate((requested) => {
    const app = window.__GOBBLE;
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const saved = { buttons: app.ui.buttons, hover: app.ui.hover, focus: app.ui.focus };

    const grab = () => {
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      return new Uint8ClampedArray(d);
    };

    // Frame A: as drawn.
    app.render();
    const a = grab();

    // Frame B: same frame, no buttons.
    app.ui.buttons = [];
    app.render();
    const b = grab();

    // Restore.
    app.ui.buttons = saved.buttons;
    app.ui.hover = saved.hover;
    app.ui.focus = saved.focus;

    const W = canvas.width;
    const H = canvas.height;
    // Mark every pixel that differs by a visible amount.
    const mask = new Uint8Array(W * H);
    for (let p = 0; p < W * H; p += 1) {
      const i = p * 4;
      const dr = Math.abs(a[i] - b[i]);
      const dg = Math.abs(a[i + 1] - b[i + 1]);
      const db = Math.abs(a[i + 2] - b[i + 2]);
      if (dr + dg + db > 60) mask[p] = 1;
    }

    // Connected components over the mask (4-neighbour flood fill, iterative).
    const seen = new Uint8Array(W * H);
    const boxes = [];
    const stack = [];
    for (let y0 = 0; y0 < H; y0 += 1) {
      for (let x0 = 0; x0 < W; x0 += 1) {
        const p0 = y0 * W + x0;
        if (!mask[p0] || seen[p0]) continue;
        let minX = x0, maxX = x0, minY = y0, maxY = y0, count = 0;
        stack.length = 0;
        stack.push(p0);
        seen[p0] = 1;
        while (stack.length) {
          const p = stack.pop();
          const x = p % W;
          const y = (p / W) | 0;
          count += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (x > 0 && mask[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
          if (x < W - 1 && mask[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
          if (y > 0 && mask[p - W] && !seen[p - W]) { seen[p - W] = 1; stack.push(p - W); }
          if (y < H - 1 && mask[p + W] && !seen[p + W]) { seen[p + W] = 1; stack.push(p + W); }
        }
        boxes.push({ minX, minY, maxX, maxY, count });
      }
    }

    // Group components into buttons. Two things belong to the same button only
    // if they overlap BOTH vertically and horizontally — a wider test merged the
    // two side-by-side end-screen buttons into one, because they share a row.
    boxes.sort((p, q) => p.minY - q.minY);
    const groups = [];
    const overlaps = (g, bx) =>
      !(bx.maxY < g.minY - 4 || bx.minY > g.maxY + 4) &&
      !(bx.maxX < g.minX - 6 || bx.minX > g.maxX + 6);
    for (const bx of boxes) {
      if (bx.count < 40) continue;
      const hit = groups.find((g) => overlaps(g, bx));
      if (hit) {
        hit.minX = Math.min(hit.minX, bx.minX);
        hit.maxX = Math.max(hit.maxX, bx.maxX);
        hit.minY = Math.min(hit.minY, bx.minY);
        hit.maxY = Math.max(hit.maxY, bx.maxY);
        hit.count += bx.count;
      } else {
        groups.push({ ...bx });
      }
    }

    const rect = canvas.getBoundingClientRect();
    const sx = rect.width / 1280;
    const sy = rect.height / 720;
    return groups
      .filter((g) => (g.maxX - g.minX) > 150 && (g.maxY - g.minY) > 28)
      .map((g) => ({
        cx: rect.x + (((g.minX + g.maxX) / 2) / canvas.width) * rect.width,
        cy: rect.y + (((g.minY + g.maxY) / 2) / canvas.height) * rect.height,
        wCss: ((g.maxX - g.minX) / canvas.width) * rect.width,
        hCss: ((g.maxY - g.minY) / canvas.height) * rect.height,
      }))
      .sort((p, q) => p.cy - q.cy);
  }, mode);
}

/** The hit box the game itself believes button `i` occupies, in CSS pixels. */
async function reportedBox(i) {
  return page.evaluate((idx) => {
    const app = window.__GOBBLE;
    const canvas = document.getElementById('game');
    const rect = canvas.getBoundingClientRect();
    const box = app.currentButtonBox(idx);
    const sx = rect.width / 1280;
    const sy = rect.height / 720;
    return { x: rect.x + box.x * sx, y: rect.y + box.y * sy, w: box.w * sx, h: box.h * sy };
  }, i);
}

const screenNow = () => page.evaluate(() => window.__GOBBLE.screen);

// --- TITLE: detect the three buttons from pixels ---------------------------
const titleBtns = await findButtons();
check('title: detected three drawn buttons from pixels', titleBtns.length === 3, `${titleBtns.length} found`);

if (titleBtns.length === 3) {
  // Compare each detected rect to the box the game reports for the same slot.
  for (let i = 0; i < 3; i += 1) {
    const det = titleBtns[i];
    const rep = await reportedBox(i);
    const dx = Math.abs(det.cx - (rep.x + rep.w / 2));
    const dy = Math.abs(det.cy - (rep.y + rep.h / 2));
    check(
      `title: drawn button ${i} matches its hitbox`,
      dx < 8 && dy < 8,
      `offset ${dx.toFixed(1)},${dy.toFixed(1)} px`,
    );
  }

  // Settings: click the third drawn button, wherever it actually is.
  await page.mouse.click(titleBtns[2].cx, titleBtns[2].cy);
  await page.waitForTimeout(160);
  check('clicking the drawn SETTINGS button opens settings', (await screenNow()) === 'settings');

  // Back inside settings: detect it from pixels too.
  const setBtns = await findButtons();
  check('settings: detected the drawn Back button from pixels', setBtns.length >= 1, `${setBtns.length} found`);
  if (setBtns.length >= 1) {
    const back = setBtns[setBtns.length - 1];
    // The slider must NOT be covered by Back: click the slider first.
    const slider = await page.evaluate(() => window.__GOBBLE.ui.sliders[0].box);
    const rect = await page.evaluate(() => {
      const r = document.getElementById('game').getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    });
    const sx = rect.w / 1280;
    const sy = rect.h / 720;
    const sliderX = rect.x + (slider.x + slider.w * 0.25) * sx;
    const sliderY = rect.y + (slider.y + slider.h / 2) * sy;
    await page.mouse.click(sliderX, sliderY);
    await page.waitForTimeout(160);
    const stillSettings = (await screenNow()) === 'settings';
    const music = await page.evaluate(() => window.__GOBBLE.settings.music);
    check('clicking the sound slider does not press Back', stillSettings, `music=${music.toFixed(2)}`);
    check('sound slider responds to that click', music > 0.1 && music < 0.55, `value ${music.toFixed(2)}`);

    await page.mouse.click(back.cx, back.cy);
    await page.waitForTimeout(160);
    check('clicking the drawn BACK button returns to title', (await screenNow()) === 'title');
  }
}

// --- PLAY: click the drawn Play button -------------------------------------
const titleAgain = await findButtons();
if (titleAgain.length === 3) {
  await page.mouse.click(titleAgain[0].cx, titleAgain[0].cy);
  await page.waitForTimeout(220);
  check('clicking the drawn PLAY button starts a run', (await screenNow()) === 'play');
}

// --- END: force the end screen, then click its drawn buttons --------------
await page.evaluate(() => {
  const app = window.__GOBBLE;
  const w = app.world;
  w.distance = 1839;
  w.stageIndex = 3;
});
await page.waitForTimeout(420);
check('run reaches the end screen', (await screenNow()) === 'end');

// The end screen reveals its buttons only after its entrance animation has run
// (endElapsed ~1s). Wait for that rather than sampling blind.
await page.waitForFunction(() => window.__GOBBLE.endElapsed > 1.2, null, { timeout: 4000 });
await page.waitForTimeout(80);

const endBtns = await findButtons();
check('end: detected two drawn buttons from pixels', endBtns.length === 2, `${endBtns.length} found`);
if (endBtns.length === 2) {
  for (let i = 0; i < 2; i += 1) {
    const det = endBtns[i];
    const rep = await reportedBox(i);
    const dx = Math.abs(det.cx - (rep.x + rep.w / 2));
    const dy = Math.abs(det.cy - (rep.y + rep.h / 2));
    check(`end: drawn button ${i} matches its hitbox`, dx < 8 && dy < 8, `offset ${dx.toFixed(1)},${dy.toFixed(1)} px`);
  }
  // Run Again is the left button.
  await page.mouse.click(endBtns[0].cx, endBtns[0].cy);
  await page.waitForTimeout(220);
  check('clicking the drawn RUN AGAIN button restarts', (await screenNow()) === 'play');

  // Get back to the end screen and use Main Menu (the right button).
  await page.evaluate(() => {
    const w = window.__GOBBLE.world;
    w.distance = 1839;
    w.stageIndex = 3;
  });
  await page.waitForTimeout(420);
  // Wait for the reveal animation, exactly as the first end-screen check does.
  await page.waitForFunction(() => window.__GOBBLE.endElapsed > 1.2, null, { timeout: 4000 });
  await page.waitForTimeout(80);
  const endBtns2 = await findButtons();
  if (endBtns2.length === 2) {
    await page.mouse.click(endBtns2[1].cx, endBtns2[1].cy);
    await page.waitForTimeout(220);
    check('clicking the drawn MAIN MENU button returns to title', (await screenNow()) === 'title');
  } else {
    check('clicking the drawn MAIN MENU button returns to title', false, 'end buttons not re-detected');
  }
}

check('no console errors during click verification', errors.length === 0, errors.slice(0, 3).join(' | '));

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} click-verification checks passed`);
if (failed.length) {
  console.log('CLICK VERIFICATION FAILED');
  process.exit(1);
}
console.log('CLICK VERIFICATION PASSED');
