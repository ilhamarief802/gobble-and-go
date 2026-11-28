// Palette, stage layout and tuning constants. One place to change the feel and
// the look of the whole game: nothing else hardcodes a colour or a speed.

/** The autumn palette the whole game is built from. */
export const COLORS = {
  walnut: '#2b1a10',
  walnutSoft: '#3d2617',
  bark: '#57371f',
  cream: '#fdf2dc',
  creamDim: '#efdcbd',
  pumpkin: '#ef7c22',
  pumpkinDeep: '#c9541a',
  gold: '#f9b53a',
  goldPale: '#ffe0a0',
  moss: '#6e8b46',
  mossDeep: '#4b6330',
  wattle: '#d92f2f',
  wattleDeep: '#9e1b1b',
  skyTop: '#f6b352',
  skyMid: '#f9cf7c',
  skyLow: '#fde9b6',
  ink: 'rgba(30,16,8,0.45)',
};

/** Logical canvas size. Every scene is authored at this size and scaled to fit. */
export const VIEW = { width: 1280, height: 720 };

/** The running strip: the ground line, and the band hazards live in. */
export const STAGE = {
  ground: 566,
  /** How far a runner can swing toward the camera (bottom) edge of the play band. */
  laneNear: 700,
  laneFar: 606,
  playerX: 320,
};

/**
 * Player physics. `vy` is upward velocity in px/s and `y` is height above the
 * lane floor, so both are positive going up and gravity subtracts. Tuned so a
 * single jump clears a barrel with air to spare.
 */
export const PLAYER = {
  width: 62,
  height: 78,
  gravity: 2350,
  jumpVelocity: 860,
  doubleJumpVelocity: 720,
  slideSeconds: 0.52,
  /** Peak height of a single jump in pixels, for layout checks. */
  get jumpApex() {
    return (this.jumpVelocity * this.jumpVelocity) / (2 * this.gravity);
  },
  coyoteSeconds: 0.09,
  jumpBufferSeconds: 0.12,
  hitInvulnerable: 1.25,
  shockwaveCooldown: 9.5,
  shockwaveCost: 34,
};

/** Base scroll speed, and how it climbs with distance. */
export const SPEED = {
  base: 330,
  perStage: 42,
  perHundredMeters: 15,
  max: 660,
};

/** Hazards, power-ups and pickups: sizes and how they behave. */
export const HAZARD = {
  barrel: { w: 56, h: 56 },
  pitchfork: { w: 48, h: 74 },
  oven: { w: 104, h: 96 },
  knife: { w: 74, h: 66 },
  crate: { w: 60, h: 62 },
  pot: { w: 96, h: 70 },
  sawblade: { w: 66, h: 66 },
};

export const PICKUP = {
  corn: { r: 17, score: 12 },
  goldenAcorn: { r: 22, score: 60 },
  pie: { r: 20 },
  magnet: { r: 20 },
  potion: { r: 20 },
};

/** The four environments, in order, each with its own palette and scenery. */
export const STAGES = [
  {
    id: 'farm',
    name: 'PUMPKIN PANIC',
    subtitle: 'Out of the coop, past the hay',
    meters: 420,
    sky: ['#ffcf7d', '#f9a94f', '#e9822f'],
    far: '#c98a52',
    mid: '#a3653a',
    near: '#6b4222',
    ground: '#7d4f28',
    groundDark: '#5b3618',
    crop: '#c9a05a',
    haze: '#ffe3a8',
    accent: '#ef7c22',
    light: 'sun',
  },
  {
    id: 'barn',
    name: 'BARN BREAKOUT',
    subtitle: 'Red boards, rolling barrels, no way back',
    meters: 420,
    sky: ['#7d6a86', '#b98a72', '#e0a271'],
    far: '#6d5a6e',
    mid: '#4f3f4f',
    near: '#2f2531',
    ground: '#4a3a2c',
    groundDark: '#33261c',
    crop: '#6c5a44',
    haze: '#d8b295',
    accent: '#c9541a',
    light: 'dim',
  },
  {
    id: 'kitchen',
    name: 'KITCHEN NIGHTMARE',
    subtitle: 'The oven is hot and the knife is bigger than you',
    meters: 480,
    sky: ['#3b2a2e', '#6d3f35', '#a35a3c'],
    far: '#4a3238',
    mid: '#38262c',
    near: '#251920',
    ground: '#3a2a26',
    groundDark: '#241816',
    crop: '#7a4a3a',
    haze: '#ffb27a',
    accent: '#d92f2f',
    light: 'fire',
  },
  {
    id: 'freedom',
    name: 'FREEDOM RUN',
    subtitle: 'Sunrise, open field, and one very angry farmer',
    meters: 520,
    sky: ['#ffd9a0', '#ffb066', '#f78154'],
    far: '#c98f6e',
    mid: '#8a6144',
    near: '#57402c',
    ground: '#6f4f30',
    groundDark: '#4c341e',
    crop: '#d2ae6a',
    haze: '#fff1cc',
    accent: '#f9b53a',
    light: 'dawn',
  },
];

/** Total metres of a full escape run, all four stages. */
export const RUN_METERS = STAGES.reduce((n, s) => n + s.meters, 0);

/** Round-trip helpers between metres of run and stage terrain. */
export function stageAt(distance) {
  let rest = distance;
  for (let i = 0; i < STAGES.length; i += 1) {
    if (rest < STAGES[i].meters) return { index: i, stage: STAGES[i], local: rest };
    rest -= STAGES[i].meters;
  }
  const last = STAGES.length - 1;
  return { index: last, stage: STAGES[last], local: STAGES[last].meters };
}
