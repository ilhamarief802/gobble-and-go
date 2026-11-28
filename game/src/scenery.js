// Scenery: four parallax worlds drawn from paths. Each world supplies a sky, a
// sun or moon, three depth layers of landscape, a ground band and drifting
// weather. Layers scroll at different rates and are scattered from a hash of the
// tile index, so a layer repeats exactly and never shimmers.
import { TAU, alpha, clamp, mix, hash2, smoothstep } from './util.js';
import { VIEW, STAGE } from './config.js';

const W = VIEW.width;

/** Draw a repeated scatter of props along one parallax layer. */
function scatter(ctx, offset, period, from, to, draw) {
  const first = Math.floor(offset / period) - 1;
  const last = Math.ceil((offset + W) / period) + 1;
  for (let i = first; i <= last; i += 1) {
    const x = i * period - offset;
    draw(x, i, hash2(i, Math.round(period)));
  }
  return { first, last };
}

/** A rolling hill band filled to the ground line. */
function hillBand(ctx, offset, period, amplitude, baseY, colour, seed, rough) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-40, VIEW.height + 40);
  for (let x = -40; x <= W + 40; x += 16) {
    const wx = (x + offset) / period;
    const h =
      Math.sin(wx * 1.7 + seed) * amplitude +
      Math.sin(wx * 3.3 + seed * 2.1) * amplitude * rough +
      Math.sin(wx * 0.7 + seed * 0.4) * amplitude * 1.4;
    ctx.lineTo(x, baseY + h);
  }
  ctx.lineTo(W + 40, VIEW.height + 40);
  ctx.closePath();
  ctx.fill();
}

