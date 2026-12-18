import { state } from '../core/state.js';
import { calm, min } from '../core/util.js';
import { simStep } from './match.js';
import { render } from '../render/renderer.js';
import { react } from '../ui/feedback.js';
import { hud } from '../ui/hud.js';
import { mouseReady } from '../input/input.js';
import { STEP, snapshot, withInterpolation } from '../render/interp.js';
import { watchFrame } from '../render/post.js';
import { say } from '../ui/feedback.js';
const LEVEL_NAME = { medium: 'Medium', low: 'Low' };

/* ---------- Frame ---------- */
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
    snapshot();
    simStep(STEP);
    react();
  }
}
export function frame(ms) {
  requestAnimationFrame(frame);
  const real = (ms - last) / 1000 || 0,
    dt = min(0.05, real);
  last = ms;
  const lowered = watchFrame(real, state.mode === 'play' && mouseReady());
  if (lowered) say(`Graphics lowered to ${LEVEL_NAME[lowered]} for smoother play`, '#ffcb45');
  if (state.mode === 'play') {
    /* the fight holds still while the mouse is not captured, so you never fight without aim */
    if (mouseReady()) advance(dt);
    hud();
  }
  /* draw part-way between the last two fight steps, so every frame moves evenly */
  const live = state.mode === 'play' || state.mode === 'pause';
  withInterpolation(live ? state.acc / STEP : 1, state.mode === 'play', () => render(dt, ms / 1000));
}
