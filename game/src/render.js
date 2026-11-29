// Rendering: composes one frame.
import { VIEW, STAGE, STAGES, PLAYER, stageAt, RUN_METERS, COLORS } from './config.js';
import { TAU, alpha, clamp, lerp, mix, roundRect, plateText, easeOutCubic, easeOutBack } from './util.js';
import { drawWord } from './wordmark.js';
import { drawSky, drawScenery, drawGround, drawWeather, drawHaze } from './scenery.js';
import { drawTurkey, runPose } from './turkey.js';
import { drawFarmer, farmerPose } from './farmer.js';
import {
  drawBarrel,
  drawPitchfork,
  drawCrate,
  drawOven,
  drawKnife,
  drawPot,
  drawSawblade,
  drawCorn,
  drawGoldenAcorn,
  drawPie,
  drawMagnet,
  drawPotion,
} from './props.js';
import { drawParticles, drawShockwave, drawFlash, drawSpeedLines, beginShake } from './fx.js';
import { chaseHeat, finalScore } from './world.js';

const W = VIEW.width;
const H = VIEW.height;

export const SCREEN = {
  TITLE: 'title',
  HOWTO: 'howto',
  SETTINGS: 'settings',
  PLAY: 'play',
  PAUSE: 'pause',
  END: 'end',
};

/** The scroll offsets for the three parallax layers of the current stage. */
export function layerOffsets(state) {
  const d = state.distance;
  const px = d * 12;
  return { far: px * 0.22, mid: px * 0.55, near: px * 1.3 };
}

/** Draw one prop item at its place in the world. */
function drawItem(ctx, item, state, t) {
  const s = [1, 0.95, 0.9][item.lane] ?? 1;
  const yOff = item.lane === 0 ? 0 : item.lane === 1 ? -26 : -52;
  const x = item.x;
  const y = item.y - 0 + yOff + (item.kind === 'corn' || item.kind === 'acorn' || item.kind === 'power' ? Math.sin(item.bob ?? 0) * 5 : 0);
  switch (item.kind) {
    case 'barrel':
      drawBarrel(ctx, x, y, item.w * s, item.h * s, t, item.rot ?? 0);
      break;
    case 'pitchfork':
      drawPitchfork(ctx, x, y - 6, item.w * s, item.h * s, t);
      break;
    case 'crate':
      drawCrate(ctx, x, y, item.w * s, item.h * s, t);
      break;
    case 'oven':
      drawOven(ctx, x, y, item.w * s, item.h * s, t, chaseHeat(state));
      break;
    case 'knife': {
      // A hanging knife swings on its cord and bobs at head height.
      const swing = Math.sin(t * 2.4 + item.x * 0.01) * 0.07;
      drawKnife(ctx, x, y, item.w * s, item.h * s, t, swing);
      ctx.strokeStyle = alpha('#2a1a10', 0.45);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + item.w / 2, y - 4);
      ctx.lineTo(x + item.w / 2, 0);
      ctx.stroke();
      break;
    }
    case 'pot':
      drawPot(ctx, x, y, item.w * s, item.h * s, t);
      break;
    case 'sawblade':
      drawSawblade(ctx, x, y, item.w * s, item.h * s, t);
      break;
    case 'corn': {
      const cx = x + item.w / 2;
      const cy = y + item.h / 2;
      // A soft glow so corn reads against busy scenery.
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 30);
      g.addColorStop(0, alpha('#ffe38a', 0.3));
      g.addColorStop(1, alpha('#ffe38a', 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 30, 0, TAU);
      ctx.fill();
      drawCorn(ctx, cx, cy, item.w * 0.5 * s, t, 0);
      break;
    }
    case 'acorn': {
      const cx = x + item.w / 2;
      const cy = y + item.h / 2;
      drawGoldenAcorn(ctx, cx, cy, item.w * 0.5 * s, t);
      break;
    }
    case 'power': {
      const cx = x + item.w / 2;
      const cy = y + item.h / 2;
      if (item.power === 'pie') drawPie(ctx, cx, cy, item.w * 0.5 * s, t);
      else if (item.power === 'magnet') drawMagnet(ctx, cx, cy, item.w * 0.5 * s, t);
      else if (item.power === 'cider') drawPotion(ctx, cx, cy, item.w * 0.5 * s, t);
      else drawHeart(ctx, cx, cy, item.w * 0.5 * s, t);
      break;
    }
    default:
      break;
  }
}

