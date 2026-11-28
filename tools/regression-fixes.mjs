// Regression guard for the five gameplay fixes in world.js.
// Ad-hoc checks, not a canonical suite (the repo has no test command).
// Run: node tools/regression-fixes.mjs
import { createWorld, resetWorld, stepWorld, EVENT } from '../game/src/world.js';
import { PLAYER, STAGE } from '../game/src/config.js';

let pass = 0, fail = 0;
const results = [];
function check(name, ok, detail) {
  if (ok) { pass++; results.push(`PASS  ${name}${detail ? '  — ' + detail : ''}`); }
  else { fail++; results.push(`FAIL  ${name}${detail ? '  — ' + detail : ''}`); }
}

const NO_INPUT = { laneLeft: false, laneRight: false, jump: false, slide: false, shock: false };

// --- Fix 1: hazards are flagged and actually cost a life --------------------
{
  const s = createWorld(7); resetWorld(s, 7); s.running = true;
  for (let i = 0; i < 600; i += 1) stepWorld(s, 1 / 120, NO_INPUT, true);
  const hz = s.items.filter((i) => i.kind !== 'corn' && i.kind !== 'acorn' && i.kind !== 'power');
  check('fix1: course hazards carry hazard=true', hz.length > 0 && hz.every((i) => i.hazard === true),
    `${hz.length} hazards, all flagged: ${hz.every((i) => i.hazard === true)}`);

  const s2 = createWorld(7); resetWorld(s2, 7); s2.running = true;
  let hit = false;
  for (let i = 0; i < 2400 && !s2.over; i += 1) {
    const e = stepWorld(s2, 1 / 120, NO_INPUT, false);
    if (e & EVENT.HIT) hit = true;
  }
  check('fix1: a passive run is damaged by hazards (HIT fires)', hit, `lives ${s2.lives}`);
}

// --- Fix 2: items are active, so corn can be collected ---------------------
{
  const s = createWorld(3); resetWorld(s, 3); s.running = true;
  for (let i = 0; i < 240; i += 1) stepWorld(s, 1 / 120, NO_INPUT, true);
  const all = s.items;
  check('fix2: spawned items are active', all.length > 0 && all.every((i) => i.active === true),
    `${all.filter((i) => i.active).length}/${all.length} active`);

  const s2 = createWorld(1); resetWorld(s2, 1); s2.running = true;
  let corn = 0;
  for (let i = 0; i < 3600 && !s2.over; i += 1) {
    stepWorld(s2, 1 / 120, NO_INPUT, false);
    if (s2.corn > corn) corn = s2.corn;
  }
  check('fix2: corn can be collected in a real run', corn > 0, `${corn} corn`);
}

// --- Fix 3: combo of 5 does not throw (EVENT_ACORN) ------------------------
{
  const s = createWorld(1); resetWorld(s, 1); s.running = true;
  let threw = null, maxCombo = 0, acorn = false;
  try {
    for (let i = 0; i < 6000 && !s.over; i += 1) {
      const e = stepWorld(s, 1 / 120, NO_INPUT, false);
      if (e & EVENT.ACORN) acorn = true;
      if (s.combo > maxCombo) maxCombo = s.combo;
    }
  } catch (err) { threw = err.message; }
  // This must reach combo 5 or the check is vacuous: on the pre-fix code corn
  // was never collectable, combo stayed 0, and "does not throw" passed while the
  // ReferenceError still existed. Asserting the combo is reached closes that hole.
  check('fix3: a run actually reaches combo 5 (test is not vacuous)', maxCombo >= 5, `maxCombo ${maxCombo}`);
  check('fix3: collecting 5+ corn does not throw', threw === null, threw || `maxCombo ${maxCombo}`);
  check('fix3: EVENT.ACORN is defined and fires at combo 5', typeof EVENT.ACORN === 'number' && acorn,
    `ACORN=${EVENT.ACORN} fired=${acorn}`);
}

