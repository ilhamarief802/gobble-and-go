// The farmer: a broad-shouldered silhouette in denim and a straw hat, running
// with a pitchfork, shouting. He is drawn simply on purpose — his job in the
// frame is threat and motion, and a dark readable mass behind the turkey does
// that better than detail.
import { TAU, alpha, mix } from './util.js';

const F = {
  hat: '#d8b06a',
  hatDark: '#a97f3f',
  skin: '#e2a888',
  skinDark: '#bd7d5f',
  shirt: '#c8442f',
  shirtDark: '#8e2a1c',
  denim: '#3f5a76',
  denimDark: '#2a3d52',
  boot: '#4a3221',
  steel: '#b9c3cc',
  steelDark: '#7d8894',
  wood: '#8a5a33',
  mouth: '#4a1c16',
  brow: '#4b2e1c',
};

/**
 * The pitchfork: wooden shaft and three steel tines, drawn from the hand
 * outward. It is SHORT at the butt and steeply angled so it cannot reach across
 * the gap into the turkey's tail.
 *
 * Draw order note: this is called AFTER the head (see drawFarmer). Drawn before
 * it, the shaft passed behind the farmer's body — which was the intent — but it
 * also buried the three tines behind his own head at the end screen, where he
 * is rendered at 1.75 and the fork is raised near his shoulder. The tines are
 * the only thing that says "pitchfork", so the fork now sits in front.
 */
function drawPitchfork(ctx, handX, handY, p, tint) {
  ctx.save();
  ctx.translate(handX, handY);
  ctx.rotate(-0.30 - p.lunge * 0.24);
  // Shaft: short below the hand, so the butt cannot reach the tail.
  ctx.strokeStyle = tint(F.wood);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 8);
  ctx.lineTo(0, -58);
  ctx.stroke();
  // Tines: three steel points, slightly splayed.
  ctx.strokeStyle = tint(F.steel);
  ctx.lineWidth = 4;
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * 7, -54);
    ctx.lineTo(i * 11, -80);
    ctx.stroke();
  }
  // The crossbar the tines are welded to.
  ctx.strokeStyle = tint(F.steelDark);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-11, -55);
  ctx.lineTo(11, -55);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draw the farmer. (x, y) is his ground contact point; `pose` carries the stride
 * phase, whether he is lunging, and how angry he is (0..1).
 */
