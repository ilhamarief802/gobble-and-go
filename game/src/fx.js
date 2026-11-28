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
export function drawShockwave(ctx, state) {
  if (state.shockActive <= 0) return;
  const k = 1 - state.shockActive / 0.42;
  const r = easeOutCubic(k) * 460;
  const a = (1 - k) * 0.75;
  const cy = STAGE.ground - 42 - state.y;
  const g = ctx.createRadialGradient(STAGE.playerX, cy, r * 0.55, STAGE.playerX, cy, r);
  g.addColorStop(0, 'rgba(255,220,140,0)');
  g.addColorStop(0.75, alpha('#ffd166', a * 0.5));
  g.addColorStop(1, alpha('#ffd166', 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(STAGE.playerX, cy, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = alpha('#fff0c0', a);
  ctx.lineWidth = 5 * (1 - k) + 1;
  ctx.beginPath();
  ctx.arc(STAGE.playerX, cy, r, 0, TAU);
  ctx.stroke();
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
