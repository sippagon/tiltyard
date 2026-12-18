import { state } from '../core/state.js';
import { calm, min } from '../core/util.js';
import { simStep } from './match.js';
import { render } from '../render/renderer.js';
import { react } from '../ui/feedback.js';
import { hud } from '../ui/hud.js';

/* ---------- Frame ---------- */
const STEP = 1 / 120;
let last = 0,
  fx = 0;
export function advance(dt) {
  /* run the fight for dt seconds of real time */
  if (calm) {
    state.shake = 0;
  }
  if (state.freeze > 0) {
    const f = min(state.freeze, dt);
    state.freeze -= f;
    dt -= f * 0.6;
  }
  state.acc += dt;
  while (state.acc >= STEP) {
    state.acc -= STEP;
    simStep(STEP);
    react();
  }
}
export function frame(ms) {
  requestAnimationFrame(frame);
  const dt = min(0.05, (ms - last) / 1000 || 0);
  last = ms;
  if (state.mode === 'play') {
    advance(dt);
    hud();
  }
  render(dt, ms / 1000);
}