export function drawFarmer(ctx, x, y, pose) {
  const p = {
    t: 0,
    stride: 0,
    scale: 1,
    lunge: 0,
    anger: 0.5,
    shout: 0,
    dim: 0,
    /** 0..1: how hard a Gobble Shockwave is still knocking him about. */
    stagger: 0,
    ...pose,
  };
  const tint = (c) => (p.dim > 0 ? mix(c, '#1b120c', p.dim) : c);
  const s = p.stride;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(p.scale, p.scale);
  // The shockwave rocks him: he leans back off his heels. Applied to the whole
  // figure about the feet, so nothing detaches from the ground.
  if (p.stagger > 0) ctx.rotate(-0.30 * p.stagger * Math.sin(p.t * 22) * 0.5 - 0.16 * p.stagger);

  // Legs: a wide running stride with a heavy boot heel-strike.
  for (const side of [-1, 1]) {
    const phase = side < 0 ? s : s + Math.PI;
    const swing = Math.sin(phase) * 0.46;
    const kneeX = side * 9 + Math.sin(phase) * 15;
    const kneeY = -34 - Math.abs(Math.cos(phase)) * 5;
    ctx.strokeStyle = tint(F.denim);
    ctx.lineCap = 'round';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(side * 8, -58);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();
    const footX = kneeX + Math.sin(phase + 0.6) * 12;
    const footY = -6 - Math.max(0, Math.cos(phase)) * 9;
    ctx.lineWidth = 12;
    ctx.strokeStyle = tint(F.denimDark);
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.fillStyle = tint(F.boot);
    ctx.beginPath();
    ctx.ellipse(footX + side * 3, footY + 2, 13, 7, 0, 0, TAU);
    ctx.fill();
    // A stitch line on the boot toe, the only detail that needs to read at size.
    ctx.strokeStyle = alpha('#7a5a3c', 0.8);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(footX + side * 3 - 7, footY + 4);
    ctx.lineTo(footX + side * 3 + 7, footY + 4);
    ctx.stroke();
  }

  // Torso, leaning into the chase.
  const lean = -0.12 - p.lunge * 0.16;
  ctx.save();
  ctx.rotate(lean);
  const torso = ctx.createLinearGradient(-22, -108, 20, -50);
  torso.addColorStop(0, tint(F.shirt));
  torso.addColorStop(1, tint(F.shirtDark));
  ctx.fillStyle = torso;
  ctx.beginPath();
  ctx.moveTo(-22, -56);
  ctx.quadraticCurveTo(-26, -100, -8, -108);
  ctx.quadraticCurveTo(16, -112, 22, -92);
  ctx.quadraticCurveTo(26, -70, 20, -56);
  ctx.closePath();
  ctx.fill();
  // Braces: two straps over the shoulder, the overall reads instantly.
  ctx.strokeStyle = tint(F.denimDark);
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-12, -104);
  ctx.lineTo(-4, -62);
  ctx.moveTo(10, -102);
  ctx.lineTo(8, -62);
  ctx.stroke();

  // The arm holding the pitchfork, thrust forward when he lunges. When he is
  // reeling from a shockwave the arm is thrown UP and back instead, which is the
  // pose that actually reads as "knocked about" rather than "still attacking".
  ctx.strokeStyle = tint(F.shirt);
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  const st = p.stagger;
  const elbowX = (26 - p.lunge * 8) * (1 - st) + (6 + Math.sin(p.t * 19) * 5) * st;
  const elbowY = (-88 + p.lunge * 6) * (1 - st) + (-112 + Math.cos(p.t * 17) * 4) * st;
  const handX = (48 - p.lunge * 16) * (1 - st) + (14 + Math.sin(p.t * 21) * 7) * st;
  const handY = (-76 - p.lunge * 12 + Math.sin(s * 2) * 4) * (1 - st) + (-146 + Math.cos(p.t * 23) * 6) * st;
  ctx.beginPath();
  ctx.moveTo(14, -96);
  ctx.lineTo(elbowX, elbowY);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  // Draw the fork so the whole thing lives inside the farmer's own silhouette.
  // At the common 168 px gap the butt of the shaft used to land inside the
  // turkey's fanned tail, where the tail (drawn in front) swallowed it, so the
  // shaft looked like it tunnelled into the bird. Held shorter and steeper, the
  // two characters never share pixels and the depth ordering stays honest.
  // The fork is drawn LAST, after the head, so its tines are never buried
  // behind the farmer's own skull. The shaft still reads as carried because it
  // leaves the hand on the body's far side.
  // (was: drawPitchfork here, before the head)

  // Head under the hat.
  ctx.save();
  ctx.translate(4, -122);
  ctx.rotate(0.05 + p.lunge * 0.05);
  ctx.fillStyle = tint(F.skin);
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, 19, 0, 0, TAU);
  ctx.fill();
  // Jaw and beard stubble.
  ctx.fillStyle = alpha(tint(F.skinDark), 0.75);
  ctx.beginPath();
  ctx.ellipse(3, 9, 12, 9, 0.1, 0, TAU);
  ctx.fill();
  // Shouting mouth: a dark oval that opens with the shout value.
  const open = 2 + p.shout * 9;
  ctx.fillStyle = tint(F.mouth);
  ctx.beginPath();
  ctx.ellipse(6, 8, 6, open, 0.1, 0, TAU);
  ctx.fill();
  if (p.shout > 0.4) {
    ctx.fillStyle = tint('#e8e0d0');
    ctx.beginPath();
    ctx.ellipse(6, 8 - open * 0.45, 5, 1.8, 0.1, 0, TAU);
    ctx.fill();
  }
  // Eyes: small, dark, and angled by anger.
  for (const side of [-1, 1]) {
    ctx.fillStyle = tint('#2a1a10');
    ctx.beginPath();
    ctx.ellipse(2 + side * 7, -4, 3.2, 3.6, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = tint(F.brow);
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2 + side * 7 - 5, -10 - p.anger * 2);
    ctx.lineTo(2 + side * 7 + 5, -8 + p.anger * 3);
    ctx.stroke();
  }
  // Nose.
  ctx.fillStyle = tint(F.skinDark);
  ctx.beginPath();
  ctx.ellipse(11, 2, 5, 4, 0.25, 0, TAU);
  ctx.fill();

  // Straw hat: a wide brim and a dented crown.
  ctx.fillStyle = tint(F.hat);
  ctx.beginPath();
  ctx.ellipse(1, -16, 27, 7.5, 0.03, 0, TAU);
  ctx.fill();
  ctx.fillStyle = tint(F.hatDark);
  ctx.beginPath();
  ctx.ellipse(1, -14, 27, 4, 0.03, 0, Math.PI);
  ctx.fill();
  const crown = ctx.createLinearGradient(0, -42, 0, -16);
  crown.addColorStop(0, tint(mix(F.hat, '#ffe2a8', 0.5)));
  crown.addColorStop(1, tint(F.hatDark));
  ctx.fillStyle = crown;
  ctx.beginPath();
  ctx.moveTo(-16, -17);
  ctx.quadraticCurveTo(-14, -40, 2, -40);
  ctx.quadraticCurveTo(16, -40, 18, -17);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = alpha(tint('#6d4a22'), 0.8);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-16, -20);
  ctx.lineTo(18, -20);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // The pitchfork goes on top of everything else the farmer draws, so the tines
  // can never disappear behind his head. See the note at the call site above.
  drawPitchfork(ctx, handX, handY, p, tint);

  ctx.restore();
}

/** A running stride pose for the farmer, whose tempo follows the chase heat. */
export function farmerPose(t, heat, lunge) {
  return {
    t,
    stride: t * (9 + heat * 5),
    lunge,
    anger: 0.4 + heat * 0.6,
    shout: Math.max(0, Math.sin(t * 3.2)) * (0.3 + heat * 0.7),
  };
}
