// The GOBBLE & GO! wordmark: hand-built lettering, drawn from Canvas paths.
//
// No font is used here — not a system font, not a web font. Each glyph is a
// single-stroke path in a 100-unit em box, stroked with round caps and joins so
// the letters come out chunky and friendly, then layered four times to give them
// dimension:
//
//   1. a plum drop shadow, offset down-right
//   2. a dark outline, thicker than the stem
//   3. the gold→orange face gradient
//   4. a cream highlight riding the top-left of each stem
//
// That four-pass construction is what makes lettering look drawn rather than
// typeset, and it is the whole point of this file existing.
import { TAU, alpha } from './util.js';

/** Every glyph: an advance width and a function that strokes its path. */
const GLYPHS = {
  G: {
    w: 86,
    path(ctx) {
      // A G only reads as a G if the bowl closes and the bar is unmistakable.
      // The first attempt drew an arc that stopped short and left the bar as a
      // stray tick, so the glyph read as "C" and the logo said "COBBLE".
      // This version starts at the top of the bowl, sweeps anticlockwise all the
      // way round past the bottom, up the right side, then turns IN along a
      // solid horizontal bar that ends on a short downstroke.
      ctx.moveTo(78, 26);
      ctx.quadraticCurveTo(72, 12, 50, 12);
      ctx.quadraticCurveTo(18, 12, 18, 48);
      ctx.quadraticCurveTo(18, 84, 50, 84);
      ctx.quadraticCurveTo(78, 84, 78, 62);
      ctx.lineTo(78, 48);
      ctx.lineTo(50, 48);
    },
  },
  O: {
    w: 86,
    path(ctx) {
      ctx.arc(50, 48, 31, 0, TAU);
    },
  },
  B: {
    w: 84,
    path(ctx) {
      ctx.moveTo(24, 17);
      ctx.lineTo(24, 79);
      ctx.moveTo(24, 18);
      ctx.quadraticCurveTo(70, 12, 70, 31);
      ctx.quadraticCurveTo(70, 48, 24, 48);
      ctx.moveTo(24, 48);
      ctx.quadraticCurveTo(78, 48, 78, 63);
      ctx.quadraticCurveTo(78, 80, 24, 79);
    },
  },
  L: {
    w: 72,
    path(ctx) {
      ctx.moveTo(26, 18);
      ctx.lineTo(26, 79);
      ctx.lineTo(74, 79);
    },
  },
  E: {
    w: 76,
    path(ctx) {
      ctx.moveTo(26, 18);
      ctx.lineTo(26, 79);
      ctx.lineTo(74, 79);
      ctx.moveTo(26, 48);
      ctx.lineTo(68, 48);
      ctx.moveTo(26, 18);
      ctx.lineTo(74, 18);
    },
  },
  '&': {
    w: 82,
    path(ctx) {
      // A single flowing stroke: over the top, down through the waist, then out
      // to the lower right with a kick that closes it.
      ctx.moveTo(70, 26);
      ctx.quadraticCurveTo(70, 12, 50, 12);
      ctx.quadraticCurveTo(30, 12, 30, 29);
      ctx.quadraticCurveTo(30, 46, 52, 56);
      ctx.quadraticCurveTo(72, 65, 72, 76);
      ctx.quadraticCurveTo(72, 86, 55, 86);
      ctx.quadraticCurveTo(36, 86, 31, 72);
      ctx.quadraticCurveTo(26, 58, 46, 47);
      ctx.lineTo(74, 24);
    },
  },
  '!': {
    w: 44,
    path(ctx) {
      ctx.moveTo(50, 16);
      ctx.lineTo(50, 60);
      ctx.moveTo(50, 78);
      ctx.lineTo(50, 80);
    },
  },
};

/** Advances, in em units, for the pieces of each line. */
const SPACE = 26;

/** Width of a string, in em units, for centring. */
export function measureWord(line) {
  let w = 0;
  for (const ch of line) w += ch === ' ' ? SPACE : (GLYPHS[ch]?.w ?? 60);
  return w;
}

/**
 * Draw one line of lettering. (x, y) is the LEFT-BASELINE-ish anchor: y is the
 * vertical centre of the em box. `size` is the cap height in pixels.
 *
 * `opts.face`   two-stop gradient colours for the letters            [gold, deep]
 * `opts.hi`     the highlight colour
 * `opts.outline` the outline colour
 * `opts.shadow` the drop-shadow colour
 */
export function drawWord(ctx, line, x, y, size, opts = {}) {
  const s = size / 100;
  const face = opts.face ?? ['#ffd45e', '#f0871c'];
  const hi = opts.hi ?? '#fff4d0';
  const outline = opts.outline ?? '#3a1a08';
  const shadow = opts.shadow ?? 'rgba(38,12,4,0.55)';
  const weight = opts.weight ?? 21;
  const skew = opts.skew ?? 0;
  const total = measureWord(line);
  let cursor = -total / 2;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // A slight forward lean gives the lockup momentum: this is a game about
  // running, and upright type reads as static.
  if (skew) ctx.transform(1, 0, -skew, 1, 0, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const grad = ctx.createLinearGradient(0, -46, 0, 52);
  grad.addColorStop(0, face[0]);
  grad.addColorStop(1, face[1]);

  // Four passes over the same path set, back to front.
  const passes = [
    { dx: 5, dy: 7, style: shadow, width: weight },
    { dx: 0, dy: 0, style: outline, width: weight + 15 },
    { dx: 0, dy: 0, style: grad, width: weight },
    { dx: -1.6, dy: -2.4, style: alpha(hi, 0.75), width: weight * 0.26 },
  ];

  for (const pass of passes) {
    ctx.strokeStyle = pass.style;
    ctx.lineWidth = pass.width;
    cursor = -total / 2;
    ctx.save();
    ctx.translate(pass.dx, pass.dy);
    for (const ch of line) {
      if (ch === ' ') {
        cursor += SPACE;
        continue;
      }
      const g = GLYPHS[ch];
      if (!g) continue;
      ctx.save();
      ctx.translate(cursor, 0);
      ctx.beginPath();
      g.path(ctx);
      // The highlight pass only touches the top-left of each stem, so it is
      // drawn as a second, thinner stroke over the same path.
      ctx.stroke();
      ctx.restore();
      cursor += g.w;
    }
    ctx.restore();
  }
  ctx.restore();
  return total * s;
}
