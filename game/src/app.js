// The application: the canvas, the fixed-step loop, the screen machine (title,
// how to play, settings, play, pause, end) and the menu behaviour. Everything
// the player touches passes through here; world.js owns only the run itself.
import { VIEW, STAGES, PLAYER, RUN_METERS } from './config.js';
import { clamp, easeOutCubic, makeRandom } from './util.js';
import { audio } from './audio.js';
import { Input } from './input.js';
import {
  createWorld,
  resetWorld,
  stepWorld,
  requestJump,
  setLane,
  useShockwave,
  startSlide,
  finalScore,
  chaseHeat,
  EVENT,
  LANE,
} from './world.js';
import {
  SCREEN,
  drawWorld,
  drawTitle,
  drawHowTo,
  drawSettings,
  drawPause,
  drawEnd,
  drawHud,
  drawStatusFX,
  drawFlash,
  drawBoot,
  drawMenu,
} from './render.js';
import { Floaters } from './fx.js';
import { beginShake } from './fx.js';

const STEP = 1 / 120;
const FONTS = '"Trebuchet MS", "DejaVu Sans", sans-serif';
const BEST_KEY = 'gobble-and-go.best.v1';
const SETTINGS_KEY = 'gobble-and-go.settings.v1';

/**
 * Where the menu buttons sit, in logical units. ONE definition used by both the
 * painter and the hit-tester.
 *
 * These used to be two independent guesses: render.js drew the column at
 * `ui.menuX` / `H * 0.40`, while app.js hit-tested a hardcoded box at
 * `W / 2` / `H * 0.44`. After the title layout moved the column left of centre,
 * every mouse click landed 230 px to the right of the button it was aimed at,
 * and the smoke test still passed because it clicked the coordinates it had
 * computed rather than the ones on screen.
 */
const MENU = {
  w: 300,
  h: 44,
  gap: 62,
  /** Centre x of the button column. */
  cx: VIEW.width * 0.32,
  // Centre y of the first button. Lower than the old 0.40 because the two-line
  // wordmark now occupies the top third: the menu sits under the subtitle
  // instead of colliding with it.
  top: VIEW.height * 0.53,
};

/** The hit box for button `index` on the CURRENT screen, matching what is drawn. */
function buttonBox(index) {
  return { x: MENU.cx - MENU.w / 2, y: MENU.top + index * MENU.gap - MENU.h / 2, w: MENU.w, h: MENU.h };
}

/** The menu geometry, exported so the renderer draws exactly what is hit-tested. */
export const MENU_LAYOUT = MENU;

/**
 * The end screen's buttons sit in their own row UNDER the results card, never
 * over the turkey. Two side-by-side buttons, centred, with the same height as
 * the title menu so the button style is consistent across screens.
 */
const END_MENU = {
  w: 240,
  h: 52,
  gap: 28,
  /** Centre y of the button row. */
  cy: VIEW.height - 86,
};

/** The rect of end-screen button `index` (0 = left, 1 = right). */
function endButtonBox(index, count) {
  const totalW = count * END_MENU.w + (count - 1) * END_MENU.gap;
  const left = VIEW.width / 2 - totalW / 2;
  return {
    x: left + index * (END_MENU.w + END_MENU.gap),
    y: END_MENU.cy - END_MENU.h / 2,
    w: END_MENU.w,
    h: END_MENU.h,
  };
}

export const END_MENU_LAYOUT = END_MENU;