/** The sun or moon, with a soft glow ring. */
function celestial(ctx, x, y, r, core, glow, moon) {
  const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 4.2);
  g.addColorStop(0, alpha(glow, 0.55));
  g.addColorStop(0.45, alpha(glow, 0.16));
  g.addColorStop(1, alpha(glow, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 4.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  if (moon) {
    ctx.fillStyle = alpha(glow, 0.35);
    for (const [dx, dy, rr] of [
      [-0.3, -0.2, 0.22],
      [0.25, 0.15, 0.16],
      [0.05, -0.4, 0.12],
    ]) {
      ctx.beginPath();
      ctx.arc(x + dx * r, y + dy * r, r * rr, 0, TAU);
      ctx.fill();
    }
  }
}

/** Distant clouds, as stacked rounded puffs. */
function clouds(ctx, offset, y, amount, colour, seed) {
  scatter(ctx, offset * amount, 420, 0, 0, (x, i, h) => {
    if (h > 0.62) return;
    const s = 0.6 + h * 0.9;
    const yy = y + Math.sin(i * 1.7) * 26;
    ctx.fillStyle = alpha(colour, 0.42 + h * 0.3);
    for (let k = 0; k < 4; k += 1) {
      const px = x + k * 34 * s - 50 * s;
      const py = yy - Math.sin(k * 1.2 + i) * 12 * s;
      ctx.beginPath();
      ctx.ellipse(px, py, (46 - Math.abs(k - 1.5) * 9) * s, (26 - Math.abs(k - 1.5) * 5) * s, 0, 0, TAU);
      ctx.fill();
    }
  });
}

/** Pines on a ridge, silhouetted. */
function pineRidge(ctx, offset, period, baseY, height, colour, seed) {
  ctx.fillStyle = colour;
  scatter(ctx, offset, period, 0, 0, (x, i, h) => {
    const hh = height * (0.65 + h * 0.7);
    const xx = x + (h - 0.5) * period * 0.6;
    ctx.beginPath();
    ctx.moveTo(xx, baseY);
    for (let k = 0; k < 3; k += 1) {
      const w = (26 - k * 6) * (0.7 + h * 0.5);
      const yy = baseY - hh * (0.35 + k * 0.28);
      ctx.lineTo(xx - w, yy);
      ctx.lineTo(xx - w * 0.25, yy - hh * 0.16);
      ctx.lineTo(xx + w * 0.25, yy - hh * 0.16);
      ctx.lineTo(xx + w, yy);
    }
    ctx.lineTo(xx, baseY - hh);
    ctx.lineTo(xx, baseY);
    ctx.closePath();
    ctx.fill();
  });
  void seed;
}

/** PUMPKIN PANIC: a farm at golden hour, fence posts, hay and pumpkins. */
function drawFarm(ctx, layer, offset, t, stage) {
  if (layer === 'far') {
    celestial(ctx, W * 0.78, 128, 46, '#fff3c9', '#ffd477', false);
    // Clouds sit at y=34, not 130 and not 72. Measured against the real render:
    // at y=72 the cloud band still occupied y=62-129, and the title wordmark's
    // cap area starts at y=93 — so a 36 px overlap remained and a pale cluster
    // showed through "BBLE &". At y=34 the band tops out around y=10-80, clear
    // of the wordmark's 93, while still filling the sky behind it.
    // A ?noclouds=1 flag exists only so a test can diff the sky with and
    // without them; the game itself never sets it.
    if (typeof window === 'undefined' || !window.__NOCLOUDS) {
      clouds(ctx, offset, 34, 0.22, '#fff0c8', 3);
    }
    hillBand(ctx, offset * 0.25, 320, 26, 372, alpha(stage.far, 0.95), 1.2, 0.5);
    hillBand(ctx, offset * 0.4, 240, 34, 430, mix(stage.far, stage.mid, 0.5), 3.4, 0.6);
    // A far barn and silo on the ridge, the one landmark that fixes the place.
    const bx = 900 - (offset * 0.4) % 1600;
    ctx.fillStyle = alpha(mix(stage.mid, stage.near, 0.3), 0.95);
    for (const dx of [0, 1600]) {
      ctx.beginPath();
      ctx.moveTo(bx + dx, 430);
      ctx.lineTo(bx + dx, 372);
      ctx.lineTo(bx + dx + 54, 344);
      ctx.lineTo(bx + dx + 108, 372);
      ctx.lineTo(bx + dx + 108, 430);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = alpha(mix(stage.mid, stage.near, 0.55), 0.9);
      ctx.fillRect(bx + dx + 120, 330, 26, 100);
      ctx.beginPath();
      ctx.ellipse(bx + dx + 133, 330, 14, 9, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = alpha(mix(stage.mid, stage.near, 0.3), 0.95);
    }
    pineRidge(ctx, offset * 0.5, 150, 470, 60, alpha(stage.mid, 0.85), 2);
  }
  if (layer === 'mid') {
    hillBand(ctx, offset * 0.62, 260, 18, 500, alpha(stage.mid, 0.98), 2.2, 0.4);
    scatter(ctx, offset * 0.62, 300, 0, 0, (x, i, h) => {
      if (h < 0.42) return;
      const s = 0.8 + h * 0.6;
      // Hay bale.
      ctx.fillStyle = alpha(mix(stage.mid, stage.near, 0.35), 0.98);
      ctx.beginPath();
      ctx.ellipse(x, 520 - 20 * s, 30 * s, 20 * s, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = alpha(stage.groundDark, 0.35);
      ctx.lineWidth = 2;
      for (let k = -1; k <= 1; k += 1) {
        ctx.beginPath();
        ctx.ellipse(x, 520 - 20 * s, 8 * s + Math.abs(k) * 7 * s, 20 * s, 0, 0, TAU);
        ctx.stroke();
      }
    });
    // A long fence: posts and two rails, the farm's clearest signature.
    const railY = 508;
    ctx.strokeStyle = alpha(mix(stage.near, '#000000', 0.15), 0.9);
    ctx.lineWidth = 3.5;
    for (const dy of [0, 15]) {
      ctx.beginPath();
      ctx.moveTo(-20, railY + dy + Math.sin((offset * 0.62) / 90) * 2);
      ctx.lineTo(W + 20, railY + dy - Math.sin((offset * 0.62) / 90) * 2);
      ctx.stroke();
    }
    scatter(ctx, offset * 0.62, 90, 0, 0, (x) => {
      ctx.fillStyle = alpha(mix(stage.near, '#000000', 0.1), 0.95);
      ctx.fillRect(x - 3.5, railY - 22, 7, 48);
      ctx.beginPath();
      ctx.moveTo(x - 3.5, railY - 22);
      ctx.lineTo(x, railY - 28);
      ctx.lineTo(x + 3.5, railY - 22);
      ctx.closePath();
      ctx.fill();
    });
  }
  if (layer === 'near') {
    // Foreground: pumpkins and tall grass along the bottom of the frame.
    scatter(ctx, offset * 1.32, 268, 0, 0, (x, i, h) => {
      if (h > 0.72) return;
      const r = 20 + h * 16;
      const y = STAGE.ground + 54;
      ctx.fillStyle = alpha(mix(stage.accent, '#8d3708', 0.35), 0.95);
      for (let k = -2; k <= 2; k += 1) {
        ctx.beginPath();
        ctx.ellipse(x + k * r * 0.34, y, r * 0.44, r * (0.86 - Math.abs(k) * 0.11), 0, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = alpha('#4a6b26', 0.9);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 0.8);
      ctx.quadraticCurveTo(x + 8, y - r * 1.2, x + 14, y - r * 1.05);
      ctx.stroke();
      void i;
    });
    grassTufts(ctx, offset * 1.32, STAGE.ground + 40, alpha(stage.groundDark, 0.9), 240, 46);
  }
}

/** BARN BREAKOUT: interior timbers, lanterns, stalls and dust. */
function drawBarn(ctx, layer, offset, t, stage) {
  if (layer === 'far') {
    // Back wall boards, vertical, in warm shadow.
    const boardW = 74;
    scatter(ctx, offset * 0.18, boardW, 0, 0, (x, i, h) => {
      const shade = 0.1 + h * 0.2;
      ctx.fillStyle = mix(stage.far, '#000000', shade);
      ctx.fillRect(x, 0, boardW - 2, STAGE.ground + 20);
      ctx.fillStyle = alpha('#000000', 0.12);
      ctx.fillRect(x + boardW - 4, 0, 3, STAGE.ground);
      void i;
    });
    // A high window throwing a shaft of light.
    const glowX = 260 - ((offset * 0.18) % 900);
    for (const gx of [glowX, glowX + 900]) {
      ctx.fillStyle = alpha(stage.haze, 0.16);
      ctx.beginPath();
      ctx.moveTo(gx, 120);
      ctx.lineTo(gx + 120, 120);
      ctx.lineTo(gx + 300, STAGE.ground + 10);
      ctx.lineTo(gx + 96, STAGE.ground + 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = alpha('#fff0c8', 0.22);
      ctx.fillRect(gx, 110, 120, 96);
      ctx.strokeStyle = alpha('#2a1e16', 0.55);
      ctx.lineWidth = 5;
      ctx.strokeRect(gx, 110, 120, 96);
      ctx.beginPath();
      ctx.moveTo(gx + 60, 110);
      ctx.lineTo(gx + 60, 206);
      ctx.moveTo(gx, 158);
      ctx.lineTo(gx + 120, 158);
      ctx.stroke();
    }
    // Heavy beam across the top.
    ctx.fillStyle = alpha(stage.near, 0.95);
    ctx.fillRect(0, 44, W, 34);
    ctx.fillStyle = alpha('#000000', 0.25);
    ctx.fillRect(0, 70, W, 8);
  }
  if (layer === 'mid') {
    // Stalls: plank partitions with gaps, and hanging lanterns.
    scatter(ctx, offset * 0.55, 340, 0, 0, (x, i, h) => {
      ctx.fillStyle = alpha(stage.mid, 0.98);
      ctx.fillRect(x, 300, 190, STAGE.ground - 300);
      ctx.fillStyle = alpha('#000000', 0.22);
      for (let k = 0; k < 6; k += 1) ctx.fillRect(x, 320 + k * 42, 190, 4);
      ctx.strokeStyle = alpha(stage.near, 0.9);
      ctx.lineWidth = 8;
      ctx.strokeRect(x, 300, 190, STAGE.ground - 300);
      if (h > 0.5) {
        // Lantern on a hook.
        const ly = 372 + h * 30 + Math.sin(t * 1.4 + i) * 3;
        ctx.strokeStyle = alpha('#2a1e16', 0.8);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 120, 300);
        ctx.lineTo(x + 120, ly - 16);
        ctx.stroke();
        const lg = ctx.createRadialGradient(x + 120, ly, 2, x + 120, ly, 54);
        lg.addColorStop(0, alpha('#ffcf7a', 0.5));
        lg.addColorStop(1, alpha('#ffcf7a', 0));
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(x + 120, ly, 54, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x + 111, ly - 14, 18, 26, 5) : ctx.rect(x + 111, ly - 14, 18, 26);
        ctx.fill();
      }
      void i;
    });
    // Hay stacks low on the wall.
    scatter(ctx, offset * 0.55, 470, 0, 0, (x) => {
      ctx.fillStyle = alpha(mix(stage.crop, '#000000', 0.35), 0.95);
      ctx.beginPath();
      ctx.moveTo(x, STAGE.ground);
      ctx.lineTo(x + 20, STAGE.ground - 54);
      ctx.lineTo(x + 96, STAGE.ground - 54);
      ctx.lineTo(x + 116, STAGE.ground);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = alpha('#000000', 0.18);
      ctx.lineWidth = 2;
      for (let k = 1; k < 4; k += 1) {
        ctx.beginPath();
        ctx.moveTo(x + 8 + k * 3, STAGE.ground - k * 13);
        ctx.lineTo(x + 108 - k * 3, STAGE.ground - k * 13);
        ctx.stroke();
      }
    });
  }
  if (layer === 'near') {
    grassTufts(ctx, offset * 1.3, STAGE.ground + 30, alpha(stage.groundDark, 0.95), 200, 34);
    // Spilled straw in the foreground band.
    scatter(ctx, offset * 1.3, 120, 0, 0, (x, i, h) => {
      if (h > 0.55) return;
      ctx.strokeStyle = alpha(mix(stage.crop, '#ffffff', h * 0.3), 0.6);
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k += 1) {
        ctx.beginPath();
        ctx.moveTo(x + k * 6, STAGE.ground + 30 + k * 5);
        ctx.lineTo(x + 18 + k * 6, STAGE.ground + 26 + k * 7);
        ctx.stroke();
      }
      void i;
    });
  }
}

/** KITCHEN NIGHTMARE: tiles, an oven glowing, hanging pans, warm darkness. */
function drawKitchen(ctx, layer, offset, t, stage) {
  if (layer === 'far') {
    // Tile wall.
    const tw = 96;
    const th = 74;
    for (let row = 0; row < 8; row += 1) {
      const yy = row * th;
      const shift = (row % 2) * (tw / 2) - (offset * 0.16) % tw;
      for (let x = shift - tw; x < W + tw; x += tw) {
        const h = hash2(Math.round(x / tw), row);
        ctx.fillStyle = mix(stage.far, '#000000', 0.06 + h * 0.16);
        ctx.fillRect(x + 2, yy + 2, tw - 4, th - 4);
        ctx.fillStyle = alpha('#ffffff', 0.04);
        ctx.fillRect(x + 2, yy + 2, tw - 4, 6);
      }
    }
    // Range hood, a big dark trapezoid at the top.
    ctx.fillStyle = alpha(stage.mid, 0.9);
    ctx.beginPath();
    ctx.moveTo(W * 0.18, 0);
    ctx.lineTo(W * 0.82, 0);
    ctx.lineTo(W * 0.7, 150);
    ctx.lineTo(W * 0.3, 150);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = alpha('#000000', 0.3);
    ctx.fillRect(W * 0.3, 144, W * 0.4, 10);
  }
  if (layer === 'mid') {
    // Hanging pans and a rack of knives on the wall.
    scatter(ctx, offset * 0.5, 250, 0, 0, (x, i, h) => {
      const py = 190 + h * 44;
      ctx.strokeStyle = alpha('#1d1418', 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 150);
      ctx.lineTo(x, py);
      ctx.stroke();
      ctx.fillStyle = alpha(h > 0.5 ? '#4a4048' : '#5a2e28', 0.95);
      ctx.beginPath();
      ctx.arc(x, py + 26, 26, 0, TAU);
      ctx.fill();
      ctx.fillStyle = alpha('#000000', 0.35);
      ctx.beginPath();
      ctx.arc(x, py + 26, 26, 0.2, Math.PI - 0.2);
      ctx.fill();
      ctx.strokeStyle = alpha('#8e8a92', 0.5);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, py + 26, 20, 0, TAU);
      ctx.stroke();
      void i;
    });
    // A counter run with a dark top edge.
    ctx.fillStyle = alpha(stage.mid, 0.98);
    ctx.fillRect(0, 430, W, STAGE.ground - 430);
    ctx.fillStyle = alpha(mix(stage.far, '#ffffff', 0.08), 0.9);
    ctx.fillRect(0, 430, W, 12);
    // Cabinet doors.
    scatter(ctx, offset * 0.5, 190, 0, 0, (x, i, h) => {
      ctx.fillStyle = mix(stage.mid, '#000000', 0.12 + h * 0.1);
      ctx.fillRect(x + 6, 456, 170, 100);
      ctx.strokeStyle = alpha('#000000', 0.3);
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 6, 456, 170, 100);
      ctx.fillStyle = alpha('#c9a05a', 0.7);
      ctx.beginPath();
      ctx.arc(x + 164, 506, 5, 0, TAU);
      ctx.fill();
      void i;
    });
  }
  if (layer === 'near') {
    // Foreground: a big open oven with a glowing mouth, and a counter edge.
    let ovenX = 120 - ((offset * 1.25) % 760);
    for (const ox of [ovenX, ovenX + 760]) {
      const oy = STAGE.ground - 6;
      ctx.fillStyle = alpha('#2a2228', 0.98);
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox, oy - 110);
      ctx.quadraticCurveTo(ox + 80, oy - 148, ox + 160, oy - 110);
      ctx.lineTo(ox + 160, oy);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = alpha('#1a1418', 0.95);
      ctx.beginPath();
      ctx.moveTo(ox + 26, oy - 12);
      ctx.lineTo(ox + 26, oy - 74);
      ctx.quadraticCurveTo(ox + 80, oy - 96, ox + 134, oy - 74);
      ctx.lineTo(ox + 134, oy - 12);
      ctx.closePath();
      ctx.fill();
      const flicker = 0.72 + Math.sin(t * 7.3) * 0.12 + Math.sin(t * 3.1) * 0.08;
      const fg = ctx.createRadialGradient(ox + 80, oy - 34, 4, ox + 80, oy - 34, 120);
      fg.addColorStop(0, alpha('#ffd06a', 0.95 * flicker));
      fg.addColorStop(0.4, alpha('#ff8a2c', 0.55 * flicker));
      fg.addColorStop(1, alpha('#c1361c', 0));
      ctx.fillStyle = fg;
      ctx.fillRect(ox + 20, oy - 108, 120, 108);
      ctx.fillStyle = alpha('#ffcf7a', 0.9 * flicker);
      ctx.fillRect(ox + 40, oy - 44, 80, 22);
    }
    grassTufts(ctx, offset * 1.25, STAGE.ground + 30, alpha('#1a1216', 0.9), 180, 26);
  }
}