/** A heart pickup: a spare life, drawn quickly and clearly. */
function drawHeart(ctx, x, y, r, t) {
  const pulse = 1 + Math.sin(t * 5) * 0.07;
  const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.4);
  glow.addColorStop(0, alpha('#ff6b6b', 0.42));
  glow.addColorStop(1, alpha('#ff6b6b', 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.4, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e8483f';
  ctx.beginPath();
  ctx.moveTo(0, r * 0.85);
  ctx.bezierCurveTo(-r * 1.15, r * 0.05, -r * 0.72, -r * 0.95, 0, -r * 0.36);
  ctx.bezierCurveTo(r * 0.72, -r * 0.95, r * 1.15, r * 0.05, 0, r * 0.85);
  ctx.fill();
  ctx.fillStyle = alpha('#ffffff', 0.55);
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, -r * 0.3, r * 0.2, r * 0.14, -0.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** The playfield: sky, three parallax layers, ground, props, actors, effects. */
export function drawWorld(ctx, state, t) {
  const stage = STAGES[Math.min(state.stageIndex, STAGES.length - 1)];
  const heat = chaseHeat(state);
  const off = layerOffsets(state);

  drawSky(ctx, stage, t, heat);
  drawScenery(ctx, stage.id, 'far', off.far, t, stage);
  drawScenery(ctx, stage.id, 'mid', off.mid, t, stage);
  drawGround(ctx, stage, state.distance * 12, t);
  drawScenery(ctx, stage.id, 'near', off.near, t, stage);

  // The caravan of props already on the field, in depth order: the far lane
  // first so the turkey overlaps it and reads as in front.
  const sorted = [...state.items].filter((i) => i.active).sort((a, b) => b.lane - a.lane);
  for (const item of sorted) drawItem(ctx, item, state, t);

// The farmer behind the turkey: he is the reason the bird is running.
  const farmerDist = 60 + state.farmerGap;
  const behindBird = clamp(1 - (state.farmerGap - 110) / 180, 0, 1);
  const fp = farmerPose(t, heat, state.farmerLunge);
// While he is reeling from a Gobble Shockwave he throws his arms up, stops shouting and leans back.
  const stagger = clamp(state.farmerStagger / 0.7, 0, 1);
  drawFarmer(ctx, STAGE.playerX - farmerDist * 0.62, STAGE.ground + 12, {
    ...fp,
    dim: 0.10 + behindBird * 0.20,
    lunge: fp.lunge * (1 - stagger),
    anger: fp.anger * (1 - stagger * 0.75),
    shout: stagger > 0.25 ? 0 : fp.shout,
    stagger,
  });

  // The turkey, at the fixed player column, on its lane's floor.
  const laneY = STAGE.ground + state.laneOffset;
  const pose = runPose(t, clamp((state.speed - 320) / 340, 0, 1), state.y > 2, state.sliding);
  if (state.invulnerable > 0 && Math.floor(t * 18) % 2 === 0) {
    pose.dim = 0.45;
  }
  if (state.boost > 0) pose.glow = 0.8;
  if (state.shield > 0) pose.glow = Math.max(pose.glow, 0.5);
  const hop = state.y;
  drawTurkey(ctx, STAGE.playerX, laneY - hop, {
    ...pose,
    t,
    lookX: 0.55,
    lookY: state.y > 2 ? -0.4 : 0.15,
    brow: heat > 0.7 ? 0.55 : heat > 0.4 ? 0.25 : -0.1,
    beakOpen: heat > 0.6 ? 0.5 : 0.1,
  });

  // A contact shadow under both actors, so neither floats.
  const shadowAlpha = 0.26 * clamp(1 - hop / 260, 0.2, 1);
  ctx.fillStyle = alpha('#2b1a10', shadowAlpha);
  ctx.beginPath();
  ctx.ellipse(STAGE.playerX, laneY + 2, 40 - hop * 0.05, 10, 0, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(STAGE.playerX - farmerDist * 0.62, STAGE.ground + 16, 44, 11, 0, 0, TAU);
  ctx.fill();

  drawParticles(ctx, state.particles);
  drawShockwave(ctx, state);
  drawWeather(ctx, stage.id, t, 0.5 + heat * 0.5);
  drawSpeedLines(ctx, t, clamp((state.speed - 420) / 240, 0, 1), W);
  drawHaze(ctx, stage, heat);
}

/** A shield bubble and other status overlays that sit above the turkey. */
export function drawStatusFX(ctx, state, t) {
  if (state.shield > 0) {
    const cy = STAGE.ground + state.laneOffset - state.y - 42;
    const a = 0.28 + Math.sin(t * 6) * 0.1;
    const g = ctx.createRadialGradient(STAGE.playerX, cy, 20, STAGE.playerX, cy, 66);
    g.addColorStop(0, alpha('#ffd166', 0));
    g.addColorStop(0.75, alpha('#ffd166', a * 0.5));
    g.addColorStop(1, alpha('#fff3cc', a));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(STAGE.playerX, cy, 66, 0, TAU);
    ctx.fill();
  }
  if (state.magnet > 0) {
    const cy = STAGE.ground + state.laneOffset - state.y - 42;
    ctx.strokeStyle = alpha('#ff8a8a', 0.3 + Math.sin(t * 8) * 0.1);
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(STAGE.playerX, cy, 60 + i * 16 + Math.sin(t * 5 + i) * 4, 0, TAU);
      ctx.stroke();
    }
  }
}

/** The HUD: score, distance, lives, corn, the shockwave meter, the chase gauge. */
export function drawHud(ctx, state, t, fonts) {
  const stage = STAGES[Math.min(state.stageIndex, STAGES.length - 1)];
  const heat = chaseHeat(state);
  const pad = 22;

  // Top-left: the stage plate, score and distance.
  ctx.save();
  roundRect(ctx, pad, pad, 320, 96, 14);
  const panel = ctx.createLinearGradient(pad, pad, pad, pad + 96);
  panel.addColorStop(0, 'rgba(43,26,16,0.78)');
  panel.addColorStop(1, 'rgba(43,26,16,0.62)');
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.strokeStyle = alpha(stage.accent, 0.7);
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 15px ${fonts}`;
  ctx.fillStyle = alpha(stage.accent, 0.95);
  ctx.fillText(`${stage.name}`, pad + 16, pad + 26);
  ctx.font = `800 34px ${fonts}`;
  ctx.fillStyle = COLORS.cream;
  ctx.fillText(String(Math.round(state.score)).padStart(6, '0'), pad + 16, pad + 64);
  ctx.font = `700 15px ${fonts}`;
  ctx.fillStyle = alpha(COLORS.creamDim, 0.85);
  ctx.fillText(`DISTANCE ${Math.floor(state.distance)} m / ${RUN_METERS} m`, pad + 16, pad + 86);
  ctx.restore();

  // Top-right: lives, corn, and the progress of the run.
  ctx.save();
  const livesW = 168;
  const rx = W - pad - livesW;
  roundRect(ctx, rx, pad, livesW, 96, 14);
  ctx.fillStyle = 'rgba(43,26,16,0.72)';
  ctx.fill();
  ctx.strokeStyle = alpha(stage.accent, 0.6);
  ctx.lineWidth = 2;
  ctx.stroke();
  // Lives as little feather hearts.
  ctx.textAlign = 'right';
  ctx.font = `800 14px ${fonts}`;
  ctx.fillStyle = alpha(COLORS.creamDim, 0.8);
  ctx.fillText('HEALTH', W - pad - 16, pad + 24);
  for (let i = 0; i < state.maxLives; i += 1) {
    const hx = W - pad - 28 - i * 27;
    const alive = i < state.lives;
    ctx.save();
    ctx.translate(hx, pad + 44);
    ctx.globalAlpha = alive ? 1 : 0.22;
    ctx.fillStyle = alive ? '#e8483f' : '#6b4a2e';
    ctx.beginPath();
    ctx.moveTo(0, 7);
    ctx.bezierCurveTo(-10, 0, -6.5, -8, 0, -3);
    ctx.bezierCurveTo(6.5, -8, 10, 0, 0, 7);
    ctx.fill();
    ctx.restore();
  }
  // Corn.
  ctx.textAlign = 'right';
  ctx.font = `800 20px ${fonts}`;
  ctx.fillStyle = '#ffe38a';
  ctx.fillText(`🌽 ${state.corn}`, W - pad - 16, pad + 82);
  ctx.restore();

  // Centre-top: the chase gauge. A farmer icon closing on a turkey icon is the
  // clearest possible statement of how much danger the player is in.
  const gw = 300;
  const gx = W / 2 - gw / 2;
  const gy = pad + 6;
  ctx.save();
  roundRect(ctx, gx, gy, gw, 54, 12);
  ctx.fillStyle = 'rgba(43,26,16,0.68)';
  ctx.fill();
  ctx.strokeStyle = heat > 0.7 ? alpha('#d92f2f', 0.9) : alpha(stage.accent, 0.5);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `800 12px ${fonts}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = heat > 0.72 ? '#ff9a8a' : alpha(COLORS.creamDim, 0.9);
  ctx.fillText(heat > 0.72 ? 'HE IS RIGHT BEHIND YOU!' : 'FARMER PURSUIT', W / 2, gy + 16);
  // The track.
  const trackX = gx + 34;
  const trackW = gw - 68;
  const trackY = gy + 34;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, trackX, trackY - 4, trackW, 8, 4);
  ctx.fill();
  const closeness = clamp(1 - (state.farmerGap - 92) / 338, 0, 1);
  const fg = ctx.createLinearGradient(trackX, 0, trackX + trackW, 0);
  fg.addColorStop(0, '#7bbf4a');
  fg.addColorStop(0.55, '#f9b53a');
  fg.addColorStop(1, '#d92f2f');
  ctx.fillStyle = fg;
  roundRect(ctx, trackX, trackY - 4, trackW * closeness, 8, 4);
  ctx.fill();
  // Turkey marker on the left, farmer marker sliding toward it.
  const turkeyX = trackX - 20;
  const farmerX = trackX + trackW * closeness + 20;
  ctx.fillStyle = '#f9b53a';
  ctx.beginPath();
  ctx.arc(turkeyX, trackY, 7, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath();
  ctx.arc(turkeyX + 3, trackY - 9, 3, 0, TAU);
  ctx.fill();
  ctx.fillStyle = heat > 0.7 ? '#ff6b5b' : '#d8b06a';
  ctx.beginPath();
  ctx.arc(farmerX, trackY, 8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#3a2a1e';
  ctx.beginPath();
  ctx.arc(farmerX, trackY - 9, 5, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Bottom-left: the shockwave meter.
  const mw = 226;
  const mx = pad;
  const my = H - 88;
  ctx.save();
  roundRect(ctx, mx, my, mw, 62, 12);
  ctx.fillStyle = 'rgba(43,26,16,0.72)';
  ctx.fill();
  ctx.strokeStyle = alpha(stage.accent, 0.55);
  ctx.lineWidth = 2;
  ctx.stroke();
  const ready = state.shockCharge >= PLAYER.shockwaveCost && state.shockCooldown <= 0;
  ctx.textAlign = 'left';
  ctx.font = `800 13px ${fonts}`;
  ctx.fillStyle = ready ? '#ffe38a' : alpha(COLORS.creamDim, 0.7);
  ctx.fillText(ready ? 'GOBBLE SHOCKWAVE — F' : state.shockCooldown > 0 ? `RECHARGING ${state.shockCooldown.toFixed(1)}s` : `CHARGING ${Math.round(state.shockCharge)}%`, mx + 14, my + 22);
  const barW = mw - 28;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  roundRect(ctx, mx + 14, my + 32, barW, 14, 7);
  ctx.fill();
  const charge = state.shockCharge / 100;
  const cg = ctx.createLinearGradient(mx + 14, 0, mx + 14 + barW, 0);
  if (ready) {
    cg.addColorStop(0, '#ffe38a');
    cg.addColorStop(0.5, '#ffb347');
    cg.addColorStop(1, '#ff8a2c');
  } else {
    cg.addColorStop(0, '#6e8b46');
    cg.addColorStop(1, '#a8c46a');
  }
  ctx.fillStyle = cg;
  roundRect(ctx, mx + 14, my + 32, Math.max(6, barW * charge), 14, 7);
  ctx.fill();
  if (ready) {
    ctx.strokeStyle = alpha('#fff0c0', 0.5 + Math.sin(t * 6) * 0.3);
    ctx.lineWidth = 2;
    roundRect(ctx, mx + 13, my + 31, barW + 2, 16, 8);
    ctx.stroke();
  }
  ctx.restore();

  // Bottom-right: the run progress rail, four stage pips.
  ctx.save();
  const railW = 232;
  const rx2 = W - pad - railW;
  roundRect(ctx, rx2, H - 88, railW, 62, 12);
  ctx.fillStyle = 'rgba(43,26,16,0.72)';
  ctx.fill();
  ctx.strokeStyle = alpha(stage.accent, 0.55);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `800 12px ${fonts}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = alpha(COLORS.creamDim, 0.8);
  ctx.fillText('THE ESCAPE', rx2 + 14, H - 66);
  const segW = (railW - 28) / 4;
  for (let i = 0; i < 4; i += 1) {
    const sx = rx2 + 14 + i * segW;
    const done = i < state.stageIndex;
    const active = i === state.stageIndex;
    ctx.fillStyle = done ? alpha('#7bbf4a', 0.85) : active ? alpha(stage.accent, 0.95) : 'rgba(255,255,255,0.14)';
    roundRect(ctx, sx + 2, H - 56, segW - 6, 12, 6);
    ctx.fill();
  }
  ctx.font = `700 11px ${fonts}`;
  ctx.fillStyle = alpha(COLORS.creamDim, 0.7);
  ctx.fillText(`${Math.floor(state.distance)} / ${RUN_METERS} METRES`, rx2 + 14, H - 34);
  ctx.restore();

  // The stage banner, a title card that slides in on every new stage.
  if (state.stageBanner > 0) {
    const k = clamp(state.stageBanner / 3, 0, 1);
    const inK = clamp((1 - k) * 4, 0, 1);
    const alphaK = Math.min(1, Math.sin(inK * Math.PI) * 1.6);
    ctx.save();
    ctx.globalAlpha = alphaK * 0.95;
    const bh = 118;
    const by = H * 0.28;
    ctx.fillStyle = 'rgba(28,14,6,0.72)';
    ctx.fillRect(0, by, W, bh);
    ctx.fillStyle = alpha(stage.accent, 0.9);
    ctx.fillRect(0, by, W, 4);
    ctx.fillRect(0, by + bh - 4, W, 4);
    plateText(ctx, `STAGE ${state.stageIndex + 1} OF 4`, W / 2, by + 34, 20, '800', alpha(COLORS.creamDim, 0.9), 'rgba(0,0,0,0)');
    plateText(ctx, stage.name, W / 2, by + 72, 52, '800', COLORS.cream, 'rgba(28,14,6,0.8)');
    plateText(ctx, stage.subtitle, W / 2, by + 100, 18, '600', alpha(stage.accent, 0.95), 'rgba(0,0,0,0)');
    ctx.restore();
  }
}

/** The title screen: logo, turkey, menu, animated autumn background. */
export function drawTitle(ctx, t, ui, fonts) {
  const stage = STAGES[0];
  // Background: the farm, at a slow idle scroll.
  const idle = { distance: 0, stageIndex: 0, items: [], particles: [], farmerGap: 400, y: 0, laneOffset: 0, sliding: false, speed: 300, invulnerable: 0, boost: 0, shield: 0, lives: 3, shockCharge: 100, shockCooldown: 0, shockActive: 0, maxLives: 3, corn: 0, score: 0 };
  drawSky(ctx, stage, t, 0);
  drawScenery(ctx, 'farm', 'far', t * 22, t, stage);
  drawScenery(ctx, 'farm', 'mid', t * 46, t, stage);
  drawGround(ctx, stage, t * 96, t);
  drawScenery(ctx, 'farm', 'near', t * 118, t, stage);

// Barnaby, far off on the road and closing.
  {
    const step = (t * 0.16) % 1;
    const fxx = W * 0.055 + step * W * 0.09;
    const fyy = H * 0.745;
    ctx.save();
// 0.62 alpha and a lighter dim: at 0.42/0.62 he was so low-contrast against the hills that reviewers missed him entirely.
    ctx.globalAlpha = 0.72;
    ctx.translate(fxx, fyy);
    ctx.scale(0.95, 0.95);
    // A plume of dust behind him, so his approach reads as motion.
    for (let i = 0; i < 4; i += 1) {
      const puff = (t * 0.9 + i * 0.22) % 1;
      ctx.fillStyle = `rgba(72,40,20,${0.22 * (1 - puff)})`;
      ctx.beginPath();
      ctx.ellipse(-30 - puff * 70, -4 - puff * 16, 16 + puff * 22, 9 + puff * 13, 0, 0, TAU);
      ctx.fill();
    }
    drawFarmer(ctx, 0, 0, {
      t,
      stride: t * 7.5,
      lunge: 0.35,
      anger: 0.9,
      shout: 0.25,
      dim: 0.42,
      scale: 1,
    });
    ctx.restore();
  }

  // Vignette: darken the edges, leave the middle clear.
  const v = ctx.createRadialGradient(W * 0.74, H * 0.52, 120, W * 0.74, H * 0.52, 760);
  v.addColorStop(0, 'rgba(255,236,190,0.10)');
  v.addColorStop(0.45, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(26,12,4,0.72)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);

// A DARK backing shade behind the hero, before the bird is drawn.
  const shade = ctx.createRadialGradient(W * 0.745, H * 0.74, 30, W * 0.745, H * 0.70, 400);
  shade.addColorStop(0, 'rgba(24,10,4,0.60)');
  shade.addColorStop(0.55, 'rgba(28,12,5,0.34)');
  shade.addColorStop(1, 'rgba(28,12,5,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);

// The hero bird, standing on a hay bale at the right of the frame so the menu column on the left never covers it.
  const bx = W * 0.735;
  const by = H * 0.83;
  ctx.save();
  // Hay bale plinth.
  ctx.fillStyle = alpha('#c9a05a', 0.95);
  roundRect(ctx, bx - 130, by - 6, 260, 46, 10);
  ctx.fill();
  ctx.fillStyle = alpha('#a87f3f', 0.9);
  roundRect(ctx, bx - 130, by + 22, 260, 18, 8);
  ctx.fill();
  ctx.strokeStyle = alpha('#8a6428', 0.6);
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i += 1) {
    ctx.beginPath();
    ctx.moveTo(bx - 110 + i * 44, by - 2);
    ctx.lineTo(bx - 104 + i * 44, by + 38);
    ctx.stroke();
  }
  ctx.restore();

  const bob = Math.sin(t * 2.1) * 5;
  const squash = 1 + Math.sin(t * 2.1) * 0.03;
// A real blink is a brief event, not a slow sine that spends most of its cycle half-closed.
  const blinkPhase = (t * 0.5) % 1;
  const blink = blinkPhase < 0.06 ? Math.sin((blinkPhase / 0.06) * Math.PI) : 0;
// Running in place, not parked.
  const stride = t * 8.4;
  drawTurkey(ctx, bx, by - 6 + bob, {
    t,
    scale: 1.85,
    squash,
    stretch: 2 - squash,
    rot: -0.05 + Math.sin(stride) * 0.022,
    tailOpen: 0.95 + Math.sin(t * 1.7) * 0.05,
    wingAngle: 0.42 + Math.sin(stride) * 0.22,
    wingFlap: 0.12,
    lookX: 0.45 + Math.sin(t * 0.9) * 0.25,
    lookY: -0.08,
    blink,
    // Determined, not bored: brows down, beak open mid-gobble.
    brow: 0.55,
    browDip: 0.35,
    beakOpen: 0.42 + Math.max(0, Math.sin(t * 1.9)) * 0.3,
    legSwing: [Math.sin(stride) * 1.15, Math.sin(stride + Math.PI) * 1.15],
    legLift: [Math.max(0, Math.sin(stride)) * 0.7, Math.max(0, Math.sin(stride + Math.PI)) * 0.7],
    wattleSwing: Math.sin(stride) * 0.5,
    rim: 1,
  });

  // Scattered autumn leaves drifting over the title.
  drawWeather(ctx, 'farm', t, 0.85);

  // The logo: a chunky serif wordmark with a warm inner shadow, left of centre
  // above the menu column.
  const logoY = H * 0.19;
  const logoX = ui.menuX;
  ctx.save();
  ctx.translate(logoX, logoY);
  ctx.rotate(Math.sin(t * 1.1) * 0.006);
  const scaleIn = ui.logoIn;
  ctx.scale(scaleIn, scaleIn);
  // Backing glow, warm and tight behind the lockup only.
  const lg = ctx.createRadialGradient(0, 30, 30, 0, 30, 330);
  lg.addColorStop(0, alpha('#ffb050', 0.30));
  lg.addColorStop(0.6, alpha('#e0551f', 0.10));
  lg.addColorStop(1, alpha('#e0551f', 0));
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.arc(0, 30, 330, 0, TAU);
  ctx.fill();

// The wordmark, two lines, hand-built paths — see wordmark.js.
  drawWord(ctx, 'GOBBLE', 0, -16, 78, { skew: 0.06 });
  drawWord(ctx, '& GO!', 0, 76, 78, {
    face: ['#ff8a5c', '#b3221a'],
    hi: '#ffd9c0',
    skew: 0.06,
  });
  ctx.restore();

  // A thin gold rule and the subtitle, held to the wordmark's width.
  ctx.strokeStyle = alpha('#ffcf6a', 0.65);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(logoX - 190, logoY + 132);
  ctx.lineTo(logoX + 190, logoY + 132);
  ctx.stroke();
  plateText(ctx, 'THE GREAT THANKSGIVING ESCAPE', logoX, logoY + 160, 19, '700', '#ffdca8', 'rgba(38,14,4,0.85)');

  // The menu buttons.
  drawMenu(ctx, ui, fonts, t);

  // Best score and the controls hint, on their own plates so neither is lost
  // against the dark foreground.
  const plate = (x, y, w, h) => {
    ctx.fillStyle = 'rgba(32,16,6,0.55)';
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
  };
  if (ui.best > 0) {
    ctx.font = `700 15px ${fonts}`;
    ctx.textAlign = 'left';
    plate(16, H - 44, 128, 30);
    ctx.fillStyle = alpha(COLORS.cream, 0.95);
    ctx.fillText(`BEST ${ui.best.toLocaleString('en-US')}`, 30, H - 23);
  }
  ctx.textAlign = 'right';
  ctx.font = `700 14px ${fonts}`;
  plate(W - 316, H - 44, 300, 30);
  ctx.fillStyle = alpha(COLORS.cream, 0.92);
  ctx.fillText('ENTER select · ↑↓ move · M mute', W - 30, H - 23);
  void idle;
}

/** Draw the button list, with hover and keyboard focus both visible. */
export function drawMenu(ctx, ui, fonts, t) {
  const btns = ui.buttons;
// Geometry comes from `ui.menuLayout`, which the caller may have set for a panel-specific position (settings puts its Back button at the bottom of the panel).
  const geo = ui.menuLayout || { cx: W * 0.32, top: H * 0.40, w: 300, h: 44, gap: 62 };
  const cx = geo.cx;
  const startY = geo.top;
  const gap = geo.gap;
  const halfW = geo.w / 2;
  const halfH = geo.h / 2;
  for (let i = 0; i < btns.length; i += 1) {
    const b = btns[i];
    const by = startY + i * gap;
    const hot = ui.hover === i || ui.focus === i;
    const pulse = hot ? 1 + Math.sin(t * 5) * 0.012 : 1;
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(pulse, pulse);
    roundRect(ctx, -halfW, -halfH, geo.w, geo.h, halfH);
    if (hot) {
      const g = ctx.createLinearGradient(-halfW, 0, halfW, 0);
      g.addColorStop(0, '#f9b53a');
      g.addColorStop(1, '#ef7c22');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = alpha('#fff3cc', 0.9);
    } else {
      ctx.fillStyle = 'rgba(43,26,16,0.72)';
      ctx.fill();
      ctx.strokeStyle = alpha('#f9b53a', 0.5);
    }
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = `800 21px ${fonts}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = hot ? '#2b1a10' : COLORS.cream;
    ctx.fillText(b.label.toUpperCase(), 0, 1);
    ctx.restore();
  }
  // A small running turkey beside the focused button, pointing at it.
  const focusIdx = ui.hover >= 0 ? ui.hover : ui.focus;
  if (focusIdx >= 0) {
    const fy = startY + focusIdx * gap + 22;
    const peck = Math.sin(t * 9) * 0.16;
    ctx.save();
    ctx.translate(190, fy);
    ctx.rotate(-0.1 + peck * 0.3);
    ctx.fillStyle = alpha('#f9b53a', 0.9);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(20, 7);
    ctx.lineTo(0, 14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

/** The How to Play panel: keys on the left, the rules of the run on the right. */
export function drawHowTo(ctx, t, ui, fonts) {
  ctx.fillStyle = 'rgba(20,10,4,0.72)';
  ctx.fillRect(0, 0, W, H);
  const pw = 900;
  const ph = 520;
  const px = W / 2 - pw / 2;
  const py = H / 2 - ph / 2;
  roundRect(ctx, px, py, pw, ph, 22);
  const g = ctx.createLinearGradient(px, py, px, py + ph);
  g.addColorStop(0, '#3d2617');
  g.addColorStop(1, '#2b1a10');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = alpha('#f9b53a', 0.75);
  ctx.lineWidth = 3;
  ctx.stroke();

  plateText(ctx, 'HOW TO PLAY', W / 2, py + 48, 40, '800', COLORS.cream, 'rgba(0,0,0,0.4)');
  ctx.font = `600 16px ${fonts}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = alpha(COLORS.creamDim, 0.85);
  ctx.fillText('Farmer Barnaby wants a turkey dinner. Get to the sunrise instead.', W / 2, py + 78);

  const keys = [
    ['← →', 'Change lane — the turkey runs on three depths of ground'],
    ['↑ / W / SPACE', 'Jump. Press again in mid-air for a wing-flap double jump'],
    ['↓ / S', 'Slide under a hanging carving knife'],
    ['F', 'GOBBLE SHOCKWAVE — clears the hazards ahead'],
    ['P / ESC', 'Pause'],
    ['M', 'Mute'],
  ];
  const lx = px + 42;
  let ly = py + 126;
  for (const [key, desc] of keys) {
    // Key cap.
    ctx.save();
    const kw = ctx.measureText(key).width + 34;
    roundRect(ctx, lx, ly - 18, Math.max(kw, 108), 34, 8);
    ctx.fillStyle = alpha('#f9b53a', 0.16);
    ctx.fill();
    ctx.strokeStyle = alpha('#f9b53a', 0.6);
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.font = `800 15px ${fonts}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(key, lx + 17, ly + 3);
    ctx.restore();
    ctx.font = `600 15px ${fonts}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = alpha(COLORS.cream, 0.92);
    ctx.fillText(desc, lx + 210, ly + 3);
    ly += 48;
  }

  // The scoring rules on the right.
  const rx = px + 610;
  let ry = py + 126;
  ctx.textAlign = 'left';
  ctx.font = `800 15px ${fonts}`;
  ctx.fillStyle = '#ffd166';
  ctx.fillText('THE RUN', rx, ry);
  ry += 30;
  ctx.font = `600 14px ${fonts}`;
  const rules = [
    'Four stages, farm gate to open field.',
    'Reach the sunrise to escape for good.',
    'Corn charges your shockwave.',
    'Pie is a shield. Cider is speed.',
    'The farmer is always coming.',
  ];
  for (const r of rules) {
    ctx.fillStyle = alpha(COLORS.cream, 0.85);
    ctx.fillText(`• ${r}`, rx, ry);
    ry += 27;
  }
  ry += 14;
  ctx.font = `800 15px ${fonts}`;
  ctx.fillStyle = '#ffd166';
  ctx.fillText('DANGER', rx, ry);
  ry += 30;
  ctx.font = `600 14px ${fonts}`;
  for (const r of ['Barrels and crates: jump.', 'Hanging knife: slide.', 'The oven: jump wide or change lane.']) {
    ctx.fillStyle = alpha(COLORS.cream, 0.85);
    ctx.fillText(`• ${r}`, rx, ry);
    ry += 27;
  }

  drawMenu(ctx, ui, fonts, t);
  void t;
}

/** The settings panel: two real sliders, a mute toggle, and Back. */
export function drawSettings(ctx, t, ui, fonts) {
  ctx.fillStyle = 'rgba(20,10,4,0.75)';
  ctx.fillRect(0, 0, W, H);
  const pw = 640;
  const ph = 420;
  const px = W / 2 - pw / 2;
  const py = H / 2 - ph / 2;
  roundRect(ctx, px, py, pw, ph, 22);
  const g = ctx.createLinearGradient(px, py, px, py + ph);
  g.addColorStop(0, '#3d2617');
  g.addColorStop(1, '#2b1a10');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = alpha('#f9b53a', 0.75);
  ctx.lineWidth = 3;
  ctx.stroke();
  plateText(ctx, 'SETTINGS', W / 2, py + 50, 38, '800', COLORS.cream, 'rgba(0,0,0,0.4)');

  for (let i = 0; i < ui.sliders.length; i += 1) {
    const s = ui.sliders[i];
    const sy = py + 130 + i * 84;
    const sx = px + 60;
    const sw = pw - 120;
    ctx.font = `800 15px ${fonts}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = alpha(COLORS.creamDim, 0.9);
    ctx.fillText(s.label, sx, sy - 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(`${Math.round(s.value * 100)}%`, sx + sw, sy - 14);
    // Track.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    roundRect(ctx, sx, sy, sw, 14, 7);
    ctx.fill();
    const kg = ctx.createLinearGradient(sx, 0, sx + sw, 0);
    kg.addColorStop(0, '#f9b53a');
    kg.addColorStop(1, '#ef7c22');
    ctx.fillStyle = kg;
    roundRect(ctx, sx, sy, Math.max(8, sw * s.value), 14, 7);
    ctx.fill();
    // Knob.
    const kx = sx + sw * s.value;
    ctx.fillStyle = COLORS.cream;
    ctx.beginPath();
    ctx.arc(kx, sy + 7, 12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = alpha('#2b1a10', 0.6);
    ctx.lineWidth = 2;
    ctx.stroke();
    // The slider's clickable box, recorded for hit-testing.
    s.box = { x: sx, y: sy - 6, w: sw, h: 26 };
  }

  ctx.textAlign = 'center';
  ctx.font = `700 14px ${fonts}`;
  ctx.fillStyle = alpha(COLORS.creamDim, 0.8);
  ctx.fillText(`Sound is entirely synthesized — no audio files, nothing downloaded.`, W / 2, py + ph - 118);
  ctx.fillText(ui.muted ? 'SOUND IS MUTED (M)' : 'Press M to mute everything', W / 2, py + ph - 94);

// The Back button goes at the bottom of the PANEL, not at the global menu position: the global column put it at y=288, which is exactly on top of the second slider, so clicking the slider pressed Back.
  const backY = py + ph - 52;
  ui.menuLayout = { cx: W / 2, top: backY, w: 300, h: 44, gap: 62 };
  drawMenu(ctx, ui, fonts, t);
}

/** The pause panel. */
export function drawPause(ctx, t, ui, fonts, state) {
  ctx.fillStyle = 'rgba(20,10,4,0.66)';
  ctx.fillRect(0, 0, W, H);
  plateText(ctx, 'PAUSED', W / 2, H * 0.26, 64, '800', COLORS.cream, 'rgba(0,0,0,0.6)');
  ctx.font = `700 17px ${fonts}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = alpha(COLORS.creamDim, 0.9);
  ctx.fillText(`${Math.round(state.score).toLocaleString('en-US')} points · ${Math.floor(state.distance)} m · ${state.corn} corn`, W / 2, H * 0.26 + 44);
  drawMenu(ctx, ui, fonts, t);
}

/**
 * The escaped-run rank. Thresholds are a MODEL of the scoring formula, not
 * human statistics: computed with finalScore() over escaped runs spanning
 * corn 20-80, best combo 10-50 and 1-3 lives, which yields ~1095 to ~2765 with
 * a median near 1955. Tiers are spread across that range so a typical win lands
 * mid-table and the top title requires a strong run.
 */
export function gobbleRank(score) {
  if (score >= 2600) return { title: 'LEGENDARY ESCAPE', tint: '#fff3c4' };
  if (score >= 2200) return { title: 'GOLDEN GOBBLER', tint: '#ffd166' };
  if (score >= 1750) return { title: 'COMBO KING', tint: '#ffb057' };
  if (score >= 1350) return { title: 'CORN COLLECTOR', tint: '#e8a35c' };
  return { title: 'SURVIVOR', tint: '#c98d5a' };
}

/**
 * The end screen: escaped or caught, each with its own staged reaction.
 *
 * Layout is a strict three-band grid so nothing can ever overlap:
 *   band 1 (top)    the verdict wordmark and its one-line story
 *   band 2 (middle) the turkey as the visual hero on the left, results card right
 *   band 3 (bottom) the two buttons, in their own row, clear of both
 *
 * The gameplay HUD is NOT drawn on this screen (see app.js); only the dimmed
 * world is painted behind the modal, so no meters or counters show through.
 */
export function drawEnd(ctx, t, ui, fonts, state, elapsed) {
  const escaped = state.escaped;
  const k = clamp(elapsed / 1.1, 0, 1);
  const ease = easeOutCubic(k);
  const gold = escaped ? '#ffd166' : '#ff8a72';
  const deep = escaped ? 'rgba(28,16,6,0.90)' : 'rgba(34,10,8,0.92)';

  // --- The backdrop ---------------------------------------------------------
  // Nothing is painted behind this screen (app.js skips the world), so the end
  // screen owns its own backdrop: a warm autumn vignette that reads as the same
  // world the run took place in, without a ghost of the gameplay frame showing
  // through. Two soft pools of light, then one even wash for contrast.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, escaped ? '#3a2412' : '#2e1512');
  bg.addColorStop(0.55, escaped ? '#241407' : '#1d0f0a');
  bg.addColorStop(1, escaped ? '#160d05' : '#120806');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // A single soft light pool behind the hero, warm for escape, ember for caught.
  const cg = ctx.createRadialGradient(W * 0.30, H * 0.52, 40, W * 0.30, H * 0.52, 430);
  cg.addColorStop(0, escaped ? alpha('#ffe6a8', 0.26) : alpha('#ff8a7a', 0.16));
  cg.addColorStop(1, alpha('#000000', 0));
  ctx.fillStyle = cg;
  ctx.fillRect(0, 0, W, H);

  // Faint drifting motes pick up the title screen's leaf drift, so the end
  // screen still feels like part of the same game.
  for (let i = 0; i < 18; i += 1) {
    const ph = (t * 0.10 + i * 0.055) % 1;
    const mx = (i * 137.5) % W;
    const my = H * (0.15 + ((i * 0.37 + ph) % 0.8));
    ctx.fillStyle = alpha(escaped ? '#ffd166' : '#ff9a86', 0.10 * (1 - Math.abs(ph - 0.5) * 2) + 0.04);
    ctx.beginPath();
    ctx.arc(mx + Math.sin(t * 0.6 + i) * 14, my, 1.8 + (i % 3) * 0.9, 0, TAU);
    ctx.fill();
  }

  // --- Band 1: the verdict ---------------------------------------------------
  const titleY = H * 0.135;
  const pop = easeOutBack(clamp(k * 1.25, 0, 1), 2.2);
  ctx.save();
  ctx.translate(W / 2, titleY);
  ctx.scale(pop, pop);
  plateText(ctx, escaped ? 'ESCAPED!' : 'CAUGHT!', 0, 0, 104, '800', gold, 'rgba(28,10,4,0.88)');
  ctx.restore();

  const subIn = easeOutCubic(clamp((k - 0.18) / 0.5, 0, 1));
  ctx.save();
  ctx.globalAlpha = subIn;
  ctx.font = `700 19px ${fonts}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = alpha(COLORS.creamDim, 0.95);
  ctx.fillText(
    escaped
      ? 'You reached the sunrise. Dinner is served — and it is not you.'
      : 'Farmer Barnaby has you. The oven is already hot.',
    W / 2,
    titleY + 62,
  );
  ctx.restore();

  // --- Band 1b: the rank, on an escaped run only ---------------------------
  // Thresholds are a MODEL, not human statistics: no human runs have been
  // recorded. They come from computing finalScore() on escaped runs across the
  // plausible corn (20-80), best-combo (10-50) and lives (1-3) ranges the real
  // scoring formula allows, which spans ~1095 to ~2765 with a median near 1955.
  // The tiers are placed on that spread, so most wins land mid-table and the
  // top title needs a genuinely strong run.
  //
  // Centred over the HERO at x = W*0.285, not over the frame. Centred on W/2 it
  // ran to x=766 and the results card begins at x=794 — only 28 px of margin —
  // and at titleY+130 it also crossed the card's top edge at y=216. Over the
  // hero it is clear of the card on both axes.
  if (escaped) {
    const rankIn = easeOutCubic(clamp((k - 0.24) / 0.5, 0, 1));
    const score = finalScore(state);
    const { title, tint } = gobbleRank(score);
    const rankX = W * 0.285;
    ctx.save();
    ctx.globalAlpha = rankIn;
    ctx.font = `800 14px ${fonts}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = alpha(COLORS.creamDim, 0.55);
    ctx.fillText('RANK', rankX, titleY + 104);
    plateText(ctx, title, rankX, titleY + 132, 26, '800', tint, 'rgba(28,10,4,0.9)');
    ctx.restore();
  }

  // --- Band 2, left: the turkey as the hero ---------------------------------
  // Sits in the left third, inside a clear oval of light, well away from the
  // card on the right and the buttons below.
  const heroX = W * 0.285;
  const heroY = H * 0.70;
// A soft ground shadow under the hero group, sized to what is actually standing on it.
  ctx.fillStyle = alpha('#000000', 0.30);
  ctx.beginPath();
  if (escaped) {
    // Turkey alone: a compact oval centred under the bird's own feet.
    ctx.ellipse(heroX - 6, heroY + 10, 96, 20, 0, 0, TAU);
  } else {
    // Turkey plus the farmer beside it: one oval that covers both.
    ctx.ellipse(heroX + 84, heroY + 14, 190, 26, 0, 0, TAU);
  }
  ctx.fill();
  if (escaped) {
    // Triumphant: a real hop, wings out, head up, tail fully fanned.
    const hop = Math.abs(Math.sin(t * 3.0)) * 30;
    ctx.save();
    ctx.translate(heroX, heroY - hop);
    drawTurkey(ctx, 0, 0, {
      t,
      scale: 1.85,
      squash: 1 + Math.sin(t * 3.0) * 0.055,
      stretch: 1 - Math.sin(t * 3.0) * 0.045,
      tailOpen: 1,
      wingAngle: -0.62 - Math.cos(t * 3.0) * 0.34,
      wingFlap: 0.42,
      lookX: 0.15,
      lookY: -0.55,
      brow: 0.55,
      beakOpen: 0.9,
      legSwing: [Math.sin(t * 6) * 0.45, -Math.sin(t * 6) * 0.45],
      legLift: [0.55, 0.55],
    });
    ctx.restore();
    // A few gold sparks rising off the victory hop.
    for (let i = 0; i < 10; i += 1) {
      const ph = (t * 0.55 + i * 0.1) % 1;
      const a = (1 - ph) * 0.6;
      const sx = heroX + Math.sin(i * 2.1 + t) * 90;
      const sy = heroY + 20 - ph * 190;
      ctx.fillStyle = alpha('#ffd166', a);
      ctx.beginPath();
      ctx.arc(sx, sy, 2.6 * (1 - ph) + 0.8, 0, TAU);
      ctx.fill();
    }
  } else {
    // Caught: a comedic slump, eyes shut, tail collapsed — but drawn cleanly.
    const slump = 0.14 + Math.sin(t * 1.3) * 0.025;
    ctx.save();
    ctx.translate(heroX, heroY);
    drawTurkey(ctx, 0, 0, {
      t,
// Scale note: measured against the real render, the turkey's silhouette (feet to the top of the fan tail) spans ~267 px at 1.55 and the farmer ~271 px at 1.75 — a 1.02 ratio, i.e.
      scale: 1.42,
      rot: slump,
      squash: 1.12,
      stretch: 0.88,
      tailOpen: 0.08,
      wingAngle: 0.95,
      lookX: 0.35,
      lookY: 0.6,
      brow: -0.85,
      browDip: 1,
      blink: 0.9,
      beakOpen: 0.18,
      legSwing: [0.12, -0.12],
    });
    ctx.restore();
// The farmer's gloating silhouette, kept BEHIND and clear of the card.
    const fp = farmerPose(t, 0.12, 0.45);
// Shadow first, in screen space, just below where his boots land.
    ctx.fillStyle = alpha('#000000', 0.32);
    ctx.beginPath();
    ctx.ellipse(heroX + 215, heroY + 26 + 14, 64, 15, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(heroX + 215, heroY + 26);
// lunge 0.18, not 0.7: at 0.7 he is crouched forward, which costs him ~20% of his standing height and is precisely why he kept reading as stumpy no matter how far the numeric scale was raised.
    drawFarmer(ctx, 0, 0, { ...fp, scale: 1.75, lunge: 0.18, anger: 1, shout: 0.85 });
    ctx.restore();
    // A small, tasteful "steam" of three puffs over the bird, not a particle storm.
    for (let i = 0; i < 3; i += 1) {
      const ph = (t * 0.4 + i * 0.33) % 1;
      ctx.fillStyle = alpha('#fff0e0', (1 - ph) * 0.16);
      ctx.beginPath();
      ctx.arc(heroX - 20 + i * 26 + Math.sin(ph * 6 + i) * 8, heroY - 130 - ph * 70, 9 + ph * 12, 0, TAU);
      ctx.fill();
    }
  }

  // --- Band 2, right: the results card --------------------------------------
  const cardW = 390;
  const cardH = 268;
  const cardX = W - cardW - 96;
  const cardY = H * 0.30;
  const inK = easeOutCubic(clamp((k - 0.30) / 0.6, 0, 1));
  ctx.save();
  ctx.globalAlpha = inK;
  ctx.translate((1 - inK) * 46, 0);
  // A cream-on-dark panel: dark translucent body, warm cream rule.
  roundRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fillStyle = deep;
  ctx.fill();
  ctx.strokeStyle = alpha(gold, 0.65);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // A thin cream inner rule gives the panel a printed-card feel.
  roundRect(ctx, cardX + 10, cardY + 10, cardW - 20, cardH - 20, 14);
  ctx.strokeStyle = 'rgba(253,242,220,0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Heading.
  ctx.font = `800 13px ${fonts}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = alpha(COLORS.creamDim, 0.72);
  ctx.fillText('THIS RUN', cardX + 30, cardY + 42);

  const rows = [
    ['SCORE', finalScore(state).toLocaleString('en-US')],
    ['DISTANCE', `${Math.floor(state.distance)} m`],
    ['CORN', String(state.corn)],
    ['BEST COMBO', String(state.bestCombo)],
    ['STAGE REACHED', `${state.stageIndex + 1} / 4`],
  ];
  let ry = cardY + 82;
  for (const [label, value] of rows) {
    ctx.font = `700 14px ${fonts}`;
    ctx.textAlign = 'left';
    ctx.fillStyle = alpha(COLORS.creamDim, 0.78);
    ctx.fillText(label, cardX + 30, ry);
    ctx.font = `800 23px ${fonts}`;
    ctx.textAlign = 'right';
    ctx.fillStyle = COLORS.cream;
    ctx.fillText(value, cardX + cardW - 30, ry + 1);
    ry += 39;
  }
  const isBest = ui.best > 0 && finalScore(state) >= ui.best && escaped;
  if (isBest) {
    ctx.font = `800 14px ${fonts}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = gold;
    ctx.fillText('★ NEW PERSONAL BEST ★', cardX + cardW / 2, cardY + cardH - 20);
  }
  ctx.restore();

  // --- Band 3: the buttons, in their own row --------------------------------
  // Only interactive once the card has landed, so a click cannot race the animation.
  if (inK > 0.85) drawEndMenu(ctx, ui, fonts, t);
}

/**
 * The end screen's own button row: two wide buttons side by side, centred under
 * the results, drawn from the same END_MENU geometry app.js hit-tests.
 */
function drawEndMenu(ctx, ui, fonts, t) {
  const btns = ui.buttons;
  const geo = ui.endMenuLayout || { w: 240, h: 52, gap: 28, cy: H - 86 };
  const totalW = btns.length * geo.w + (btns.length - 1) * geo.gap;
  const left = W / 2 - totalW / 2;
  for (let i = 0; i < btns.length; i += 1) {
    const bx = left + i * (geo.w + geo.gap) + geo.w / 2;
    const hot = ui.hover === i || ui.focus === i;
    const pulse = hot ? 1 + Math.sin(t * 5) * 0.014 : 1;
    ctx.save();
    ctx.translate(bx, geo.cy);
    ctx.scale(pulse, pulse);
    roundRect(ctx, -geo.w / 2, -geo.h / 2, geo.w, geo.h, geo.h / 2);
    if (hot) {
      const g = ctx.createLinearGradient(-geo.w / 2, 0, geo.w / 2, 0);
      g.addColorStop(0, '#f9b53a');
      g.addColorStop(1, '#ef7c22');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = alpha('#fff3cc', 0.95);
    } else {
      // The primary action (index 0) is a filled warm button, the secondary a
      // quiet outline: a clear hierarchy without two competing calls to action.
      if (i === 0) {
        ctx.fillStyle = 'rgba(249,181,58,0.20)';
        ctx.fill();
        ctx.strokeStyle = alpha('#f9b53a', 0.85);
      } else {
        ctx.fillStyle = 'rgba(43,26,16,0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(253,242,220,0.34)';
      }
    }
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = `800 20px ${fonts}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = hot ? '#2b1a10' : COLORS.cream;
    ctx.fillText(btns[i].label.toUpperCase(), 0, 1);
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }
}

/** The little "loading" frame, drawn only if a module ever stalls. */
export function drawBoot(ctx, t) {
  ctx.fillStyle = '#2b1a10';
  ctx.fillRect(0, 0, W, H);
  const a = 0.4 + Math.sin(t * 3) * 0.3;
  ctx.fillStyle = alpha('#f9b53a', a);
  ctx.font = '800 28px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOBBLE & GO!', W / 2, H / 2);
}

export { drawFlash, drawParticles };
