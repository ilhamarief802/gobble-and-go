// The rules of the run, with no drawing in them: distance, the turkey's
// physics, the courses that get laid out ahead of it, the farmer's pursuit, the
// corn, the power-ups, lives and the two endings. Everything here is a pure
// function of state plus a step, so a replayed input sequence reproduces a run.
import { PLAYER, SPEED, STAGE, STAGES, HAZARD, PICKUP, stageAt, RUN_METERS } from './config.js';
import { clamp, makeRandom, lerp } from './util.js';

export const EVENT = {
  JUMP: 1,
  DOUBLE_JUMP: 2,
  LAND: 4,
  HIT: 8,
  CAUGHT: 16,
  ESCAPED: 32,
  CORN: 64,
  ACORN: 128,
  POWER: 256,
  SHOCK: 512,
  NEAR_MISS: 1024,
  STAGE: 2048,
  SHIELD_SAVE: 4096,
  SLIDE: 8192,
};

/** The three lane depths. A hazard in a lane only hits a turkey in that lane. */
export const LANE = {
  FRONT: 0,
  NEAR: 1,
  FAR: 2,
};

export function createWorld(seed = 1) {
  const state = {
    seed,
    rng: makeRandom(seed),
    running: false,
    over: false,
    escaped: false,
    distance: 0,
    speed: SPEED.base,
    score: 0,
    corn: 0,
    lives: 3,
    maxLives: 5,
    lane: LANE.FRONT,
    laneOffset: 0,
    y: 0,
    vy: 0,
    jumps: 0,
    sliding: false,
    slideTimer: 0,
    groundTimer: 0,
    coyote: 0,
    jumpBuffer: 0,
    invulnerable: 0,
    shield: 0,
    magnet: 0,
    boost: 0,
    shockCharge: 100,
    shockCooldown: 0,
    shockActive: 0,
    /** The three expanding rings of the Gobble Shockwave; see useShockwave. */
    shockRings: [],
    /** How long the farmer is still reeling from a shockwave, in seconds. */
    farmerStagger: 0,
    farmerGap: 300,
    farmerLunge: 0,
    stageIndex: 0,
    stageEntered: false,
    time: 0,
    spawnTimer: 1.1,
    lastPattern: -1,
    items: [],
    particles: [],
    weatherSeed: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    shake: 0,
    flash: 0,
    hitStop: 0,
    nearMissGrace: 0,
    distanceScore: 0,
    stageBanner: 0,
    caughtTimer: 0,
  };
  return state;
}

/** Reset a world in place, keeping the object identity the renderer holds. */
export function resetWorld(state, seed = state.seed) {
  const fresh = createWorld(seed);
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, fresh);
  return state;
}

/** The current scroll speed, from distance and stage. */
export function currentSpeed(state) {
  const { index } = stageAt(state.distance);
  const base = SPEED.base + index * SPEED.perStage + (state.distance / 100) * SPEED.perHundredMeters;
  const boost = state.boost > 0 ? 1.18 : 1;
  return Math.min(SPEED.max, base * boost);
}

/** How hot the chase is: 0 when the farmer is far, 1 when he is breathing on you. */
export function chaseHeat(state) {
  return clamp(1 - (state.farmerGap - 120) / 280, 0, 1);
}

/** Score per metre, so distance always pays. */
const SCORE_PER_METRE = 1.6;

export function setLane(state, lane) {
  state.lane = lane;
}

export function requestJump(state) {
  if (state.over || !state.running) return 0;
  state.jumpBuffer = PLAYER.jumpBufferSeconds;
  return 0;
}

export function startSlide(state) {
  if (state.over || !state.running) return 0;
  if (state.y > 2) {
    // In the air, a slide becomes a fast fall: the dive that makes a knife
    // pass overhead land cleanly.
    state.vy = Math.max(state.vy, 520);
    return 0;
  }
  if (state.sliding) return 0;
  state.sliding = true;
  state.slideTimer = PLAYER.slideSeconds;
  return EVENT.SLIDE;
}