/** FREEDOM RUN: sunrise over an open field, hills, birds, tall grass. */
function drawFreedom(ctx, layer, offset, t, stage) {
  if (layer === 'far') {
    celestial(ctx, W * 0.66, 210, 62, '#fff6d6', '#ffbb63', false);
    // Sun rays.
    ctx.save();
    ctx.translate(W * 0.66, 210);
    ctx.rotate(t * 0.04);
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * TAU;
      ctx.fillStyle = alpha('#fff2c4', 0.06);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.06) * 520, Math.sin(a - 0.06) * 520);
      ctx.lineTo(Math.cos(a + 0.06) * 520, Math.sin(a + 0.06) * 520);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    clouds(ctx, offset, 170, 0.2, '#ffe6bd', 5);
    hillBand(ctx, offset * 0.2, 380, 30, 402, alpha(stage.far, 0.95), 0.7, 0.45);
    hillBand(ctx, offset * 0.34, 290, 26, 452, mix(stage.far, stage.mid, 0.55), 2.9, 0.5);
    // Flock of birds, the freedom motif.
    for (let i = 0; i < 7; i += 1) {
      const bx = ((i * 137 + 220 - offset * 0.3) % (W + 220)) - 40;
      const by = 120 + Math.sin(i * 2.1) * 46 + Math.sin(t * 0.9 + i) * 5;
      const flap = Math.sin(t * 7 + i * 1.4) * 6;
      ctx.strokeStyle = alpha('#4a3220', 0.55);
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bx - 9, by + flap * 0.5);
      ctx.quadraticCurveTo(bx - 4, by - 4, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 4, bx + 9, by + flap * 0.5);
      ctx.stroke();
    }
    pineRidge(ctx, offset * 0.44, 190, 490, 56, alpha(stage.mid, 0.85), 1);
  }
  if (layer === 'mid') {
    hillBand(ctx, offset * 0.6, 300, 16, 516, alpha(stage.mid, 0.98), 4.1, 0.4);
    // An open gate the bird is running for, far off on the field.
    const gx = 780 - ((offset * 0.6) % 1200);
    for (const xx of [gx, gx + 1200]) {
      ctx.strokeStyle = alpha(mix(stage.near, '#000000', 0.25), 0.9);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(xx, 528);
      ctx.lineTo(xx, 434);
      ctx.moveTo(xx + 100, 528);
      ctx.lineTo(xx + 100, 434);
      ctx.moveTo(xx, 448);
      ctx.lineTo(xx + 100, 470);
      ctx.moveTo(xx, 490);
      ctx.lineTo(xx + 100, 500);
      ctx.stroke();
    }
    scatter(ctx, offset * 0.6, 210, 0, 0, (x, i, h) => {
      if (h > 0.5) return;
      // Silhouetted tree.
      ctx.fillStyle = alpha(mix(stage.near, '#000000', 0.2), 0.85);
      ctx.fillRect(x - 4, 470, 8, 56);
      ctx.beginPath();
      ctx.ellipse(x, 458, 34, 26, 0, 0, TAU);
      ctx.fill();
      void i;
    });
  }
  if (layer === 'near') {
    grassTufts(ctx, offset * 1.28, STAGE.ground + 34, alpha(stage.groundDark, 0.95), 190, 62);
    scatter(ctx, offset * 1.28, 330, 0, 0, (x, i, h) => {
      if (h > 0.6) return;
      // A lone pumpkin and a bundle of wheat in the foreground.
      ctx.fillStyle = alpha(mix(stage.accent, '#8d3708', 0.3), 0.95);
      for (let k = -2; k <= 2; k += 1) {
        ctx.beginPath();
        ctx.ellipse(x + k * 8, STAGE.ground + 62, 11, 22 - Math.abs(k) * 3, 0, 0, TAU);
        ctx.fill();
      }
      void i;
    });
  }
}