export class App {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dpr = 1;
    this.width = VIEW.width;
    this.height = VIEW.height;
    this.input = new Input(canvas);
    this.world = createWorld(1);
    this.floaters = new Floaters();
    this.screen = SCREEN.TITLE;
    this.time = 0;
    this.acc = 0;
    this.last = 0;
    this.endElapsed = 0;
    this.ui = {
      buttons: [],
      hover: -1,
      focus: 0,
      sliders: [],
      best: 0,
      muted: false,
      logoIn: 0,
      // The menu column's x, in stage units. It has to clear the logo, not just
      // the buttons: at 0.285 the 96 px wordmark measured 715 px wide and its
      // left edge landed at x=7, hard against the frame. 0.32 puts it at x=52.
      menuX: VIEW.width * 0.32,
      // The shared menu geometry (position + size). The renderer draws from this
      // and app.js hit-tests from the same object, so they cannot drift apart.
      menuLayout: MENU,
      // The end screen's button row geometry, shared with the hit-tester.
      endMenuLayout: END_MENU,
    };
    this.settings = { music: 0.5, sfx: 0.85 };
    this.loadState();
    this.bindMenu(this.titleMenu());
    this.running = false;
    this.shotName = null;
    this.raf = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    // A first gesture is what lets the browser start audio.
    const unlock = () => {
      audio.unlock();
      audio.setMusic(this.settings.music);
      audio.setSfx(this.settings.sfx);
      if (this.screen === SCREEN.TITLE) audio.startMusic('menu');
    };
    window.addEventListener('pointerdown', unlock, { once: false });
    window.addEventListener('keydown', unlock, { once: false });
  }

  // --- Persistence ---------------------------------------------------------

  loadState() {
    try {
      const best = Number(window.localStorage.getItem(BEST_KEY));
      if (Number.isFinite(best) && best > 0) this.ui.best = best;
    } catch (e) {
      // Private mode or a blocked store: the game must still play.
      this.ui.best = 0;
    }
    try {
      const raw = window.localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.music === 'number') this.settings.music = clamp(parsed.music, 0, 1);
        if (typeof parsed.sfx === 'number') this.settings.sfx = clamp(parsed.sfx, 0, 1);
        if (typeof parsed.muted === 'boolean') this.ui.muted = parsed.muted;
      }
    } catch (e) {
      // Ignore a corrupt settings blob; defaults are already in place.
    }
  }

  saveState() {
    try {
      window.localStorage.setItem(BEST_KEY, String(Math.round(this.ui.best)));
      window.localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({ music: this.settings.music, sfx: this.settings.sfx, muted: this.ui.muted }),
      );
    } catch (e) {
      // Nothing to do: a failed save only costs the record.
    }
  }

  // --- Layout --------------------------------------------------------------

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width || window.innerWidth;
    const cssH = rect.height || window.innerHeight;
    // Fit the 16:9 stage inside the window, letterboxed, never stretched.
    const scale = Math.min(cssW / VIEW.width, cssH / VIEW.height);
    this.width = VIEW.width;
    this.height = VIEW.height;
    this.canvas.width = Math.round(VIEW.width * dpr);
    this.canvas.height = Math.round(VIEW.height * dpr);
    // The CSS keeps the canvas at the letterboxed size, so pointer maths in
    // input.js (which divides by rect size) stays in logical units.
    this.canvas.style.width = `${Math.round(VIEW.width * scale)}px`;
    this.canvas.style.height = `${Math.round(VIEW.height * scale)}px`;
    this.dpr = dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
  }

  // --- Menus ---------------------------------------------------------------

  titleMenu() {
    return [
      { label: 'Play', action: () => this.startRun() },
      { label: 'How to Play', action: () => this.go(SCREEN.HOWTO, this.howToMenu()) },
      { label: 'Settings', action: () => this.go(SCREEN.SETTINGS, this.settingsMenu()) },
    ];
  }

  howToMenu() {
    return [{ label: 'Back', action: () => this.go(SCREEN.TITLE, this.titleMenu()) }];
  }

  settingsMenu() {
    return [{ label: 'Back', action: () => this.go(SCREEN.TITLE, this.titleMenu()) }];
  }

  pauseMenu() {
    return [
      { label: 'Resume', action: () => this.resume() },
      { label: 'Restart', action: () => this.startRun() },
      { label: 'Settings', action: () => this.go(SCREEN.SETTINGS, this.settingsMenu()) },
      { label: 'Main Menu', action: () => this.go(SCREEN.TITLE, this.titleMenu()) },
    ];
  }

  endMenu() {
    return [
      { label: 'Run Again', action: () => this.startRun() },
      { label: 'Main Menu', action: () => this.go(SCREEN.TITLE, this.titleMenu()) },
    ];
  }

  bindMenu(buttons) {
    this.ui.buttons = buttons;
    this.ui.focus = 0;
    this.ui.hover = -1;
    if (this.screen === SCREEN.SETTINGS) {
      this.ui.sliders = [
        { label: 'MUSIC', value: this.settings.music, key: 'music', box: null },
        { label: 'SOUND EFFECTS', value: this.settings.sfx, key: 'sfx', box: null },
      ];
    } else {
      this.ui.sliders = [];
    }
  }

  go(screen, buttons) {
    this.screen = screen;
    // The settings panel publishes its own button layout for its Back button;
    // clear it here so it cannot leak into the title, pause or end screens.
    this.ui.menuLayout = MENU;
    if (buttons) this.bindMenu(buttons);
    audio.uiSelect();
  }

  startRun() {
    resetWorld(this.world, (Date.now() % 100000) + 7);
    this.world.running = true;
    this.floaters.clear();
    this.screen = SCREEN.PLAY;
    this.ui.buttons = [];
    this.ui.sliders = [];
    this.endElapsed = 0;
    audio.unlock();
    audio.startMusic(STAGES[0].id);
    audio.gobble();
    // The stage banner greets the player on the first frame.
    this.world.stageBanner = 3;
  }

  pause() {
    if (this.screen !== SCREEN.PLAY) return;
    this.screen = SCREEN.PAUSE;
    this.bindMenu(this.pauseMenu());
    audio.uiMove();
  }

  resume() {
    this.screen = SCREEN.PLAY;
    this.ui.buttons = [];
    audio.uiMove();
  }

  // --- The loop ------------------------------------------------------------

  start() {
    this.running = true;
    this.last = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const raw = (now - this.last) / 1000;
      this.last = now;
      // Cap the step so a long frame (a tab switch, a slow paint) cannot
      // teleport the bird through a hazard.
      const dt = Math.min(raw, 0.1);
      this.update(dt);
      this.render();
      this.input.endFrame();
      this.raf = window.requestAnimationFrame(tick);
    };
    this.raf = window.requestAnimationFrame(tick);
  }

  update(dt) {
    this.time += dt;
    this.ui.logoIn = Math.min(1, this.ui.logoIn + dt * 1.6);
    const input = this.input;

    // Global keys: mute, and pause from anywhere in the run.
    if (input.took('KeyM')) {
      this.ui.muted = !this.ui.muted;
      audio.setMuted(this.ui.muted);
      this.saveState();
    }
    if (input.took('Escape') || input.took('KeyP')) {
      if (this.screen === SCREEN.PLAY) this.pause();
      else if (this.screen === SCREEN.PAUSE) this.resume();
      else if (this.screen === SCREEN.SETTINGS || this.screen === SCREEN.HOWTO) {
        this.go(SCREEN.TITLE, this.titleMenu());
      }
    }

    switch (this.screen) {
      case SCREEN.TITLE:
      case SCREEN.HOWTO:
      case SCREEN.SETTINGS:
      case SCREEN.PAUSE:
        this.updateMenu(dt);
        break;
      case SCREEN.END:
        // The end screen needs its own clock: the entrance animation and the
        // button reveal both read endElapsed, and updatePlay is not running.
        this.endElapsed += dt;
        this.updateMenu(dt);
        break;
      case SCREEN.PLAY:
        this.updatePlay(dt, input);
        break;
      default:
        break;
    }
  }

  /** Shared menu behaviour: hover, keyboard focus, activation, and sliders. */
  updateMenu(dt) {
    const ui = this.ui;
    const input = this.input;
    // Hover. Uses the same per-screen box as click handling: reading the stale
    // title geometry here made `hover` point at the wrong button, and because
    // activation prefers hover over focus, Enter then fired the wrong action.
    ui.hover = -1;
    for (let i = 0; i < ui.buttons.length; i += 1) {
      if (input.over(this.currentButtonBox(i))) ui.hover = i;
    }
    // Drag a slider if the pointer is down on it.
    for (const s of ui.sliders) {
      if (!s.box) continue;
      const hit = input.over(s.box);
      if (hit && input.down.has('MouseLeft') === false && (this.input.down.size === 0 || true)) {
        // Hover is enough to preview a value only while dragging; a click sets it.
      }
      if (hit && this.input.clicked) {
        s.value = clamp((input.mouse.x - s.box.x) / s.box.w, 0, 1);
        this.applySlider(s);
      }
      // Continuous drag: while the mouse is held inside the box.
      if (this.mouseDown && hit) {
        s.value = clamp((input.mouse.x - s.box.x) / s.box.w, 0, 1);
        this.applySlider(s);
      }
    }
    // Keyboard navigation.
    if (ui.buttons.length) {
      if (input.took('ArrowDown') || input.took('KeyS')) {
        ui.focus = (ui.focus + 1) % ui.buttons.length;
        audio.uiMove();
      }
      if (input.took('ArrowUp') || input.took('KeyW')) {
        ui.focus = (ui.focus - 1 + ui.buttons.length) % ui.buttons.length;
        audio.uiMove();
      }
      if (input.took('Enter') || input.took('NumpadEnter') || input.took('Space')) {
        const idx = ui.hover >= 0 ? ui.hover : ui.focus;
        this.activate(idx);
      }
    }
    if (input.clicked) {
      for (let i = 0; i < ui.buttons.length; i += 1) {
        if (input.over(this.currentButtonBox(i))) {
          this.activate(i);
          break;
        }
      }
    }
    // Slider keyboard adjust: left/right on the focused row when settings is up.
    if (this.screen === SCREEN.SETTINGS && ui.sliders.length) {
      if (input.took('ArrowLeft')) {
        ui.sliders[0].value = clamp(ui.sliders[0].value - 0.05, 0, 1);
        this.applySlider(ui.sliders[0]);
      }
      if (input.took('ArrowRight')) {
        ui.sliders[0].value = clamp(ui.sliders[0].value + 0.05, 0, 1);
        this.applySlider(ui.sliders[0]);
      }
    }
    // Track whether the pointer button is held, for slider dragging.
    this.mouseDown = input.clicked;
    void dt;
  }

  applySlider(slider) {
    if (slider.key === 'music') {
      this.settings.music = slider.value;
      audio.setMusic(slider.value);
    } else {
      this.settings.sfx = slider.value;
      audio.setSfx(slider.value);
      audio.uiMove();
    }
    this.saveState();
  }

  /**
   * The hit box of button `index` for the screen that is up right now.
   *
   * The renderer owns the layout because only it knows whether the buttons are
   * in the title column, at the bottom of the settings panel, or in the end
   * screen's row. It publishes the layout it just drew into `ui.menuLayout`, and
   * this reads it back, so a click always lands on the button under the cursor.
   */
  currentButtonBox(index) {
    if (this.screen === SCREEN.END) return endButtonBox(index, this.ui.buttons.length);
    const geo = this.ui.menuLayout || MENU;
    return { x: geo.cx - geo.w / 2, y: geo.top + index * geo.gap - geo.h / 2, w: geo.w, h: geo.h };
  }

  activate(index) {
    const button = this.ui.buttons[index];
    if (!button) return;
    audio.uiSelect();
    button.action();
  }

  /** One frame of play: fixed-step simulation, then effects and events. */
  updatePlay(dt, input) {
    const state = this.world;
    const move = input.movement();
    // A lane change is an edge, not a hold: resolve it once per frame.
    if (move.laneLeft) setLane(state, Math.min(LANE.FAR, state.lane + 1));
    if (move.laneRight) setLane(state, Math.max(LANE.FRONT, state.lane - 1));
    if (move.jump) requestJump(state);
    if (move.slide) this.requestSlide(state);
    if (move.shock) {
      const e = useShockwave(state);
      if (e) {
        audio.shockwave();
        this.onEvent(e, state);
      }
    }

    // Fixed step, accumulating leftover time, so the physics is identical at
    // 30 fps and 240 fps.
    this.acc += dt;
    let guard = 0;
    while (this.acc >= STEP && guard < 240) {
      const events = stepWorld(state, STEP, { laneLeft: false, laneRight: false }, false);
      this.onEvent(events, state);
      this.acc -= STEP;
      guard += 1;
      if (state.over) break;
    }
    if (guard >= 240) this.acc = 0;

    this.floaters.step(dt, state.speed * dt);

    // The end of the run.
    if (state.over && this.screen === SCREEN.PLAY) {
      this.screen = SCREEN.END;
      this.endElapsed = 0;
      this.bindMenu(this.endMenu());
      const score = finalScore(state);
      if (state.escaped && score > this.ui.best) {
        this.ui.best = score;
        this.saveState();
      }
      if (state.escaped) audio.escaped();
      else audio.caught();
      audio.stopMusic();
      // NOTE: endElapsed USED to be advanced from here, below the switch. But
      // this method is only called while the screen is PLAY, so the moment the
      // screen flipped to END the clock stopped after a single tick. The end
      // screen's entrance animation therefore froze at 0.07s, which held the
      // verdict at its smallest scale and — worse — never let the buttons reach
      // the 0.85 reveal threshold, so they were invisible AND unclickable.
      // The clock now advances in update() for as long as the END screen is up.
    }
  }

  requestSlide(state) {
    const started = startSlide(state);
    if (started) audio.slide();
  }

  /** Turn simulation events into sound and floating text. */
  onEvent(events, state) {
    if (!events) return;
    if (events & EVENT.JUMP) audio.jump();
    if (events & EVENT.DOUBLE_JUMP) {
      audio.doubleJump();
      this.floaters.add(320, VIEW.height * 0.5, 'WING FLAP!', '#ffe38a', 20);
    }
    if (events & EVENT.LAND) audio.land();
    if (events & EVENT.CORN) {
      audio.coin(Math.min(12, state.combo));
      if (state.combo > 0 && state.combo % 5 === 0) {
        this.floaters.add(340, VIEW.height * 0.55, `×${state.combo} CORN`, '#ffd166', 22);
      }
    }
    if (events & EVENT.ACORN) {
      audio.acorn();
      this.floaters.add(360, VIEW.height * 0.5, '+60 ACORN', '#ffd166', 24);
    }
    if (events & EVENT.POWER) {
      audio.powerup();
      this.floaters.add(340, VIEW.height * 0.5, 'POWER UP!', '#ffe38a', 24);
    }
    if (events & EVENT.SHOCK) {
      this.floaters.add(340, VIEW.height * 0.44, 'GOBBLE SHOCKWAVE!', '#ffd166', 26);
    }
    if (events & EVENT.NEAR_MISS) {
      audio.nearMiss();
      this.floaters.add(400, VIEW.height * 0.5, 'NEAR MISS +15', '#fff0c0', 18);
    }
    if (events & EVENT.SHIELD_SAVE) {
      audio.shieldBreak();
      this.floaters.add(340, VIEW.height * 0.5, 'SHIELD SAVED YOU', '#ffd166', 20);
    }
    if (events & EVENT.HIT) {
      audio.hit();
      this.floaters.add(340, VIEW.height * 0.46, 'OUCH!', '#ff8a7a', 28);
    }
    if (events & EVENT.STAGE) {
      const stage = STAGES[Math.min(state.stageIndex, STAGES.length - 1)];
      audio.startMusic(stage.id);
      audio.gobble();
    }
  }

  render() {
    const ctx = this.ctx;
    const state = this.world;
    const t = this.time;
    ctx.save();
    beginShake(ctx, state.shake, t);

    if (this.screen === SCREEN.TITLE) {
      drawTitle(ctx, t, this.ui, FONTS);
    } else if (this.screen === SCREEN.HOWTO) {
      drawTitle(ctx, t, { ...this.ui, buttons: [] }, FONTS);
      drawHowTo(ctx, t, this.ui, FONTS);
    } else if (this.screen === SCREEN.SETTINGS) {
      if (this.screenBefore === SCREEN.PAUSE || this.pausedBackdrop) {
        drawWorld(ctx, state, t);
        drawHud(ctx, state, t, FONTS);
      } else {
        drawTitle(ctx, t, { ...this.ui, buttons: [] }, FONTS);
      }
      drawSettings(ctx, t, this.ui, FONTS);
    } else {
      // On the end screen the world is NOT painted. Drawing it and then laying
      // the modal over the top left a second, ghostly farmer and frozen corn
      // floating behind the verdict, which read as duplicate characters. The
      // end screen paints its own backdrop from scratch.
      if (this.screen !== SCREEN.END) {
        drawWorld(ctx, state, t);
        drawStatusFX(ctx, state, t);
        this.floaters.draw(ctx);
        drawHud(ctx, state, t, FONTS);
      }
      if (this.screen === SCREEN.PAUSE) drawPause(ctx, t, this.ui, FONTS, state);
      if (this.screen === SCREEN.END) drawEnd(ctx, t, this.ui, FONTS, state, this.endElapsed);
    }

    // The hit flash sits above everything, including the HUD.
    drawFlash(ctx, state.flash, VIEW.width, VIEW.height, '#d92f2f');
    // A red pulse at the frame's edge when the chase is at its hottest.
    if (this.screen === SCREEN.PLAY) {
      const heat = chaseHeat(state);
      if (heat > 0.8) {
        const a = (heat - 0.8) * 2.2 * (0.55 + Math.sin(t * 7) * 0.45);
        const g = ctx.createRadialGradient(
          VIEW.width / 2, VIEW.height / 2, 300,
          VIEW.width / 2, VIEW.height / 2, 760,
        );
        g.addColorStop(0, 'rgba(217,47,47,0)');
        g.addColorStop(1, `rgba(217,47,47,${clamp(a, 0, 0.5)})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      }
    }
    ctx.restore();
  }

  /**
   * Stage one of the screenshots: play the real rules forward with a simple
   * autopilot, then freeze. The frame is the game's own render, and the same
   * seed always produces the same frame.
   */
  stageShot(name, seed = 1) {
    audio.stopMusic();
    this.shotName = name;
    if (name === 'start') {
      this.screen = SCREEN.TITLE;
      this.ui.logoIn = 1;
      this.bindMenu(this.titleMenu());
      // Let the title's own idle animation settle to a nice beat.
      for (let i = 0; i < 60; i += 1) this.update(1 / 60);
      this.screen = SCREEN.TITLE;
      this.time = 2.35;
      return;
    }
    if (name === 'end' || name === 'caught') {
      this.startRun();
      resetWorld(this.world, seed);
      this.world.running = true;
      this.autoplay(this.world, 34, 0.22);
      this.world.lives = 0;
      this.world.over = true;
      // 'end' stages the triumphant escape; 'caught' stages the other ending, so
      // both presentations can be inspected from a real render.
      this.world.escaped = name === 'end';
      this.world.distance = Math.max(this.world.distance, name === 'end' ? 1760 : 940);
      this.world.stageIndex = name === 'end' ? 3 : 2;
      this.screen = SCREEN.END;
      this.endElapsed = 1.6;
      this.bindMenu(this.endMenu());
      this.time = 3.1;
      return;
    }
    if (name === 'hazard') {
      this.startRun();
      resetWorld(this.world, seed);
      this.world.running = true;
      // Play into the kitchen, where the oven and the knife live.
      this.autoplay(this.world, 26, 0.75, 1200);
      this.screen = SCREEN.PLAY;
      this.time = 6.2;
      return;
    }
    // 'play': mid-run, with the farmer close and corn in the air.
    this.startRun();
    resetWorld(this.world, seed);
    this.world.running = true;
    this.autoplay(this.world, 18, 0.5);
    this.screen = SCREEN.PLAY;
    this.time = 4.4;
  }

  /**
   * A deliberately simple autopilot used only for the staged frames: look at the
   * nearest hazard, jump it or slide it, and switch lane when the lane is
   * blocked. It writes no state the real game does not have.
   */
  autoplay(state, seconds, targetDistanceRatio, minDistance = 0) {
    const start = state.distance;
    const goalDistance = minDistance || targetDistanceRatio * RUN_METERS;
    const steps = Math.round(seconds * 120);
    for (let i = 0; i < steps; i += 1) {
      if (state.over) break;
      if (state.distance - start > goalDistance) break;
      // Look ahead for the nearest hazard in this lane.
      let nearest = null;
      for (const item of state.items) {
        if (!item.active || !item.hazard) continue;
        if (item.x + item.w < 300) continue;
        if (!nearest || item.x < nearest.x) nearest = item;
      }
      let input = {};
      if (nearest && nearest.x < 470) {
        if (nearest.lane !== state.lane) {
          // Change lane toward a clear one.
          const other = nearest.lane === 0 ? 1 : 0;
          setLane(state, other);
        } else if (nearest.slideOnly) {
          input.slide = true;
        } else if (nearest.x < 430 && nearest.x > 250) {
          input.jump = true;
        }
      }
      if (input.slide) {
        state.sliding = true;
        state.slideTimer = PLAYER.slideSeconds;
      }
      if (input.jump) requestJump(state);
      stepWorld(state, STEP, {}, false);
      // Autopilot never loses a life; the staged frame must show a healthy run.
      if (state.invulnerable <= 0 && state.lives < state.maxLives) state.lives = state.maxLives;
      this.onEvent(0, state);
      this.acc = 0;
    }
    // Keep the farmer visible in the frame: the chase must read.
    state.farmerGap = 168;
    state.farmerLunge = 1;
    // Guarantee there is corn in the air and a hazard ahead for the frame.
    this.dressStage(state);
  }

  /** Place a few props deliberately, so a staged frame shows the game's range. */
  dressStage(state) {
    const lane = state.lane;
    const ground = 566 + [0, -26, -52][lane];
    state.items = state.items.filter((i) => i.active && i.x > 40 && i.x < 1240);
    const near = state.distance > 1400 ? 'kitchen' : 'farm';
    void near;
    // Corn cluster close to the bird.
    for (let i = 0; i < 4; i += 1) {
      state.items.push({
        kind: 'corn',
        lane,
        x: 420 + i * 88,
        y: ground - 96 - Math.sin((i / 3) * Math.PI) * 52,
        w: 34,
        h: 34,
        active: true,
      });
    }
    state.items.push({ kind: 'acorn', lane, x: 720, y: ground - 168, w: 34, h: 34, active: true });
  }
}

export { SCREEN };