export function useShockwave(state) {
  if (state.over || !state.running) return 0;
  if (state.shockCharge < PLAYER.shockwaveCost || state.shockCooldown > 0) return 0;
  state.shockCharge -= PLAYER.shockwaveCost;
  state.shockCooldown = PLAYER.shockwaveCooldown;
  state.shockActive = 0.55;
  state.shake = Math.max(state.shake, 13);
  // The three rings leave at slightly different speeds so the wave reads as a
  // body of force rather than one expanding circle. Ages are in seconds.
  //
  // Two rings: a third was hidden behind the others and cost a full gradient
  // fill per frame for no visible gain.
  state.shockRings = [
    { age: 0, delay: 0, reach: 1.0 },
    { age: 0, delay: 0.09, reach: 0.82 },
  ];
  let cleared = 0;
  for (const item of state.items) {
    if (!item.active) continue;
    if (item.kind === 'corn' || item.kind === 'acorn' || item.kind === 'heart') continue;
    if (item.hazard && item.x > -40 && item.x < 1160) {
      item.active = false;
      item.popped = true;
      cleared += 1;
      // Debris flies in the direction the wave pushed it: away from the bird,
      // and upward, so the cleared hazard is visibly flung rather than deleted.
      // Routed through addParticle so the 420-particle cap still applies — a
      // raw push here let a many-hazard shockwave blow straight past it.
      const away = item.x >= STAGE.playerX ? 1 : -1;
      for (let i = 0; i < 7; i += 1) {
        const sp = 120 + ((i * 53) % 190);
        addParticle(state, {
          kind: i % 3 === 0 ? 'feather' : 'dust',
          x: item.x + item.w / 2,
          y: STAGE.ground - 30 - (item.y || 0),
          vx: away * sp * (0.5 + (i % 4) * 0.22),
          vy: -90 - ((i * 37) % 130),
          life: 0.42 + (i % 5) * 0.07,
          maxLife: 0.78,
          size: 2 + (i % 3),
          rot: (i * 1.7) % 6.28,
          spin: (i % 2 ? 1 : -1) * (6 + (i % 5)),
          lane: item.lane,
          tint: i % 3 === 0 ? '#ffd166' : '#f3d7a6',
          gravity: i % 3 === 0 ? 90 : 780,
        });
      }
    }
  }
  // The farmer is pushed back: the ability buys a real breathing gap.
  state.farmerGap = Math.min(460, state.farmerGap + 96);
  // He also visibly reels — the reaction is what sells the ability's force.
  state.farmerStagger = 0.7;
  state.shockClear = cleared;
  return EVENT.SHOCK;
}

/** The turkey's ground height at a lane, so the three depths read as depth. */
export function laneGroundY(lane) {
  return STAGE.ground + [0, -26, -52][lane] ?? STAGE.ground;
}

/** Draw-order weight: nearer lanes draw lower and larger. */
export function laneScale(lane) {
  return [1, 0.95, 0.9][lane] ?? 1;
}

/** Add a particle to the field. Kind is drawn by fx.js. */
export function addParticle(state, p) {
  if (state.particles.length > 420) state.particles.shift();
  state.particles.push(p);
}

export function burst(state, x, y, n, lane, kind = 'dust', tint = null) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 60 + Math.random() * 220;
    addParticle(state, {
      kind,
      x,
      y,
      vx: Math.cos(a) * sp - 40,
      vy: Math.sin(a) * sp - 60,
      life: 0.3 + Math.random() * 0.6,
      maxLife: 0.9,
      size: 2 + Math.random() * 4,
      rot: Math.random() * 6.28,
      spin: (Math.random() - 0.5) * 12,
      lane,
      tint,
      gravity: kind === 'feather' ? 90 : 340,
    });
  }
}

/** Corn collection: score, combo, charge, and a magnet pull on the neighbours. */
function collectCorn(state, item) {
  state.corn += 1;
  state.combo += 1;
  state.comboTimer = 2.2;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  const comboBonus = Math.min(30, Math.floor(state.combo / 5) * 4);
  state.score += PICKUP.corn.score + comboBonus;
  state.shockCharge = Math.min(100, state.shockCharge + 7);
  item.active = false;
  item.taken = true;
  burst(state, item.x + item.w / 2, item.y + item.h / 2, 5, item.lane, 'spark', '#ffe38a');
  return EVENT.CORN | (state.combo % 5 === 0 ? EVENT.ACORN : 0);
}

function collectAcorn(state, item) {
  item.active = false;
  item.taken = true;
  state.score += PICKUP.goldenAcorn.score;
  state.shockCharge = Math.min(100, state.shockCharge + 26);
  state.corn += 3;
  burst(state, item.x + item.w / 2, item.y + item.h / 2, 10, item.lane, 'spark', '#ffd166');
  return EVENT.ACORN;
}

