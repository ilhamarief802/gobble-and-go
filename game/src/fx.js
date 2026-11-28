// Effects: the particle field, impact rings, screen flashes and the shake
// transform. Kept apart from the world so the rules never depend on pixels.
import { TAU, alpha, clamp, easeOutCubic } from './util.js';
import { STAGE } from './config.js';
import { drawFeather } from './props.js';

/** Apply the shake and return the transform state the caller must restore. */
export function beginShake(ctx, shake, time) {
  ctx.save();
  if (shake > 0.4) {
    const a = shake * 0.6;
    const x = Math.sin(time * 61) * a + Math.sin(time * 37) * a * 0.5;
    const y = Math.cos(time * 47) * a * 0.8 + Math.cos(time * 29) * a * 0.4;
    ctx.translate(x, y);
  }
}

/** Draw every particle in the field. */
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const k = clamp(p.life / (p.maxLife || p.life), 0, 1);
    if (p.kind === 'feather') {
      drawFeather(ctx, p.x, p.y, p.size * 2.2, p.rot, p.tint ?? '#e8b06a', k * 0.85);
    } else if (p.kind === 'spark') {
      ctx.fillStyle = alpha(p.tint ?? '#ffd166', k);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * k, 0, TAU);
      ctx.fill();
    } else if (p.kind === 'ring') {
      const r = (1 - k) * 46 + 6;
      ctx.strokeStyle = alpha(p.tint ?? '#ffd166', k * 0.85);
      ctx.lineWidth = 3 * k + 0.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.stroke();
    } else if (p.kind === 'ember') {
      ctx.fillStyle = alpha(p.tint ?? '#ff9a3c', k * 0.9);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * k * 0.8 + 0.5, 0, TAU);
      ctx.fill();
    } else {
      // Dust: a soft round puff that grows and fades.
      const r = p.size * (1.5 - k * 0.6);
      ctx.fillStyle = alpha(p.tint ?? '#d8c3a0', k * 0.42);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, TAU);
      ctx.fill();
    }
  }
}

/** The expanding shockwave ring drawn over the turkey when the ability fires. */
/**
 * The Gobble Shockwave: the game's signature effect, and the one piece of
 * feedback a player will remember.
 *
 * It is built from layers that peak at different moments, so it reads as one
 * burst of force rather than an expanding circle:
 *   1. an impact flash at the bird's beak            (0 – 0.12 s)
 *   2. three gold rings leaving at staggered speeds  (0 – 0.5 s)
 *   3. a soft warm bloom that outlives the rings     (0 – 0.55 s)
 *   4. a ground shock-line that races along the lane (0 – 0.4 s)
 * Everything is additive-ish alpha over the scene and fades to nothing, so the
 * hazards behind it stay readable throughout — the effect must never cost the
 * player a life.
 */
