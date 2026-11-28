// Props: the hazards and pickups, each drawn from paths. Every prop keeps its
// own palette and silhouette so a player learns them in one glance — the oven
// is a squat dark block with a glowing mouth, the knife is a bright vertical
// wedge, the barrel is banded wood.
import { TAU, alpha, mix } from './util.js';

const P = {
  wood: '#9a6334',
  woodDark: '#6b4120',
  woodLight: '#c08a4e',
  band: '#5d5236',
  bandLight: '#8b7f5a',
  steel: '#cfd7de',
  steelMid: '#98a4ae',
  steelDark: '#5f6a74',
  brick: '#8e4a35',
  brickDark: '#5e2d20',
  brickLight: '#b97052',
  corn: '#f7c948',
  cornDark: '#c99a22',
  husk: '#8aa84c',
  huskDark: '#5d7a2e',
  pumpkin: '#ef7c22',
  pumpkinDark: '#b9531a',
  pie: '#e8b05a',
  crust: '#c98a45',
  magnet: '#d9453a',
  potion: '#7fd6c4',
  bone: '#f4ead6',
};

/** A wooden barrel, banded, with two hoops. */
export function drawBarrel(ctx, x, y, w, h, t, spin) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(spin);
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, P.woodDark);
  g.addColorStop(0.35, P.woodLight);
  g.addColorStop(0.62, P.wood);
  g.addColorStop(1, P.woodDark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 4, -h / 2);
  ctx.quadraticCurveTo(-w / 2 - 3, 0, -w / 2 + 4, h / 2);
  ctx.lineTo(w / 2 - 4, h / 2);
  ctx.quadraticCurveTo(w / 2 + 3, 0, w / 2 - 4, -h / 2);
  ctx.closePath();
  ctx.fill();
  // Stave lines.
  ctx.strokeStyle = alpha(P.woodDark, 0.55);
  ctx.lineWidth = 1.3;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * w * 0.22, -h / 2 + 4);
    ctx.quadraticCurveTo(i * w * 0.26, 0, i * w * 0.22, h / 2 - 4);
    ctx.stroke();
  }
  // Hoops.
  for (const dy of [-h * 0.3, h * 0.3]) {
    ctx.fillStyle = P.band;
    ctx.fillRect(-w / 2, dy - 3, w, 6);
    ctx.fillStyle = alpha(P.bandLight, 0.7);
    ctx.fillRect(-w / 2, dy - 3, w, 2);
  }
  // Lid.
  ctx.fillStyle = alpha(P.woodLight, 0.9);
  ctx.beginPath();
  ctx.ellipse(0, -h / 2 + 2, w / 2 - 3, 5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
  void t;
}

/** A pitchfork stuck in the ground, tines up — the farmer's spare. */
export function drawPitchfork(ctx, x, y, w, h, t) {
  const sway = Math.sin(t * 2.4 + x * 0.01) * 0.03;
  ctx.save();
  ctx.translate(x + w / 2, y + h);
  ctx.rotate(sway);
  ctx.strokeStyle = P.woodDark;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -h + 22);
  ctx.stroke();
  ctx.strokeStyle = P.wood;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.lineTo(0, -h + 22);
  ctx.stroke();
  ctx.strokeStyle = P.steelMid;
  ctx.lineWidth = 4;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 8, -h + 24);
    ctx.lineTo(i * 13, -h + 2);
    ctx.stroke();
  }
  ctx.strokeStyle = P.steelDark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-13, -h + 24);
  ctx.lineTo(13, -h + 24);
  ctx.stroke();
  ctx.restore();
}

/** A crate of produce: planks, an X brace and stencil marks. */
export function drawCrate(ctx, x, y, w, h, t) {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, P.woodLight);
  g.addColorStop(1, P.woodDark);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = alpha(P.woodDark, 0.8);
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.strokeStyle = alpha(P.woodDark, 0.5);
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 2);
  ctx.lineTo(x + w - 2, y + h - 2);
  ctx.moveTo(x + w - 2, y + 2);
  ctx.lineTo(x + 2, y + h - 2);
  ctx.stroke();
  ctx.fillStyle = alpha(P.woodDark, 0.45);
  ctx.fillRect(x, y + h * 0.5 - 2, w, 4);
  ctx.fillStyle = alpha('#f4ead6', 0.25);
  ctx.fillRect(x + 6, y + 6, w * 0.34, 3);
  void t;
}