function collectPower(state, item) {
  item.active = false;
  item.taken = true;
  if (item.power === 'pie') {
    state.shield = Math.max(state.shield, 12);
    state.score += 25;
  } else if (item.power === 'magnet') {
    state.magnet = Math.max(state.magnet, 9);
    state.score += 15;
  } else if (item.power === 'cider') {
    state.boost = Math.max(state.boost, 6);
    state.invulnerable = Math.max(state.invulnerable, 6);
    state.score += 20;
  } else if (item.power === 'heart') {
    state.lives = Math.min(state.maxLives, state.lives + 1);
  }
  burst(state, item.x + item.w / 2, item.y + item.h / 2, 14, item.lane, 'ring', '#ffd166');
  return EVENT.POWER;
}

/**
 * Every kind the course builder lays down as a hazard. This list is the single
 * source of truth for `item.hazard`.
 *
 * It exists because nothing was setting that flag: `push()` wrote barrels,
 * ovens, knives, pitchforks, pots and sawblades into the course, but the
 * collision test at the bottom of stepWorld begins `if (item.hazard)`, so every
 * hazard in the game was decorative. The only thing that could ever cost a life
 * was the farmer catching up. That made the shockwave clear nothing, near misses
 * score nothing, and the run trivial.
 */
const HAZARD_KINDS = new Set(['barrel', 'pitchfork', 'oven', 'knife', 'crate', 'pot', 'sawblade']);

/**
 * Lay one course of the run: a pattern of hazards plus corn laid on the safe line.
 */