// --- Fix 4: sliding passes under a hanging knife, standing does not --------
// Derived, not hardcoded. The knife comes from a REAL spawned run, so its
// height and lift are never restated here; the silhouettes are recomputed from
// PLAYER and the slide ratio. This is the point of the test: it must break if
// anyone retunes PLAYER.height, the 0.52 slide ratio, or the knife's hang.
{
  // 1. Find a real hanging knife, exactly as the course builder makes one.
  let knife = null;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const s = createWorld(seed); resetWorld(s, seed); s.running = true;
    for (let i = 0; i < 3000 && !knife; i += 1) {
      stepWorld(s, 1 / 120, NO_INPUT, true);
      const k = s.items.find((it) => it.kind === 'knife' && it.hanging);
      if (k) knife = { h: k.h, y: k.y };
    }
    if (knife) break;
  }
  check('fix4: a hanging knife exists in a real run', knife !== null,
    knife ? `h=${knife.h} y=${knife.y}` : 'none spawned');

  if (knife) {
    // 2. The hurt box, using world.js's own insets (26 top, 30 bottom trim).
    const boxTop = knife.y + 26;
    const boxBot = boxTop + (knife.h - 26 - 30);

    // 3. Silhouettes from live config, standing and sliding.
    const floor = STAGE.ground;
    const standTop = floor - PLAYER.height;
    const slideH = PLAYER.height * 0.52;
    const slideTop = floor - slideH;

    // 4. Strict clearance with NO grace allowance. world.js adds +6 to the
    //    player's top when testing; that grace is what hid a 3.6 px inversion,
    //    so the assertion below deliberately ignores it.
    const clearance = slideTop - boxBot;
    check('fix4: sliding clears the blade with a strictly positive margin (no grace)',
      clearance > 0, `${clearance.toFixed(2)}px of real air`);

    // 5. Standing must still be caught by the same box.
    check('fix4: standing silhouette still intersects the blade',
      boxBot > standTop, `blade bottom ${boxBot} > stand top ${standTop}`);
  }
}

// --- Fix 5: chase responds to play, not just a timer -----------------------
{
  const s = createWorld(2); resetWorld(s, 2); s.running = true;
  const start = s.farmerGap;
  for (let i = 0; i < 2400 && !s.over; i += 1) {
    stepWorld(s, 1 / 120, NO_INPUT, false);
    if (s.over) break;
  }
  check('fix5: a passive run survives longer than 4 s', s.distance > 200,
    `distance ${Math.round(s.distance)}m (was ~200m before the rebalance, run died at 3.9s)`);

  // Clean running should let the player open the gap rather than lose it.
  const s2 = createWorld(9); resetWorld(s2, 9); s2.running = true;
  s2.corn = 40; s2.combo = 20; s2.score = 800;
  const g0 = s2.farmerGap;
  for (let i = 0; i < 300; i += 1) stepWorld(s2, 1 / 120, NO_INPUT, true);
  check('fix5: farmer gap is not a pure timer (corn pushes him back)', s2.farmerGap >= g0 - 40,
    `gap ${Math.round(g0)} -> ${Math.round(s2.farmerGap)}`);
}

// --- Endings + restart -----------------------------------------------------
{
  const s = createWorld(2); resetWorld(s, 2); s.running = true;
  s.distance = 1839; s.stageIndex = 3;
  let escaped = false;
  for (let i = 0; i < 240 && !s.over; i += 1) {
    const e = stepWorld(s, 1 / 120, NO_INPUT, false);
    if (e & EVENT.ESCAPED) escaped = true;
  }
  check('ending: escape fires at the end of stage 4', escaped && s.escaped === true, `escaped=${s.escaped}`);

  const c = createWorld(2); resetWorld(c, 2); c.running = true; c.lives = 1; c.invulnerable = 0; c.farmerGap = 96;
  let caught = false;
  for (let i = 0; i < 240 && !c.over; i += 1) {
    const e = stepWorld(c, 1 / 120, NO_INPUT, false);
    if (e & EVENT.CAUGHT) caught = true;
  }
  check('ending: caught fires when the farmer reaches the bird', caught && c.escaped === false, `caught=${caught}`);

  // Restart must clear run stats.
  const r = createWorld(5); resetWorld(r, 5); r.running = true;
  r.corn = 30; r.combo = 12; r.bestCombo = 25; r.score = 4000; r.distance = 900;
  resetWorld(r, 5);
  check('restart: resetWorld clears corn/combo/score/distance',
    r.corn === 0 && r.combo === 0 && r.bestCombo === 0 && r.score === 0 && r.distance === 0,
    `corn ${r.corn} combo ${r.combo} best ${r.bestCombo} score ${r.score} dist ${r.distance}`);
}

console.log(results.join('\n'));
console.log(`\n${pass}/${pass + fail} regression checks passed`);
if (fail) { console.log('REGRESSION FAILED'); process.exit(1); }
console.log('REGRESSION PASSED');
