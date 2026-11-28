// Input: keyboard, mouse and the canvas's own focus handling. The game reads a
// small snapshot of intent each step, so a held key is continuous (run lane) and
// a tap is one edge (jump). Menus get their own hit-testing from the same state.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();
    this.mouse = { x: -1, y: -1, inside: false };
    this.clicked = false;
    this.wheel = 0;
    this.lastActivity = 0;

    this.onKeyDown = (e) => {
      const code = e.code;
      // Only swallow the keys the game actually uses, so the browser keeps its
      // own shortcuts everywhere else.
      if (KEYS.has(code)) e.preventDefault();
      if (!this.down.has(code)) this.pressed.add(code);
      this.down.add(code);
      this.lastActivity = performance.now();
    };
    this.onKeyUp = (e) => {
      this.down.delete(e.code);
    };
    this.onBlur = () => {
      // A hidden tab must not leave a key stuck down.
      this.down.clear();
    };
    this.onMouseMove = (e) => {
      const r = canvas.getBoundingClientRect();
      const scaleX = canvas.width / r.width;
      const scaleY = canvas.height / r.height;
      this.mouse.x = (e.clientX - r.left) * scaleX;
      this.mouse.y = (e.clientY - r.top) * scaleY;
      this.mouse.inside = true;
      this.lastActivity = performance.now();
    };
    this.onMouseLeave = () => {
      this.mouse.inside = false;
    };
    this.onMouseDown = (e) => {
      if (e.button === 0) this.clicked = true;
      this.lastActivity = performance.now();
    };
    this.onWheel = () => {};
    this.onTouchStart = (e) => {
      // A tap counts as a click at the touch point, for menus only.
      const touch = e.changedTouches[0];
      if (!touch) return;
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (touch.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (touch.clientY - r.top) * (canvas.height / r.height);
      this.mouse.inside = true;
      this.clicked = true;
      e.preventDefault();
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    canvas.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mouseleave', this.onMouseLeave);
    canvas.addEventListener('mousedown', this.onMouseDown);
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Is the key currently held? */
  is(code) {
    return this.down.has(code);
  }

  /** Was the key pressed since the last step? (one edge only) */
  took(code) {
    return this.pressed.has(code);
  }

  /** The snapshot the world reads. Lane changes are edges, not holds: one press
   *  is one lane, so holding a key cannot sprint across all three lanes. */
  movement() {
    return {
      laneLeft: this.took('ArrowLeft') || this.took('KeyA'),
      laneRight: this.took('ArrowRight') || this.took('KeyD'),
      jump: this.took('ArrowUp') || this.took('KeyW') || this.took('Space'),
      slide: this.took('ArrowDown') || this.took('KeyS'),
      shock: this.took('KeyF') || (this.took('Space') && this.down.has('ShiftLeft')),
    };
  }

  /** Clear the edge set at the end of a frame. */
  endFrame() {
    this.pressed.clear();
    this.clicked = false;
  }

  /** Is the pointer over a button rectangle, in logical canvas units? */
  over(box) {
    if (!this.mouse.inside) return false;
    return (
      this.mouse.x >= box.x &&
      this.mouse.x <= box.x + box.w &&
      this.mouse.y >= box.y &&
      this.mouse.y <= box.y + box.h
    );
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mouseleave', this.onMouseLeave);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
  }
}

/** Every key the game claims, so it can preventDefault only those. */
const KEYS = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyA',
  'KeyD',
  'KeyW',
  'KeyS',
  'KeyF',
  'KeyM',
  'KeyP',
  'Space',
  'Enter',
  'Escape',
  'NumpadEnter',
]);