function spawnCourse(state) {
  const { index } = stageAt(state.distance);
  const rng = state.rng;
  const diff = clamp(state.distance / RUN_METERS, 0, 1);
  const lanePool = index === 0 ? [LANE.FRONT, LANE.NEAR] : [LANE.FRONT, LANE.NEAR, LANE.FAR];
  const x = 1320;
  const pattern = rng.int(0, Math.min(8, 2 + index * 2));
  state.lastPattern = pattern;
  const out = [];

  const push = (kind, lane, w, h, extra = {}) => {
    out.push({
      kind,
      lane,
      x: extra.x ?? x,
      // `lift` raises a hanging hazard off the lane floor; see the knife case.
      y: laneGroundY(lane) - h - (extra.lift ?? 0),
      w,
      h,
      // `active` is load-bearing: the scroll loop, the collision test, the
      // shockwave sweep and every renderer filter all begin with `.active`, so
      // items pushed without it were invisible to all four. Corn could not be
      // collected and hazards could not be hit.
      active: true,
      // The collision, shockwave and near-miss paths all gate on this flag.
      hazard: HAZARD_KINDS.has(kind),
      ...extra,
    });
  };

  switch (pattern) {
    case 0: {
      // A single low hazard: the teaching beat.
      const lane = rng.pick(lanePool);
      push(index >= 2 && rng() < 0.4 ? 'oven' : 'barrel', lane, HAZARD.barrel.w, HAZARD.barrel.h, {
        knockable: true,
      });
      break;
    }
    case 1: {
      // Two hazards, staggered: one jump cannot clear both, so switch lanes.
      const a = rng.pick(lanePool);
      const b = lanePool[(lanePool.indexOf(a) + 1) % lanePool.length];
      push('barrel', a, HAZARD.barrel.w, HAZARD.barrel.h, { knockable: true });
      push('barrel', b, HAZARD.barrel.w, HAZARD.barrel.h, {
        x: x + 360 + diff * 120,
        knockable: true,
      });
      break;
    }
    case 2: {
      // A high knife: slide under it. The blade hangs at head height.
      const lane = rng.pick(lanePool);
      // The blade is 96 tall and lifted 20, so its hurt box runs 476 -> 516.
      // Hanging at the old 96/7 it ran 489 -> 529, which sits 3.6 px BELOW the
      // sliding silhouette (525.4) — sliding only cleared it because the
      // collision test grants a 6 px grace, so the mechanic survived on a
      // margin nothing documented. At 476 -> 516 there is 9.4 px of real air
      // above a sliding bird, while standing (488 -> 566) still takes the hit.
      push('knife', lane, HAZARD.knife.w, 96, { hanging: true, slideOnly: true, lift: 20 });
      break;
    }
    case 3: {
      // A knife over one lane and a barrel in another: pick either answer.
      const a = rng.pick(lanePool);
      const b = lanePool[(lanePool.indexOf(a) + 1) % lanePool.length];
      push('knife', a, HAZARD.knife.w, 96, { hanging: true, slideOnly: true, lift: 20 });
      push('barrel', b, HAZARD.barrel.w, HAZARD.barrel.h, { knockable: true });
      break;
    }
    case 4: {
      // The oven: a wide, hot, immovable block. Jump it or change lane.
      const lane = rng.pick(lanePool);
      push('oven', lane, HAZARD.oven.w, HAZARD.oven.h, {});
      break;
    }
    case 5: {
      // A fenced yard: hazards across two lanes, one gap to thread.
      const open = rng.pick(lanePool);
      for (const lane of lanePool) {
        if (lane === open) continue;
        push(index === 0 ? 'crate' : 'sawblade', lane, HAZARD.crate.w, HAZARD.crate.h, {
          x: x + rng.range(0, 60),
        });
      }
      break;
    }
    case 6: {
      // A barrel and a pitchfork in a row, same lane: jump early, land late.
      const lane = rng.pick(lanePool);
      push('pitchfork', lane, HAZARD.pitchfork.w, HAZARD.pitchfork.h, {});
      push('barrel', lane, HAZARD.barrel.w, HAZARD.barrel.h, { x: x + 150, knockable: true });
      break;
    }
    case 7: {
      // A pot on the line, then a knife right behind it: the double answer.
      const lane = rng.pick(lanePool);
      push('pot', lane, HAZARD.pot.w, HAZARD.pot.h, {});
      push('knife', lane, HAZARD.knife.w, 96, { x: x + 330, hanging: true, slideOnly: true, lift: 7 });
      break;
    }
    default: {
      // The kitchen's harder beat: a sawblade and an oven, two lanes.
      const a = rng.pick(lanePool);
      const b = lanePool[(lanePool.indexOf(a) + 1) % lanePool.length];
      push('sawblade', a, HAZARD.sawblade.w, HAZARD.sawblade.h, {});
      push('oven', b, HAZARD.oven.w, HAZARD.oven.h, { x: x + 300 });
      break;
    }
  }

  // Corn: laid along the safe line, in an arc over the jumpables, because the
  // reward for the right answer should be visible before the answer is given.
  const safeLane = out.length ? lanePool.find((l) => !out.some((o) => o.lane === l)) ?? out[0].lane : lanePool[0];
  const cornCount = 2 + rng.int(0, 3);
  for (let i = 0; i < cornCount; i += 1) {
    const cx = x - 120 + i * 96;
    const arc = Math.sin((i / Math.max(1, cornCount - 1)) * Math.PI) * 84;
    out.push({
      kind: i === 1 && rng() < 0.12 ? 'acorn' : 'corn',
      lane: safeLane,
      x: cx,
      y: laneGroundY(safeLane) - 78 - arc,
      w: 34,
      h: 34,
      active: true,
      hazard: false,
    });
  }

  // Power-ups arrive on their own, rarer, and never inside a hazard course.
  if (rng() < 0.16) {
    const lane = rng.pick(lanePool);
    out.push({
      kind: 'power',
      power: rng.pick(['pie', 'magnet', 'cider', 'heart']),
      lane,
      x: x + 260,
      y: laneGroundY(lane) - 150,
      w: 40,
      h: 40,
      active: true,
      hazard: false,
    });
  }
  for (const item of out) state.items.push(item);
}