export function drawShockwave(ctx, state) {
  if (state.shockActive <= 0) return;
  const cy = STAGE.ground - 74 - state.y;
  // The wave leaves the BEAK, not the middle of the screen. The beak sits near
  // the head, ~40 px ahead of and ~30 px above the body's centre, so the origin
  // is offset forward: a "Gobble" blast that appeared to come from the tail
  // read as a shield the bird was hiding inside.
  const px = STAGE.playerX + 34;
  const rings = state.shockRings || [];

  // Everything above the ground line is clipped to it, so the rings crash into
  // the floor instead of slicing through it as clean circles.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 1280, STAGE.ground + 2);
  ctx.clip();

  // --- 1. The impact flash at the beak: brief, tight, bright ---------------
  const flash = Math.max(0, 1 - state.shockActive / 0.14);
  if (flash > 0) {
    const fr = 30 + (1 - flash) * 70;
    const fg = ctx.createRadialGradient(px + 26, cy - 6, 2, px + 26, cy - 6, fr);
    fg.addColorStop(0, alpha('#fffbe8', 0.9 * flash));
    fg.addColorStop(0.4, alpha('#ffd166', 0.5 * flash));
    fg.addColorStop(1, alpha('#ff9a2e', 0));
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.arc(px + 26, cy - 6, fr, 0, TAU);
    ctx.fill();
  }

  // --- 2. The rings -------------------------------------------------------
  for (const ring of rings) {
    const k = (ring.age - ring.delay) / 0.5;
    if (k <= 0 || k >= 1) continue;
    const r = easeOutCubic(k) * 470 * ring.reach;
    const a = (1 - k) * (1 - k) * 0.85;

    // The warm body of the wave, trailing behind the leading edge. Kept
    // deliberately thin so the hazard silhouettes stay readable through it: a
    // filled disc reads as fog over the lane, which costs the player lives.
    const g = ctx.createRadialGradient(px, cy, r * 0.80, px, cy, r);
    g.addColorStop(0, 'rgba(255,240,190,0)');
    g.addColorStop(0.70, alpha('#ffd166', a * 0.42));
    g.addColorStop(0.95, alpha('#fff0c0', a * 0.72));
    g.addColorStop(1, alpha('#ffd166', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, cy, r, 0, TAU);
    ctx.fill();

    // The leading edge itself: a thick, hot rim. This is what sells force —
    // a hairline read as a sonar ping, not a shockwave.
    ctx.strokeStyle = alpha('#fffaf0', a);
    ctx.lineWidth = 2.5 + (1 - k) * 13;
    ctx.beginPath();
    ctx.arc(px, cy, r, 0, TAU);
    ctx.stroke();

    // An inner amber rim so the edge looks like a shell with thickness rather
    // than a drawn circle.
    ctx.strokeStyle = alpha('#ff9a2e', a * 0.75);
    ctx.lineWidth = 1.5 + (1 - k) * 7;
    ctx.beginPath();
    ctx.arc(px, cy, r * 0.94, 0, TAU);
    ctx.stroke();

    // NOTE: no radial tick marks. They were tried and read as a targeting
    // reticle or a loading dial — tech UI, not a bird screaming. Force is
    // carried by the rim thickness and the ground impact instead.
  }

  // --- 3. The bloom that lingers after the rings have gone ----------------
  // Only while a ring is still drawing: two soft fills at once was the single
  // most expensive part of the effect, and the bloom is invisible under a ring
  // anyway.
  const bloom = Math.max(0, state.shockActive / 0.55);
  if (bloom > 0 && state.shockActive < 0.26) {
    const br = 210 + (1 - bloom) * 130;
    const bg = ctx.createRadialGradient(px, cy - 10, 10, px, cy - 10, br);
    bg.addColorStop(0, alpha('#ffe9b0', 0.24 * bloom));
    bg.addColorStop(1, alpha('#ffd166', 0));
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(px, cy - 10, br, 0, TAU);
    ctx.fill();
  }

  // --- 4. The ground shock-line racing out along the lane -----------------
  const ground = Math.max(0, 1 - state.shockActive / 0.4);
  if (ground > 0) {
    const spread = (1 - ground) * 520;
    const ga = ground * 0.7;
    ctx.strokeStyle = alpha('#fff2c4', ga);
    ctx.lineWidth = 3 + ground * 3;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(px + side * 30, STAGE.ground + 1);
      ctx.quadraticCurveTo(px + side * spread * 0.55, STAGE.ground - 10, px + side * spread, STAGE.ground);
      ctx.stroke();
    }
    // Kicked-up dirt where the wave tears along the floor, so the ground takes
    // the hit visibly rather than the ring passing through it.
    const kick = Math.min(1, ground * 1.6);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) {
        const d = spread * (0.35 + i * 0.15);
        const h = (10 + (i % 3) * 9) * kick;
        ctx.fillStyle = alpha('#c9a05a', 0.5 * ga);
        ctx.beginPath();
        ctx.ellipse(px + side * d, STAGE.ground - h * 0.5, 9 * kick, h, 0, 0, TAU);
        ctx.fill();
      }
    }
  }

  ctx.restore();
}

/** Full-frame tint flashes: red for a hit, gold for a power-up. */
export function drawFlash(ctx, flash, width, height, tint = '#d92f2f') {
  if (flash <= 0.01) return;
  ctx.fillStyle = alpha(tint, flash * 0.28);
  ctx.fillRect(0, 0, width, height);
}

/** A speed line pass that intensifies with the pace: motion made legible. */
export function drawSpeedLines(ctx, t, intensity, width) {
  if (intensity <= 0.02) return;
  const n = Math.round(6 + intensity * 12);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i += 1) {
    const seed = (i * 0.618) % 1;
    const y = 140 + seed * 420;
    const speed = 900 + seed * 900;
    const x = width + 40 - ((t * speed + i * 137) % (width + 200));
    const len = 40 + seed * 90;
    ctx.strokeStyle = alpha('#fff6e0', 0.05 + intensity * 0.09);
    ctx.lineWidth = 1.4 + seed * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Floating score text that rises and fades. */
export class Floaters {
  constructor() {
    this.items = [];
  }
  add(x, y, text, tint = '#ffe38a', size = 22) {
    this.items.push({ x, y, text, tint, size, life: 0.9, maxLife: 0.9, vy: -70 });
  }
  step(dt, scrollPx) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const f = this.items[i];
      f.life -= dt;
      f.x -= scrollPx;
      f.y += f.vy * dt;
      f.vy += 90 * dt;
      if (f.life <= 0) this.items.splice(i, 1);
    }
  }
  draw(ctx) {
    for (const f of this.items) {
      const k = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = k;
      ctx.font = `800 ${f.size}px "Trebuchet MS", "DejaVu Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(40,20,8,0.6)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.tint;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }
  clear() {
    this.items.length = 0;
  }
}