/** Grass tufts along a band, leaning with a light wind. */
function grassTufts(ctx, offset, y, colour, period, height) {
  ctx.strokeStyle = colour;
  ctx.lineCap = 'round';
  scatter(ctx, offset, period, 0, 0, (x, i, h) => {
    const n = 3 + Math.floor(h * 3);
    ctx.lineWidth = 2 + h * 1.6;
    for (let k = 0; k < n; k += 1) {
      const bx = x + k * (period / (n * 2.4)) - period * 0.1;
      const hh = height * (0.5 + hash2(i, k) * 0.7);
      const lean = (hash2(i + 3, k) - 0.4) * 0.5;
      ctx.beginPath();
      ctx.moveTo(bx, y);
      ctx.quadraticCurveTo(bx + lean * hh * 0.4, y - hh * 0.6, bx + lean * hh, y - hh);
      ctx.stroke();
    }
  });
}

const WORLDS = { farm: drawFarm, barn: drawBarn, kitchen: drawKitchen, freedom: drawFreedom };

/**
 * Draw one parallax layer of a stage. `offset` is the world's scroll in pixels at
 * this layer's rate (the caller already applied the rate per layer where it
 * matters), and `layer` is 'far', 'mid' or 'near'.
 */
export function drawScenery(ctx, stageId, layer, offset, t, stage) {
  const fn = WORLDS[stageId] ?? drawFarm;
  fn(ctx, layer, offset, t, stage);
}