/** The oven: a squat brick range with a glowing mouth and licking flames. */
export function drawOven(ctx, x, y, w, h, t, heat) {
  const flick = 0.7 + Math.sin(t * 9.2) * 0.14 + Math.sin(t * 4.7 + 1) * 0.1;
  const glow = ctx.createRadialGradient(x + w / 2, y + h * 0.62, 6, x + w / 2, y + h * 0.62, w * 1.5);
  glow.addColorStop(0, alpha('#ffb347', 0.42 * flick));
  glow.addColorStop(1, alpha('#ff7a2c', 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h * 0.62, w * 1.5, 0, TAU);
  ctx.fill();

  const body = ctx.createLinearGradient(x, y, x, y + h);
  body.addColorStop(0, P.brickLight);
  body.addColorStop(0.55, P.brick);
  body.addColorStop(1, P.brickDark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + 18);
  ctx.quadraticCurveTo(x + w / 2, y - 16, x + w, y + 18);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  // Brick courses.
  ctx.strokeStyle = alpha(P.brickDark, 0.65);
  ctx.lineWidth = 1.6;
  for (let r = 0; r < 4; r += 1) {
    const yy = y + 24 + r * (h - 30) / 4;
    ctx.beginPath();
    ctx.moveTo(x + 2, yy);
    ctx.lineTo(x + w - 2, yy);
    ctx.stroke();
    const off = r % 2 ? w / 4 : w / 8;
    for (let c = 0; c < 3; c += 1) {
      ctx.beginPath();
      ctx.moveTo(x + off + c * (w / 2.4), yy);
      ctx.lineTo(x + off + c * (w / 2.4), yy + (h - 30) / 4);
      ctx.stroke();
    }
  }
  // Chimney cap.
  ctx.fillStyle = P.brickDark;
  ctx.fillRect(x + w * 0.3, y - 18, w * 0.4, 20);
  ctx.fillStyle = alpha(P.brickLight, 0.9);
  ctx.fillRect(x + w * 0.28, y - 22, w * 0.44, 7);

  // The mouth: a hot arch, with three flame tongues.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + w * 0.2, y + h);
  ctx.lineTo(x + w * 0.2, y + h * 0.56);
  ctx.quadraticCurveTo(x + w / 2, y + h * 0.3, x + w * 0.8, y + h * 0.56);
  ctx.lineTo(x + w * 0.8, y + h);
  ctx.closePath();
  ctx.fillStyle = '#2a1410';
  ctx.fill();
  ctx.clip();
  const mouth = ctx.createLinearGradient(0, y + h * 0.45, 0, y + h);
  mouth.addColorStop(0, alpha('#ffd06a', 0.95 * flick));
  mouth.addColorStop(0.6, alpha('#ff7a2c', 0.85 * flick));
  mouth.addColorStop(1, alpha('#a8281a', 0.9));
  ctx.fillStyle = mouth;
  ctx.fillRect(x, y + h * 0.4, w, h);
  for (let i = 0; i < 4; i += 1) {
    const fx = x + w * (0.26 + i * 0.16);
    const fh = (h * 0.34) * (0.6 + Math.sin(t * 11 + i * 2.1) * 0.25 + heat * 0.3);
    ctx.fillStyle = alpha('#ffdf8a', 0.85);
    ctx.beginPath();
    ctx.moveTo(fx - 9, y + h);
    ctx.quadraticCurveTo(fx - 4, y + h - fh * 0.7, fx, y + h - fh);
    ctx.quadraticCurveTo(fx + 5, y + h - fh * 0.6, fx + 9, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // Grate bars over the mouth.
  ctx.strokeStyle = alpha('#3a2018', 0.9);
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(x + w * (0.3 + i * 0.2), y + h * 0.52);
    ctx.lineTo(x + w * (0.3 + i * 0.2), y + h);
    ctx.stroke();
  }
}

/** The carving knife: a huge bright blade on a dark handle, rocking as it comes. */
export function drawKnife(ctx, x, y, w, h, t, tilt) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(tilt);
  // Handle.
  ctx.fillStyle = '#4a2a18';
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(-w * 0.09, -h * 0.5, w * 0.18, h * 0.34, 4) : ctx.rect(-w * 0.09, -h * 0.5, w * 0.18, h * 0.34);
  ctx.fill();
  ctx.fillStyle = alpha('#8a5a33', 0.8);
  ctx.fillRect(-w * 0.07, -h * 0.46, w * 0.05, h * 0.26);
  // Bolster.
  ctx.fillStyle = P.steelDark;
  ctx.fillRect(-w * 0.11, -h * 0.18, w * 0.22, 6);
  // Blade: a wide wedge with a bright edge and a bevel highlight.
  const bg = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  bg.addColorStop(0, P.steelDark);
  bg.addColorStop(0.3, P.steel);
  bg.addColorStop(0.55, '#ffffff');
  bg.addColorStop(0.75, P.steelMid);
  bg.addColorStop(1, P.steelDark);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.12);
  ctx.lineTo(w * 0.34, -h * 0.12);
  ctx.quadraticCurveTo(w * 0.46, h * 0.1, w * 0.3, h * 0.42);
  ctx.lineTo(-w * 0.3, h * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = alpha('#ffffff', 0.85);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.3, -h * 0.06);
  ctx.quadraticCurveTo(w * 0.38, h * 0.1, w * 0.24, h * 0.34);
  ctx.stroke();
  // A glint that slides along the blade.
  const gx = ((Math.sin(t * 2.2) * 0.5 + 0.5) * w * 0.6) - w * 0.3;
  ctx.fillStyle = alpha('#ffffff', 0.7);
  ctx.beginPath();
  ctx.moveTo(gx, -h * 0.1);
  ctx.lineTo(gx + 6, -h * 0.1);
  ctx.lineTo(gx - 8, h * 0.4);
  ctx.lineTo(gx - 14, h * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** A simmering pot with steam: kitchen hazard. */
export function drawPot(ctx, x, y, w, h, t) {
  const body = ctx.createLinearGradient(x, y, x + w, y + h);
  body.addColorStop(0, '#4a4f57');
  body.addColorStop(0.4, '#7e8790');
  body.addColorStop(1, '#2e333a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x + 6, y + 12);
  ctx.lineTo(x + w - 6, y + 12);
  ctx.lineTo(x + w - 14, y + h);
  ctx.lineTo(x + 14, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = P.steelDark;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 12, w / 2 - 4, 8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = alpha('#c8b48c', 0.9);
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 11, w / 2 - 12, 6, 0, 0, TAU);
  ctx.fill();
  // Handles.
  ctx.strokeStyle = '#2e333a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 26);
  ctx.lineTo(x - 10, y + 30);
  ctx.moveTo(x + w - 2, y + 26);
  ctx.lineTo(x + w + 10, y + 30);
  ctx.stroke();
  // Steam.
  for (let i = 0; i < 3; i += 1) {
    const sy = y - ((t * 34 + i * 26) % 78);
    const sx = x + w / 2 + Math.sin(t * 2 + i * 2) * 10;
    ctx.fillStyle = alpha('#ffffff', 0.18 * (1 - (y - sy) / 90));
    ctx.beginPath();
    ctx.arc(sx, sy, 8 + i * 3, 0, TAU);
    ctx.fill();
  }
}

/** A spinning saw blade mounted on a stand. */
export function drawSawblade(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  // Stand.
  ctx.fillStyle = '#3a2f2a';
  ctx.fillRect(-6, h * 0.18, 12, h * 0.34);
  ctx.fillRect(-w * 0.3, h * 0.5, w * 0.6, 7);
  ctx.rotate(t * 7.5);
  const r = w * 0.46;
  const teeth = 14;
  ctx.fillStyle = P.steelMid;
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i += 1) {
    const a = (i / (teeth * 2)) * TAU;
    const rr = i % 2 === 0 ? r : r * 0.78;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = P.steelDark;
  ctx.lineWidth = 2;
  ctx.stroke();
  const cg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
  cg.addColorStop(0, alpha('#ffffff', 0.5));
  cg.addColorStop(1, alpha('#ffffff', 0));
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#2a2024';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.22, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** An ear of corn: the collectible, with husk leaves and kernel rows. */
export function drawCorn(ctx, x, y, r, t, spin) {
  ctx.save();
  ctx.translate(x, y);
  const wob = Math.sin(t * 3 + x * 0.02) * 0.12;
  ctx.rotate(wob + spin);
  // Husk.
  ctx.fillStyle = P.huskDark;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.2);
    ctx.quadraticCurveTo(r * 0.9, -r * 0.1, r * 1.1, r * 0.9);
    ctx.quadraticCurveTo(r * 0.5, r * 0.6, 0, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Cob.
  const g = ctx.createLinearGradient(-r * 0.5, -r, r * 0.5, r);
  g.addColorStop(0, '#ffe38a');
  g.addColorStop(0.5, P.corn);
  g.addColorStop(1, P.cornDark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.52, r, 0, 0, TAU);
  ctx.fill();
  // Kernels.
  ctx.fillStyle = alpha('#fff3b8', 0.55);
  for (let row = -2; row <= 2; row += 1) {
    for (let col = -1; col <= 1; col += 1) {
      ctx.beginPath();
      ctx.arc(col * r * 0.3, row * r * 0.34, r * 0.1, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  void spin;
}

/** A golden acorn: the rare pickup, worth a fistful of points. */
export function drawGoldenAcorn(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 2) * 0.1);
  const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.6);
  glow.addColorStop(0, alpha('#ffd166', 0.45));
  glow.addColorStop(1, alpha('#ffd166', 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.6, 0, TAU);
  ctx.fill();
  const g = ctx.createLinearGradient(-r * 0.7, -r, r * 0.7, r);
  g.addColorStop(0, '#fff0b8');
  g.addColorStop(0.45, '#ffcf5c');
  g.addColorStop(1, '#c98a1e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, -r * 0.1);
  ctx.quadraticCurveTo(-r * 0.9, r * 0.95, 0, r * 1.05);
  ctx.quadraticCurveTo(r * 0.9, r * 0.95, r * 0.85, -r * 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9701c';
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.22, r * 0.88, r * 0.42, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = alpha('#6d440f', 0.8);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.6);
  ctx.lineTo(0, -r * 1.05);
  ctx.stroke();
  ctx.fillStyle = alpha('#ffffff', 0.6);
  ctx.beginPath();
  ctx.ellipse(-r * 0.28, r * 0.25, r * 0.16, r * 0.3, -0.3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** A slice of pumpkin pie: the shield pickup. */
export function drawPie(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 1.6) * 0.16);
  const glow = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.4);
  glow.addColorStop(0, alpha('#ffd9a0', 0.4));
  glow.addColorStop(1, alpha('#ffd9a0', 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.4, 0, TAU);
  ctx.fill();
  // Slice.
  ctx.fillStyle = P.crust;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.95, r * 0.7);
  ctx.quadraticCurveTo(0, r * 1.05, -r * 0.95, r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = P.pie;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.72);
  ctx.lineTo(r * 0.7, r * 0.55);
  ctx.quadraticCurveTo(0, r * 0.82, -r * 0.7, r * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = alpha('#fff0c8', 0.85);
  ctx.beginPath();
  ctx.arc(0, -r * 0.28, r * 0.16, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** The corn magnet: a horseshoe magnet, for the attract pickup. */
export function drawMagnet(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 2.4) * 0.12);
  ctx.strokeStyle = P.magnet;
  ctx.lineWidth = r * 0.42;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.arc(0, -r * 0.1, r * 0.52, Math.PI, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#b8302a';
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, -r * 0.1);
  ctx.lineTo(-r * 0.52, r * 0.6);
  ctx.moveTo(r * 0.52, -r * 0.1);
  ctx.lineTo(r * 0.52, r * 0.6);
  ctx.stroke();
  // The two poles, pale steel.
  ctx.fillStyle = '#dfe6ec';
  ctx.fillRect(-r * 0.74, r * 0.45, r * 0.44, r * 0.3);
  ctx.fillRect(r * 0.3, r * 0.45, r * 0.44, r * 0.3);
  ctx.fillStyle = alpha('#ffffff', 0.5);
  ctx.fillRect(-r * 0.74, r * 0.45, r * 0.44, r * 0.08);
  ctx.fillRect(r * 0.3, r * 0.45, r * 0.44, r * 0.08);
  ctx.restore();
}

/** The speed potion: a flask of glowing cider. */
export function drawPotion(ctx, x, y, r, t) {
  ctx.save();
  ctx.translate(x, y);
  const bob = Math.sin(t * 2.8) * 0.1;
  ctx.rotate(bob);
  const glow = ctx.createRadialGradient(0, r * 0.2, r * 0.3, 0, r * 0.2, r * 2.2);
  glow.addColorStop(0, alpha(P.potion, 0.45));
  glow.addColorStop(1, alpha(P.potion, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = alpha('#e6fbf6', 0.35);
  ctx.beginPath();
  ctx.moveTo(-r * 0.28, -r);
  ctx.lineTo(r * 0.28, -r);
  ctx.lineTo(r * 0.28, -r * 0.3);
  ctx.quadraticCurveTo(r * 1.05, r * 0.35, r * 0.72, r * 0.86);
  ctx.quadraticCurveTo(0, r * 1.14, -r * 0.72, r * 0.86);
  ctx.quadraticCurveTo(-r * 1.05, r * 0.35, -r * 0.28, -r * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = alpha(P.potion, 0.9);
  ctx.beginPath();
  ctx.moveTo(-r * 0.66, r * 0.2);
  ctx.quadraticCurveTo(0, r * 0.0, r * 0.66, r * 0.2);
  ctx.quadraticCurveTo(r * 0.86, r * 0.86, 0, r * 0.98);
  ctx.quadraticCurveTo(-r * 0.86, r * 0.86, -r * 0.66, r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-r * 0.3, -r * 1.16, r * 0.6, r * 0.28);
  ctx.fillStyle = alpha('#ffffff', 0.7);
  ctx.beginPath();
  ctx.ellipse(-r * 0.34, r * 0.42, r * 0.12, r * 0.24, -0.4, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Feather, a single drifting plume, used by the particle field. */
export function drawFeather(ctx, x, y, size, rot, colour, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = alpha(colour, a);
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.quadraticCurveTo(size * 0.8, -size * 0.6, 0, size * 0.35);
  ctx.quadraticCurveTo(-size * 0.8, -size * 0.6, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = alpha('#ffffff', a * 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.8);
  ctx.lineTo(0, size * 0.3);
  ctx.stroke();
  ctx.restore();
}

export { P as PROP_COLORS, mix };
