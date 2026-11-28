// The turkey: a layered-feather bird drawn entirely from Canvas 2D paths, with
// squash and stretch, a fan tail that opens on a jump, oversized eyes with
// expression, a red wattle and orange legs. Every pose is a parameter set, so
// one draw call covers running, jumping, sliding, hurt and the menu idle.
import { TAU, clamp, alpha, mix, roundRect } from './util.js';

/**
 * Body palette. Kept as one block so a darker "night" tint can reuse it by
 * mixing toward walnut.
 */
const BODY = {
  featherDark: '#3a2a1f',
  featherMid: '#6b4a2e',
  featherLight: '#a87b46',
  featherCopper: '#c98a45',
  chest: '#8a5a33',
  skin: '#e9c6a3',
  wattle: '#d92f2f',
  wattleDeep: '#9e1b1b',
  beak: '#f2a03a',
  beakDeep: '#c9741f',
  leg: '#f0a13c',
  legDeep: '#b96a1e',
  eyeWhite: '#fffaf0',
  iris: '#5a3a1e',
  pupil: '#1d1108',
  snood: '#c43a2e',
};

/** The fan tail is drawn, then its contact shadow anchors it to the body. */
function tailShadow(ctx, pose, tint) {
  // A soft, low-opacity ellipse where the fan's root meets the rump. It is part
  // of the tail group (drawn right after the feathers, before the body), so the
  // body covers its front half: what survives reads as the tail's own shadow
  // falling on the flank, which is how the fan attaches. Kept to BODY.featherDark
  // at 0.22 so it can never read as a black patch or as an extra feather.
  ctx.save();
  ctx.translate(-14, -58);
  ctx.rotate(pose.tailTilt);
  const g = ctx.createRadialGradient(-6, 4, 2, -6, 4, 26);
  g.addColorStop(0, alpha(tint(BODY.featherDark), 0.24));
  g.addColorStop(0.6, alpha(tint(BODY.featherDark), 0.10));
  g.addColorStop(1, alpha(tint(BODY.featherDark), 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(-6, 4, 26, 20, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * The fan tail: a turkey's single most identifying silhouette. It has to be
 * big and high enough to read as a turkey even at gameplay scale (about 60 px
 * tall on screen), and it sprouts from the rump rather than floating behind it:
 * the feathers are rooted inside the body ellipse at the base.
 */
function tailFan(ctx, pose, t, tint) {
  const open = pose.tailOpen;
  const count = 11;
  const baseX = -14;
  // Rooted at the rump, high on the back so the fan rises above the body and
  // never sweeps below the feet.
  const baseY = -58;
  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.rotate(pose.tailTilt);
  for (let i = 0; i < count; i += 1) {
    const k = i / (count - 1);
    const spread = (k - 0.5) * 2;
    // A wide, upright fan behind the bird.
    const angle = -Math.PI / 2 + spread * (0.34 + open * 0.52);
    // Longer feathers at the edges, which is what makes the fan read as a
    // rounded fan and not a broom.
    const len = 84 + open * 30 - Math.abs(spread) * 10;
    const wobble = Math.sin(t * 6 + i * 0.7) * (2 + open * 3);
    ctx.save();
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(0, 0, 0, -len);
    g.addColorStop(0, tint(BODY.featherDark));
    g.addColorStop(0.55, tint(mix(BODY.featherMid, BODY.featherCopper, 0.35 + k * 0.3)));
    g.addColorStop(1, tint(mix(BODY.featherCopper, '#e8b06a', 0.5)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.quadraticCurveTo(-11 + wobble, -len * 0.6, -3, -len);
    ctx.quadraticCurveTo(0, -len - 5, 3, -len);
    ctx.quadraticCurveTo(11 + wobble, -len * 0.6, 7, 0);
    ctx.closePath();
    ctx.fill();
    // A pale bar near the tip: the banded pattern a turkey's wing shows.
    ctx.strokeStyle = alpha('#f3d7a6', 0.5);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-5, -len * 0.74);
    ctx.quadraticCurveTo(0, -len * 0.68, 5, -len * 0.74);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The wing on the near side, which flaps while airborne. */
function wing(ctx, pose, t, tint) {
  ctx.save();
  // Pivot at the shoulder, high on the body, and start the shape INSIDE the
  // body so the wing has a root instead of floating in front of the chest.
  ctx.translate(2, -30);
  ctx.rotate(pose.wingAngle + Math.sin(t * 9) * pose.wingFlap);
  const g = ctx.createLinearGradient(0, 0, 0, 46);
  g.addColorStop(0, tint(BODY.featherCopper));
  g.addColorStop(1, tint(BODY.featherMid));
  ctx.fillStyle = g;
  ctx.beginPath();
  // The shoulder root is at (-4,-6), well within the torso ellipse, then the
  // wing sweeps down and back over the flank.
  ctx.moveTo(-4, -8);
  ctx.quadraticCurveTo(-24, 4, -22, 26);
  ctx.quadraticCurveTo(-16, 40, 0, 38);
  ctx.quadraticCurveTo(12, 30, 10, 10);
  ctx.quadraticCurveTo(8, -2, -4, -8);
  ctx.closePath();
  ctx.fill();
  // Feather separations, following the wing's own sweep.
  ctx.strokeStyle = alpha(tint(BODY.featherDark), 0.42);
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(-14 + i * 6, 2 + i * 5);
    ctx.quadraticCurveTo(-12 + i * 6, 18 + i * 5, -6 + i * 5, 32 - i * 3);
    ctx.stroke();
  }
  ctx.restore();
}

/** One leg: thigh, shin and a three-toed foot. */
function leg(ctx, x, y, swing, lift, tint) {
  ctx.save();
  ctx.translate(x, y);
  const kneeX = Math.sin(swing) * 12;
  const kneeY = 16 - Math.abs(Math.cos(swing)) * 5 - lift * 10;
  ctx.strokeStyle = tint(BODY.leg);
  ctx.lineCap = 'round';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(kneeX, kneeY);
  ctx.stroke();
  const footX = kneeX + Math.sin(swing + 0.5) * 9;
  const footY = kneeY + 16 - lift * 8;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.stroke();
  // Toes, splayed. No dot at the ankle: a filled circle there read as an
  // exposed hinge, so the joint is simply where the round-capped strokes meet.
  ctx.strokeStyle = tint(BODY.leg);
  ctx.lineWidth = 4.6;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(footX, footY);
    ctx.lineTo(footX + i * 9 + Math.sin(swing) * 2, footY + 7 - Math.abs(i) * 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The head's own coordinate rig. Every facial feature is placed from these
 * numbers, so the eyes, the beak root, the snood and the wattle can never drift
 * apart or overlap: the eyes sit on one baseline, the beak roots at the skull's
 * front edge, and everything red hangs BELOW the eye line and AHEAD of it.
 *
 *   skull crown  (18, -114)   skull back  (-2, -102)
 *   skull front  (44,  -92)   jaw         (34, -78)
 */
const HEAD = {
  crownX: 18,
  crownY: -114,
  backX: -2,
  backY: -102,
  frontX: 44,
  frontY: -92,
  jawX: 34,
  jawY: -78,
  /** Eyes: one baseline, equal radius — a symmetric 3/4 face. The centres are
   *  spaced so the eyeballs never touch: at 14 px apart with radii of 8.4 and
   *  7.4 the two eyes overlapped by ~2 px and merged into a single dark mass,
   *  which read as a heavy sleepy lid no matter how the lid itself was drawn. */
  eyeY: -96,
  eyeR: 8.4,
  eyeFarX: 11,
  eyeNearX: 34,
  farEyeScale: 0.88,
  /** The beak roots just inside the front edge so it reads as attached. */
  beakX: 42,
  beakY: -91,
  /** The wattle hangs from the point where the jaw meets the neck, just under
   *  and behind the beak root, so it visibly connects to the chin. */
  wattleTopX: 30,
  wattleTopY: -80,
};

/**
 * Head and neck as ONE closed path. Drawing the skull as a single silhouette
 * (rather than a circle stacked on a neck) is what removes the hard seam lines:
 * there is no join to see, only one continuous outline with one gradient.
 */
function headSilhouette(ctx, tint) {
  // The gradient is built from the SAME stops the body uses at the same
  // vertical span, so the head and the torso meet in one continuous tone. A
  // different gradient on the head was the "hard seam at the neck".
  const g = ctx.createLinearGradient(-24, -70, 26, -8);
  g.addColorStop(0, tint(mix(BODY.featherLight, BODY.featherCopper, 0.4)));
  g.addColorStop(0.5, tint(BODY.featherMid));
  g.addColorStop(1, tint(BODY.featherDark));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-8, -48); // the neck's base, well inside the body
  ctx.quadraticCurveTo(-10, -76, HEAD.backX, HEAD.backY); // back of the neck, rising
  ctx.quadraticCurveTo(0, -113, HEAD.crownX, HEAD.crownY); // up and over the skull's back
  ctx.quadraticCurveTo(36, -116, HEAD.frontX, HEAD.frontY - 6); // the crown, over the brow
  ctx.quadraticCurveTo(HEAD.frontX + 3, HEAD.frontY, HEAD.beakX, HEAD.beakY + 3); // the front profile, down to the beak root
  ctx.quadraticCurveTo(39, -83, HEAD.jawX, HEAD.jawY); // the cheek, under the jaw
  ctx.quadraticCurveTo(27, -70, 22, -60); // the front of the neck
  ctx.quadraticCurveTo(18, -50, 10, -44); // down into the chest
  ctx.closePath();
  ctx.fill();
}

/**
 * A collar of pointed hackle feathers where the head meets the body. Each
 * feather is a triangle-with-a-curved-side, pointing down and outward, which
 * reads as plumage; a row of ellipses read as a floating brown capsule.
 * Drawn last so it covers the head/body junction and the tone change there.
 */
function neckRuff(ctx, tint, t) {
  const g = ctx.createLinearGradient(0, -62, 0, -38);
  g.addColorStop(0, tint(mix(BODY.featherLight, BODY.chest, 0.6)));
  g.addColorStop(1, tint(mix(BODY.chest, BODY.featherDark, 0.5)));
  ctx.fillStyle = g;
  const count = 7;
  for (let i = 0; i < count; i += 1) {
    const k = i - (count - 1) / 2;
    const baseX = 4 + k * 5.6;
    const baseY = -56 + Math.abs(k) * 0.9;
    const sway = Math.sin(t * 3.4 + i * 0.9) * 0.8;
    const len = 15 - Math.abs(k) * 1.1;
    const halfW = 4.6;
    ctx.beginPath();
    // Left side, up to the point, then the right side back: a feather, not a blob.
    ctx.moveTo(baseX - halfW, baseY);
    ctx.quadraticCurveTo(baseX - halfW * 0.5, baseY + len * 0.6, baseX + k * 1.6 + sway, baseY + len);
    ctx.quadraticCurveTo(baseX + halfW * 0.9, baseY + len * 0.5, baseX + halfW, baseY);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Both eyes on one rig. The mood lives in the upper lid, drawn as a filled cap
 * that hugs the eyeball — an eyelid attached to the eye, never a floating brow
 * stroke above it.
 */
function eyeRig(ctx, pose, tint) {
  const sy = 1 - pose.blink * 0.94;
  const specs = [
    { x: HEAD.eyeFarX, y: HEAD.eyeY, r: HEAD.eyeR * HEAD.farEyeScale },
    { x: HEAD.eyeNearX, y: HEAD.eyeY, r: HEAD.eyeR },
  ];
  for (let i = 0; i < specs.length; i += 1) {
    const { x, y, r } = specs[i];
    // Socket: a warm shadow that sits UNDER the eye like a cheekbone hollow.
    // It used to be drawn centred on the eyeball, which put a dark crescent
    // above the eye that read as a heavy, sleepy lid at every scale.
    ctx.fillStyle = alpha(tint(BODY.featherDark), 0.20);
    ctx.beginPath();
    ctx.ellipse(x, y + 3.4, r + 1.9, r * sy + 1.4, 0, 0, TAU);
    ctx.fill();

    ctx.fillStyle = tint(BODY.eyeWhite);
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * sy, 0, 0, TAU);
    ctx.fill();

    if (sy > 0.4) {
      const px = x + pose.lookX * (r * 0.30);
      const py = y + pose.lookY * (r * 0.30);
      // A SMALLER iris leaves visible white all around it, which is what makes a
      // cartoon eye read as alert and wide. At 0.58/0.62 the iris filled most of
      // the eyeball and the eye read as a closed, sleepy slit even though the lid
      // was open — measured: only 25% of the near eye was white.
      ctx.fillStyle = tint(BODY.iris);
      ctx.beginPath();
      ctx.ellipse(px, py, r * 0.44, r * 0.48 * sy, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = tint(BODY.pupil);
      ctx.beginPath();
      ctx.ellipse(px, py + 0.4, r * 0.26, r * 0.29 * sy, 0, 0, TAU);
      ctx.fill();
      // Catchlight: the one detail that makes a cartoon eye read as alive.
      ctx.fillStyle = alpha('#ffffff', 0.95);
      ctx.beginPath();
      ctx.arc(px - r * 0.20, py - r * 0.22 * sy, r * 0.20, 0, TAU);
      ctx.fill();
      ctx.fillStyle = alpha('#ffffff', 0.45);
      ctx.beginPath();
      ctx.arc(px + r * 0.20, py + r * 0.18 * sy, r * 0.09, 0, TAU);
      ctx.fill();
    }

    // The upper lid: a cap clipped to the eyeball. Two separate problems made
    // this read "sleepy" at gameplay scale (the eye is only ~8 px tall there):
    //   1. the cap was painted in the head's own shadow colour, so it vanished
    //      into the skull and left the eye looking uniformly dark;
    //   2. the resting drop left barely any white showing.
    // The lid is now a thin arc of the SAME fur tone that hugs the top of the
    // eyeball, at a resting drop of 0.02, so the eye is open and alert. A
    // determined bird (positive brow) gets a sharper, narrower slit; a worried
    // one opens wider; a blink closes it.
    const lidDrop = clamp(0.02 - pose.brow * 0.10 + pose.blink * 1.2, 0, 1.35);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, r + 0.4, r * Math.max(sy, 0.4) + 0.4, 0, 0, TAU);
    ctx.clip();
    ctx.fillStyle = tint(BODY.featherMid);
    ctx.beginPath();
    ctx.moveTo(x - r - 2, y - r - 3);
    ctx.lineTo(x + r + 2, y - r - 3);
    ctx.lineTo(x + r + 2, y - r + lidDrop * r * 2.0);
    ctx.quadraticCurveTo(x, y - r + lidDrop * r * 2.0 + 3.4, x - r - 2, y - r + lidDrop * r * 2.0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // NOTE: there is deliberately no separate lid-line stroke here. The stroke
    // bowed down 4.4 px into the eyeball, and at gameplay scale (an ~8 px eye)
    // that overlap covered 50-60% of the white and read as a heavy, sleepy lid.
    // The cap above already draws the lid's own edge, so one shape is enough.
  }
}

/**
 * The snood (the fleshy finger over the beak) and the wattle (the red sac under
 * the chin). Both are anchored to the beak root from HEAD, so neither can ever
 * cross the eye line.
 */
function snoodAndWattle(ctx, pose, t, tint) {
  const sway = Math.sin(t * 4.5) * 1.4;

  // Snood first, so the wattle's top edge overlaps it and the two merge into a
  // single red mass hanging off the beak root. Drawn separately they read as
  // "an ambiguous secondary red shape behind the wattle".
  ctx.fillStyle = tint(BODY.snood);
  ctx.beginPath();
  ctx.moveTo(HEAD.beakX - 2, HEAD.beakY - 4);
  ctx.quadraticCurveTo(HEAD.beakX + 6 + sway, HEAD.beakY - 3, HEAD.beakX + 8 + sway, HEAD.beakY + 3);
  ctx.quadraticCurveTo(HEAD.beakX + 5 + sway, HEAD.beakY + 6, HEAD.beakX, HEAD.beakY + 4);
  ctx.quadraticCurveTo(HEAD.beakX - 2, HEAD.beakY + 1, HEAD.beakX - 2, HEAD.beakY - 4);
  ctx.closePath();
  ctx.fill();

  // Wattle: hangs from the jaw, swings with the stride, never reaches the eyes.
  const wob = Math.sin(t * 7) * 1.8 + pose.wattleSwing * 3.4;
  const wg = ctx.createLinearGradient(HEAD.wattleTopX, HEAD.wattleTopY, 26, -46);
  wg.addColorStop(0, tint(BODY.wattle));
  wg.addColorStop(1, tint(BODY.wattleDeep));
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(HEAD.beakX - 6, HEAD.wattleTopY - 2); // tucked under the beak root
  ctx.quadraticCurveTo(40 + wob * 0.5, -66, 36 + wob, -54); // the front edge, falling
  ctx.quadraticCurveTo(33 + wob * 1.4, -44, 27 + wob * 1.2, -47); // the rounded tip
  ctx.quadraticCurveTo(23, -54, 26, -66); // the back edge, rising to the throat
  ctx.quadraticCurveTo(29, -73, HEAD.wattleTopX - 2, HEAD.wattleTopY); // up into the jaw
  ctx.closePath();
  ctx.fill();
  // One soft highlight, so the sac reads as fleshy rather than flat. No outline:
  // a stroke here was reading as a seam against the head.
  ctx.fillStyle = alpha('#ff8a7a', 0.28);
  ctx.beginPath();
  ctx.ellipse(32 + wob * 0.6, -58, 3.4, 7.2, 0.16, 0, TAU);
  ctx.fill();
}

/** The beak: two mandibles rooted at the skull's front edge, opening on a gobble. */
function beak(ctx, pose, tint) {
  const len = 17 + pose.beakOpen * 5;
  const open = pose.beakOpen;
  ctx.save();
  ctx.translate(HEAD.beakX, HEAD.beakY);
  ctx.rotate(pose.headTilt * 0.35);

  // Upper mandible: a smooth wedge with the slight downward hook a turkey has.
  const g = ctx.createLinearGradient(0, -9, len, 4);
  g.addColorStop(0, tint(BODY.beakDeep));
  g.addColorStop(0.45, tint(BODY.beak));
  g.addColorStop(1, tint(mix(BODY.beak, '#ffd08a', 0.55)));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-3, -7);
  ctx.quadraticCurveTo(len * 0.55, -8.5, len, -1.5);
  ctx.quadraticCurveTo(len * 0.72, 1.6, len * 0.5, 2.4);
  ctx.quadraticCurveTo(len * 0.3, 3, -3, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = alpha(tint(BODY.beakDeep), 0.55);
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Lower mandible, hinged below and swinging down with the gobble.
  if (open > 0.02) {
    ctx.save();
    ctx.rotate(open * 0.34);
    ctx.fillStyle = tint(mix(BODY.beakDeep, BODY.beak, 0.3));
    ctx.beginPath();
    ctx.moveTo(-3, 3);
    ctx.quadraticCurveTo(len * 0.5, 3.4, len * 0.72, 2.6);
    ctx.quadraticCurveTo(len * 0.5, 6.8, -3, 7.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Nostril: one small mark, the detail that says "beak" and not "cone".
  ctx.fillStyle = alpha(tint(BODY.beakDeep), 0.75);
  ctx.beginPath();
  ctx.ellipse(len * 0.18, -2.4, 1.7, 1.1, -0.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * The whole head, in one predictable order so nothing is ever drawn on top of
 * the eyes: silhouette, ruff, pale cheek patch, wattle, beak, eyes, snood.
 */
function head(ctx, pose, t, tint) {
  headSilhouette(ctx, tint);

  // The pale bare skin real turkeys carry around the eyes. Kept entirely inside
  // the skull outline so it never needs a clip and never shows an edge.
  ctx.fillStyle = alpha(tint(BODY.skin), 0.5);
  ctx.beginPath();
  ctx.ellipse(22, HEAD.eyeY, 16, 11, -0.08, 0, TAU);
  ctx.fill();

  snoodAndWattle(ctx, pose, t, tint);
  beak(ctx, pose, tint);
  eyeRig(ctx, pose, tint);
  // The snood is drawn with the wattle, before the beak, so the two read as one
  // connected red mass at the beak root instead of two shapes layered apart.
}

/**
 * Draw the turkey. `pose` carries the animation state; anything omitted falls
 * back to the neutral standing pose. (x, y) is the ground contact point.
 */
export function drawTurkey(ctx, x, y, pose) {
  const p = {
    t: 0,
    squash: 1,
    stretch: 1,
    rot: 0,
    tailOpen: 0.35,
    tailTilt: -0.15,
    wingAngle: 0.25,
    wingFlap: 0.06,
    lookX: 0.3,
    lookY: 0,
    blink: 0,
    brow: 0,
    browDip: 0.2,
    beakOpen: 0,
    headTilt: 0,
    wattleSwing: 0,
    legSwing: [0, 0],
    legLift: [0, 0],
    scarf: false,
    /** Rim-light strength, 0 = none. The title screen turns it up. */
    rim: 0,
    scale: 1,
    dim: 0,
    glow: 0,
    ...pose,
  };
  const tint = (c) => (p.dim > 0 ? mix(c, '#1b120c', p.dim) : c);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(p.scale, p.scale);
  ctx.rotate(p.rot);
  ctx.scale(1 / p.squash, p.squash * p.stretch);

  if (p.glow > 0) {
    const g = ctx.createRadialGradient(0, -46, 6, 0, -46, 90);
    g.addColorStop(0, alpha('#ffd98a', 0.5 * p.glow));
    g.addColorStop(1, alpha('#ffd98a', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -46, 90, 0, TAU);
    ctx.fill();
  }

  tailFan(ctx, p, p.t, tint);
  leg(ctx, -14, -6, p.legSwing[0], p.legLift[0], tint);
  leg(ctx, 14, -6, p.legSwing[1], p.legLift[1], tint);

  // NOTE: there is deliberately no separate neck shape here. The head
  // silhouette already runs from the crown all the way down to (10,-44), inside
  // the torso — so it *is* the neck. An extra neck path drawn beneath it was
  // exactly the straight seam that showed where two brown tones met.

  // Body: an egg with a chest highlight and a feather-break row along the side.
  const bodyG = ctx.createLinearGradient(-24, -70, 26, -8);
  bodyG.addColorStop(0, tint(mix(BODY.featherLight, BODY.featherCopper, 0.4)));
  bodyG.addColorStop(0.5, tint(BODY.featherMid));
  bodyG.addColorStop(1, tint(BODY.featherDark));
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.ellipse(0, -40, 32, 38, -0.08, 0, TAU);
  ctx.fill();

  // Chest feathers, a warm scalloped patch.
  ctx.fillStyle = alpha(tint(BODY.chest), 0.85);
  ctx.beginPath();
  ctx.ellipse(9, -36, 18, 24, -0.15, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = alpha(tint(BODY.featherDark), 0.32);
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 2; col += 1) {
      ctx.beginPath();
      ctx.arc(5 + col * 9, -50 + row * 10, 5.5, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }

  // The tail's contact shadow, drawn AFTER the body so it lands on the flank
  // instead of being buried under it. This is what makes the fan look attached
  // rather than a card slid in behind the bird.
  tailShadow(ctx, p, tint);

  wing(ctx, p, p.t, tint);

  // Draw order, and the reason for it:
  //   ruff    first, so the HEAD covers the ruff's own top edge (a flat top edge
  //           on the feather row was the "hard seam" that showed before)
  //   bandana next, so the jaw seals the top of the kerchief
  //   head    last: one silhouette covering every junction beneath it
  neckRuff(ctx, tint, p.t);
  if (p.scarf) bandana(ctx, p, tint);
  head(ctx, p, p.t, tint);

  // --- Rim light ---------------------------------------------------------
  // A cool highlight along the top-left of the whole silhouette. This is the
  // one change that stops the bird reading as "brown on brown": it gives the
  // character a lit edge against a warm background, the way a painted still
  // would. Drawn by re-stroking the silhouette shapes with a light stroke and
  // clipping to the top-left, so no stray line appears inside the body.
  if (p.rim !== 0) {
    const rimA = p.rim > 0 ? p.rim : 0.5;
    // Stroked just OUTSIDE the body ellipse, not clipped inside it: a stroke
    // that straddles the silhouette edge is what reads as a lit rim. Clipping to
    // the body hid the outer half of the stroke and left an invisible edge.
    ctx.save();
    ctx.strokeStyle = alpha('#ffe4b0', 0.85 * rimA);
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(0, -40, 33.5, 39.5, -0.08, Math.PI * 0.78, Math.PI * 1.86);
    ctx.stroke();
    // A second, cooler pass right on the edge, so the rim reads as light rather
    // than as an outline.
    ctx.strokeStyle = alpha('#fff6e2', 0.5 * rimA);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, -40, 33.5, 39.5, -0.08, Math.PI * 0.82, Math.PI * 1.8);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * The red kerchief, this bird's own signature. A wide band across the base of
 * the neck with a big triangular point hanging down the chest: a triangle of
 * cloth reads instantly as a scarf, where a thin ribbon read as a stray slash.
 * It is drawn after the body and before the head, so the jaw seals its top edge.
 */
function bandana(ctx, p, tint) {
  ctx.save();
  const sway = Math.sin(p.t * 3.2) * 1.6;
  // The cloth: one wide triangle whose top edge sits BELOW the ruff, so the two
  // never fight for the same pixels, with its point hanging down the chest.
  ctx.fillStyle = tint('#c8352c');
  ctx.beginPath();
  ctx.moveTo(-2, -50);
  ctx.quadraticCurveTo(12, -47, 26, -50); // the top edge, under the ruff
  ctx.quadraticCurveTo(19, -34, 13 + sway, -22); // the right side, down to the point
  ctx.quadraticCurveTo(6, -34, -2, -50); // the left side, back up
  ctx.closePath();
  ctx.fill();
  // A single fold line gives the cloth thickness without clutter.
  ctx.strokeStyle = alpha(tint('#8d1f18'), 0.5);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(4, -46);
  ctx.quadraticCurveTo(11, -36, 12 + sway, -28);
  ctx.stroke();
  // The knot: a small rounded lump over the top edge, centred.
  ctx.fillStyle = tint('#a8261e');
  ctx.beginPath();
  ctx.ellipse(12, -49, 4.6, 3.4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** A running pose for a given phase of the stride, plus speed and airborne state. */
export function runPose(t, speedNorm, airborne, sliding) {
  const stride = t * 13 * (0.7 + speedNorm * 0.6);
  if (sliding) {
    return {
      t,
      squash: 1.16,
      stretch: 0.82,
      rot: -0.22,
      tailOpen: 0.2,
      wingAngle: 0.9,
      lookX: 0.5,
      lookY: 0.5,
      brow: -0.4,
      beakOpen: 0.3,
      legSwing: [Math.sin(stride) * 0.5, Math.sin(stride + 2) * 0.3],
      legLift: [0.2, 0.4],
      wattleSwing: 0.6,
    };
  }
  if (airborne) {
    return {
      t,
      squash: 0.94,
      stretch: 1.08,
      rot: -0.1,
      tailOpen: 0.92,
      wingAngle: -0.55,
      wingFlap: 0.34,
      lookX: 0.55,
      lookY: -0.35,
      brow: 0.35,
      beakOpen: 0.55,
      legSwing: [-0.6, 0.5],
      legLift: [0.7, 0.25],
      wattleSwing: -0.5,
    };
  }
  const bob = Math.sin(stride * 2) * 2;
  return {
    t,
    squash: 1 + Math.sin(stride * 2) * 0.035,
    stretch: 1 - Math.sin(stride * 2) * 0.03,
    rot: -0.06 + Math.sin(stride) * 0.02,
    tailOpen: 0.4 + speedNorm * 0.2,
    wingAngle: 0.3 + Math.sin(stride) * 0.18,
    lookX: 0.4,
    lookY: 0.1,
    brow: -0.15,
    beakOpen: 0.1,
    // A full run cycle: a wide fore-aft stride with the knee lifting on the
    // forward half. The old ±0.9 rad swing with a 12 px reach read as standing.
    legSwing: [Math.sin(stride) * 1.35, Math.sin(stride + Math.PI) * 1.35],
    legLift: [Math.max(0, Math.sin(stride)) * 0.85, Math.max(0, Math.sin(stride + Math.PI)) * 0.85],
    wattleSwing: Math.sin(stride) * 0.5,
    bob,
  };
}