/** The sky gradient and the atmosphere of a stage. */
export function drawSky(ctx, stage, t, heat) {
  const [top, mid, low] = stage.sky;
  const g = ctx.createLinearGradient(0, 0, 0, STAGE.ground + 40);
  g.addColorStop(0, top);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, low);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, STAGE.ground + 60);

  if (stage.light === 'fire') {
    // Heat shimmer over the kitchen, and a slow pulsing red at the floor.
    const pulse = 0.5 + Math.sin(t * 1.6) * 0.2;
    const fg = ctx.createLinearGradient(0, STAGE.ground - 180, 0, STAGE.ground + 40);
    fg.addColorStop(0, alpha('#ff8a2c', 0));
    fg.addColorStop(1, alpha('#ff8a2c', 0.22 + pulse * 0.12));
    ctx.fillStyle = fg;
    ctx.fillRect(0, STAGE.ground - 180, W, 220);
  }
  if (stage.light === 'dawn') {
    const fg = ctx.createLinearGradient(0, 300, 0, STAGE.ground + 40);
    fg.addColorStop(0, alpha('#fff2c4', 0));
    fg.addColorStop(1, alpha('#fff2c4', 0.3));
    ctx.fillStyle = fg;
    ctx.fillRect(0, 300, W, STAGE.ground - 260);
  }
  // Vignette, heavier as the chase heats up: the edges close in.
  const v = ctx.createRadialGradient(W / 2, STAGE.ground * 0.55, 220, W / 2, STAGE.ground * 0.55, 760);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(24,10,4,${0.28 + heat * 0.3})`);
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, VIEW.height);
}

/** The ground band: packed earth with a lighter running surface and a shadow. */
export function drawGround(ctx, stage, offset, t) {
  const g = ctx.createLinearGradient(0, STAGE.ground, 0, VIEW.height);
  g.addColorStop(0, stage.crop);
  g.addColorStop(0.12, stage.ground);
  g.addColorStop(1, stage.groundDark);
  ctx.fillStyle = g;
  ctx.fillRect(0, STAGE.ground, W, VIEW.height - STAGE.ground);

  // The contact line: a bright band the characters stand on, so the silhouette
  // never dissolves into the scenery.
  ctx.fillStyle = alpha(mix(stage.crop, '#ffffff', 0.25), 0.5);
  ctx.fillRect(0, STAGE.ground, W, 4);

  // Stones and cracks scrolling with the world.
  scatter(ctx, offset, 138, 0, 0, (x, i, h) => {
    if (h > 0.5) return;
    ctx.fillStyle = alpha(stage.groundDark, 0.55);
    ctx.beginPath();
    ctx.ellipse(x, STAGE.ground + 26 + h * 90, 6 + h * 12, 3 + h * 5, h * 3, 0, TAU);
    ctx.fill();
    void i;
  });
  scatter(ctx, offset, 96, 0, 0, (x, i, h) => {
    if (h > 0.3) return;
    ctx.strokeStyle = alpha(stage.groundDark, 0.4);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, STAGE.ground + 14);
    ctx.lineTo(x + 10 + h * 30, STAGE.ground + 20 + h * 40);
    ctx.stroke();
    void i;
  });
  // Speed streaks on the running surface when the pace is high.
  void t;
}

/** Drifting weather for a stage: leaves in the farm, dust in the barn, embers. */
export function drawWeather(ctx, stageId, t, intensity) {
  if (intensity <= 0.01) return;
  const n = stageId === 'kitchen' ? 34 : 26;
  for (let i = 0; i < n; i += 1) {
    const seed = hash2(i, 7);
    const seed2 = hash2(i, 13);
    const speed = 40 + seed * 120;
    if (stageId === 'kitchen') {
      const x = (seed2 * VIEW.width + t * speed * 0.35) % (VIEW.width + 80) - 40;
      const y = VIEW.height - ((t * speed * 0.9 + seed * 800) % (VIEW.height + 120));
      const a = 0.25 + seed2 * 0.5;
      const r = 1.2 + seed * 2.2;
      ctx.fillStyle = alpha(seed > 0.5 ? '#ffb85c' : '#ff7a3a', a * intensity);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    } else {
      // Leaves: small rotating quads drifting left and down.
      const x = VIEW.width + 60 - ((t * speed + seed * 1400) % (VIEW.width + 140));
      const y = 60 + seed2 * 460 + Math.sin(t * 1.2 + i) * 26;
      const rot = t * (0.8 + seed) + i;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = alpha(seed > 0.6 ? '#e08a2e' : seed > 0.3 ? '#c4692a' : '#a8492a', 0.45 + seed2 * 0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 7 + seed * 4, 3 + seed2 * 2, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
}

/** A soft light beam or haze band over everything, to unify the palette. */
export function drawHaze(ctx, stage, heat) {
  ctx.fillStyle = alpha(stage.haze, 0.06 + heat * 0.04);
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const g = ctx.createLinearGradient(0, STAGE.ground - 140, 0, STAGE.ground);
  g.addColorStop(0, alpha(stage.haze, 0));
  g.addColorStop(1, alpha(stage.haze, 0.16));
  ctx.fillStyle = g;
  ctx.fillRect(0, STAGE.ground - 140, VIEW.width, 140);
}

/** Clamp helper re-exported for stage code that needs it inline. */
export { clamp, smoothstep };