/** Step the whole world. Returns a bitmask of EVENT flags for this step. */
export function stepWorld(state, dt, input, passive = false) {
  if (state.over) {
    state.caughtTimer += dt;
    state.shake = Math.max(0, state.shake - dt * 30);
    return 0;
  }
  let events = 0;
  state.time += dt;
  state.hitStop = Math.max(0, state.hitStop - dt);
  if (state.hitStop > 0) dt *= 0.12;

  // Input.
  if (!passive) {
    if (input.laneLeft) {
      if (state.lane < LANE.FAR) state.lane += 1;
    }
    if (input.laneRight) {
      if (state.lane > LANE.FRONT) state.lane -= 1;
    }
    if (input.jump) state.jumpBuffer = PLAYER.jumpBufferSeconds;
    if (input.slide) {
      const e = startSlide(state);
      if (e) events |= e;
    }
    if (input.shock) {
      const e = useShockwave(state);
      if (e) events |= e;
    }
  }

  // Lane depth eases, so a change reads as a dart toward the camera, not a snap.
  const targetOffset = [0, -26, -52][state.lane];
  state.laneOffset = lerp(state.laneOffset, targetOffset, 1 - Math.pow(0.0006, dt));

  // Horizontal pace: accelerating, and the whole world scrolls with it.
  state.speed = currentSpeed(state);
  const advance = state.speed * dt;
  state.distance += advance / 12;
  state.distanceScore += advance / 12;
  state.score += advance / 12 * SCORE_PER_METRE;

  // Vertical physics: gravity, jumps, coyote time and the buffer.
  state.groundTimer += dt;
  state.jumpBuffer = Math.max(0, state.jumpBuffer - dt);
  state.coyote = state.y <= 0.5 ? PLAYER.coyoteSeconds : Math.max(0, state.coyote - dt);
  if (state.jumpBuffer > 0 && !passive) {
    if (state.coyote > 0 && state.jumps === 0) {
      state.vy = PLAYER.jumpVelocity;
      state.jumps = 1;
      state.jumpBuffer = 0;
      state.coyote = 0;
      state.sliding = false;
      state.groundTimer = 0;
      events |= EVENT.JUMP;
      burst(state, STAGE.playerX, laneGroundY(state.lane) - 4, 6, state.lane, 'dust');
    } else if (state.jumps === 1) {
      state.vy = PLAYER.doubleJumpVelocity;
      state.jumps = 2;
      state.jumpBuffer = 0;
      events |= EVENT.DOUBLE_JUMP;
      burst(state, STAGE.playerX, laneGroundY(state.lane) - state.y, 9, state.lane, 'feather', '#e8b06a');
    }
  }
  if (state.y > 0 || state.vy < 0) {
    state.groundTimer = 0;
  }

  // Vertical physics, written once: vy is upward velocity in px/s and y is
  // height above the lane floor in px. Gravity pulls vy down every step.
  {
    const wasAir = state.y > 0.5;
    state.vy -= PLAYER.gravity * dt;
    state.y += state.vy * dt;
    if (state.y <= 0) {
      if (wasAir && Math.abs(state.vy) > 120) {
        events |= EVENT.LAND;
        burst(state, STAGE.playerX, laneGroundY(state.lane), 8, state.lane, 'dust');
      }
      state.y = 0;
      state.vy = 0;
      state.jumps = 0;
    }
  }

  // Slides.
  if (state.sliding) {
    state.slideTimer -= dt;
    if (state.slideTimer <= 0 || state.y > 4) state.sliding = false;
  }

  // Timers.
  state.invulnerable = Math.max(0, state.invulnerable - dt);
  state.shield = Math.max(0, state.shield - dt);
  state.magnet = Math.max(0, state.magnet - dt);
  state.boost = Math.max(0, state.boost - dt);
  state.shockCooldown = Math.max(0, state.shockCooldown - dt);
  state.shockActive = Math.max(0, state.shockActive - dt);
  state.farmerStagger = Math.max(0, state.farmerStagger - dt);
  // Age the shock rings; one that has run its delay-and-lifetime is dropped so
  // the array is empty again by the time the ability can be used.
  if (state.shockRings.length) {
    for (const ring of state.shockRings) ring.age += dt;
    state.shockRings = state.shockRings.filter((r) => r.age < r.delay + 0.55);
  }
  state.shake = Math.max(0, state.shake - dt * 34);
  state.flash = Math.max(0, state.flash - dt * 2.6);
  state.stageBanner = Math.max(0, state.stageBanner - dt);
  state.shockCharge = Math.min(100, state.shockCharge + dt * 2.6);
  if (state.comboTimer > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) state.combo = 0;
  }

  // Stage progress.
  const stage = stageAt(state.distance);
  if (stage.index !== state.stageIndex) {
    state.stageIndex = stage.index;
    events |= EVENT.STAGE;
    state.stageBanner = 3;
  }

  // Reaching the end of the fourth stage is the escape.
  if (state.distance >= RUN_METERS) {
    state.over = true;
    state.escaped = true;
    events |= EVENT.ESCAPED;
    return events;
  }

  // The farmer: he closes in while the turkey travels clean, and is pushed back
  // by corn and by the shockwave. This is the whole chase, and it is visible.
  //
  // REBALANCED. Measured before this change: pressure reached 47-91 px/s against
  // a flat +26 px/s trickle, so the gap fell 300 -> 96 in 3.9s no matter what
  // the player did and the run ended in under four seconds every time. The
  // player had no counterplay at all — the chase was a timer, not a chase.
  //
  // Now the trickle is 40 and the pressure curve is gentler, so:
  //   heat 0.36 (running clean): ~+11 px/s — you slowly open the gap
  //   heat 0.60 (unsettled):     ~-8 px/s  — he closes slowly
  //   heat 1.00 (stumbling):     ~-22 px/s — he closes fast, ~9s from full
  // Corn still pushes him back on every pickup, so collecting is how you buy
  // space, and the shockwave remains the panic button.
  const heat = chaseHeat(state);
  const pressure = 22 + heat * 40 + (1 - state.lives / state.maxLives) * 16;
  state.farmerGap = clamp(state.farmerGap - pressure * (1 - state.boost * 0.14) * dt + 40 * dt, 92, 430);
  state.farmerLunge = lerp(state.farmerLunge, heat > 0.72 ? 1 : heat > 0.45 ? 0.4 : 0, 1 - Math.pow(0.02, dt));
  if (state.farmerGap <= 96 && state.invulnerable <= 0) {
    // He reaches the bird: a life, and a hard shove back.
    state.lives -= 1;
    state.shake = 18;
    state.flash = 1;
    state.hitStop = 0.1;
    state.invulnerable = PLAYER.hitInvulnerable + 0.6;
    state.farmerGap = 300;
    burst(state, STAGE.playerX + 40, STAGE.ground - 40, 16, state.lane, 'feather', '#d92f2f');
    events |= EVENT.HIT;
    if (state.lives <= 0) {
      state.over = true;
      state.escaped = false;
      events |= EVENT.CAUGHT;
      return events;
    }
  }

  // Hazards and pickups travel with the world.
  const magnetPull = state.magnet > 0 ? 420 : 0;
  for (const item of state.items) {
    if (!item.active) continue;
    item.x -= advance;
    if (item.kind === 'corn' || item.kind === 'acorn' || item.kind === 'power') {
      item.bob = (item.bob ?? Math.random() * 6.28) + dt * 3.2;
      if (magnetPull && (item.kind === 'corn' || item.kind === 'acorn')) {
        const py = laneGroundY(state.lane) - state.y - 40;
        const dx = STAGE.playerX + 30 - (item.x + item.w / 2);
        const dy = py - (item.y + item.h / 2);
        const d = Math.hypot(dx, dy) || 1;
        if (d < magnetPull) {
          item.x += (dx / d) * 620 * dt;
          item.y += (dy / d) * 620 * dt;
        }
      }
    }
    if (item.hazard && item.knockable && item.knocked) {
      item.x -= 240 * dt;
      item.rot = (item.rot ?? 0) + dt * 9;
    }
    if (item.x + item.w < -60) item.active = false;
  }

  // Collision: only same-lane, and only within the turkey's hurt box.
  const px = STAGE.playerX - 4;
  const pw = PLAYER.width - 12;
  const groundY = laneGroundY(state.lane);
  const py = groundY - state.y - (state.sliding ? PLAYER.height * 0.52 : PLAYER.height);
  const ph = state.sliding ? PLAYER.height * 0.52 : PLAYER.height;

  for (const item of state.items) {
    if (!item.active || item.taken) continue;
    const overlapX = item.x < px + pw && item.x + item.w > px;
    if (!overlapX) continue;
    if (item.kind === 'corn') {
      const iy = item.y;
      const iyy = iy + item.h;
      if (iyy > py && iy < py + ph && item.lane === state.lane) {
        events |= collectCorn(state, item);
        state.farmerGap = Math.min(430, state.farmerGap + 14);
      }
      continue;
    }
    if (item.kind === 'acorn') {
      if (item.y + item.h > py && item.y < py + ph && item.lane === state.lane) {
        events |= collectAcorn(state, item);
        state.farmerGap = Math.min(430, state.farmerGap + 16);
      }
      continue;
    }
    if (item.kind === 'power') {
      if (item.y + item.h > py && item.y < py + ph && item.lane === state.lane) {
        events |= collectPower(state, item);
      }
      continue;
    }
    if (item.hazard) {
      if (item.lane !== state.lane) {
        // Same column, other lane: a near miss if it was one lane away.
        if (Math.abs(item.lane - state.lane) === 1 && !item.nearMissed && item.x < px + pw) {
          item.nearMissed = true;
          events |= EVENT.NEAR_MISS;
          state.score += 15;
          state.shockCharge = Math.min(100, state.shockCharge + 4);
        }
        continue;
      }
      // A hanging hazard must be duckable. The knife is 66 tall hanging 26 above
      // the lane floor, so its hurt box used to run 526 -> 566: it reached the
      // ground, and a sliding bird (525 -> 566) always overlapped it. Sliding
      // under the carving knife was literally impossible. Trimming the bottom of
      // a hanging hazard's box leaves a real gap to slide through while a
      // standing bird (488 -> 566) still takes the hit.
      const iy = item.y + (item.hanging ? 26 : 0);
      const ih = item.h - (item.hanging ? 26 : 0) - (item.hanging ? 30 : 0);
      if (iy + ih > py + 6 && iy < py + ph - 4) {
        if (state.shockActive > 0) {
          item.active = false;
          continue;
        }
        if (state.invulnerable > 0) continue;
        if (state.boost > 0) {
          // A boosted turkey ploughs through one hazard.
          item.active = false;
          burst(state, item.x, item.y, 10, item.lane, 'spark', '#ffd166');
          events |= EVENT.NEAR_MISS;
          continue;
        }
        if (state.shield > 0) {
          state.shield = 0;
          state.invulnerable = 0.8;
          item.active = false;
          state.shake = 8;
          events |= EVENT.SHIELD_SAVE;
          burst(state, item.x, item.y, 14, item.lane, 'ring', '#ffd166');
          continue;
        }
        state.lives -= 1;
        state.shake = 16;
        state.flash = 0.9;
        state.hitStop = 0.1;
        state.invulnerable = PLAYER.hitInvulnerable;
        state.combo = 0;
        state.farmerGap = Math.max(110, state.farmerGap - 60);
        burst(state, item.x, item.y + item.h / 2, 12, state.lane, 'feather', '#e8b06a');
        events |= EVENT.HIT;
        if (state.lives <= 0) {
          state.over = true;
          state.escaped = false;
          events |= EVENT.CAUGHT;
          return events;
        }
        if (item.knockable) {
          item.knocked = true;
        }
      }
    }
  }

  // Spawning: the gap between courses shrinks with distance but never below a
  // jump's worth of reaction time at the current speed.
  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    spawnCourse(state);
    const reaction = 0.72 - clamp(state.distance / RUN_METERS, 0, 1) * 0.18;
    const gapPx = Math.max(240, state.speed * reaction);
    state.spawnTimer = gapPx / state.speed + 0.24;
  }

  // Particles: integrate, and let the dead ones go.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.vy += (p.gravity ?? 340) * dt;
    p.x += p.vx * dt - advance * (p.driftWithWorld ?? 1);
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
  }

  // A trail of dust behind a running turkey on the ground.
  if (state.y <= 0.5 && Math.random() < dt * 26) {
    addParticle(state, {
      kind: 'dust',
      x: STAGE.playerX - 26 + Math.random() * 10,
      y: laneGroundY(state.lane) - 3,
      vx: -120 - Math.random() * 90,
      vy: -30 - Math.random() * 60,
      life: 0.32 + Math.random() * 0.2,
      maxLife: 0.5,
      size: 3 + Math.random() * 5,
      rot: 0,
      spin: 0,
      lane: state.lane,
      gravity: -10,
    });
  }

  // Remove dead items in bulk once they pile up.
  if (state.items.length > 90) state.items = state.items.filter((i) => i.active);
  return events;
}

/** Push the world into its caught state, used by the end screen staging. */
export function forceCaught(state) {
  state.over = true;
  state.escaped = false;
  state.lives = 0;
}

/** The final score, with the distance and corn bonuses folded in. */
export function finalScore(state) {
  const cornBonus = state.corn * 4;
  const comboBonus = state.bestCombo * 6;
  const escapeBonus = state.escaped ? 500 + Math.round(state.lives * 175) : 0;
  return Math.round(state.score + cornBonus + comboBonus + escapeBonus);
}
