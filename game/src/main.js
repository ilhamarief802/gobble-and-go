// Entry point: find the canvas, size it, start the app, and wire the screenshot
// staging (?shot=start|play|hazard|end&seed=N) the capture rig drives. Nothing
// here runs a network request or loads an asset from outside game/.
import { App } from './app.js';
import { audio } from './audio.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');

function announce(text) {
  if (status) status.textContent = text;
}

const app = new App(canvas);
window.__GOBBLE = app;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

if (shot) {
  // A staged screenshot frame: the game plays its own rules forward, then
  // freezes on a real render. window.__SHOT_READY tells the capture rig when.
  document.body.classList.add('shot');
  const seed = Number(params.get('seed') || 1) || 1;
  app.stageShot(shot, seed);
  app.render();
  // A second frame, so any font metric has settled before the capture.
  window.requestAnimationFrame(() => {
    app.render();
    window.__SHOT_READY = true;
  });
} else {
  app.start();
  announce('Gobble & Go! Press Enter to play, or use the mouse.');
  // Browsers refuse to start audio without a gesture; the title is silent until
  // the player moves, which is exactly what the App's unlock hook handles.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && app.screen === 'play') app.pause();
  });
}

// Expose the audio object for the pause menu's own probes, and nothing else.
window.__GOBBLE_AUDIO = audio;

canvas.addEventListener('focus', () => announce('Game focused. Arrow keys move, Space jumps.'));
