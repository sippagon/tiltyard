/* styles, in cascade order. Fonts are self-hosted (Latin subset, only the weights in use) */
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya-sans/latin-800.css';
import '@fontsource/grenze-gotisch/latin-700.css';
import './styles/base.css';
import './styles/menu.css';
import './styles/hud.css';
import { state } from './core/state.js';
import { Brain } from './ai/brain.js';
import { Fighter } from './combat/fighter.js';
import { FOES } from './combat/foes.js';
import { K, WEAPONS } from './combat/weapons.js';
import { T } from './core/settings.js';
import { $, reseed } from './core/util.js';
import { over, play } from './game/flow.js';
import { advance, frame } from './game/loop.js';
import { newMatch, newRound, simStep } from './game/match.js';
import { hitKey, initInput, press } from './input/input.js';
import { render } from './render/renderer.js';
import { init3D, yard } from './render/scene.js';
import { initKit } from './ui/quickkit.js';
import { initControls } from './ui/controls.js';
import { hud } from './ui/hud.js';
import { initMenu, show } from './ui/menu.js';

/* Entry point. Importing the modules above defines everything; the calls below run the page's
   one-time setup in the same order as the original single-file build. */

initInput();
initControls();
initMenu();
initKit();

const VERSION = '0.0.2 Alpha';
/* start the 3D view, then the frame loop. window.__hold keeps the loop stopped (used by tests) */
try {
  init3D();
  yard();
  newMatch();
  if (!window.__hold) requestAnimationFrame(frame);
} catch (e) {
  console.error(e);
  $('sub').textContent =
    'The 3D view could not start. Check that your browser has hardware acceleration turned on, then reload.';
  for (const b of $('menu').querySelectorAll('button')) b.disabled = true;
}
/* debugging and test hook */
window.tiltyard = {
  VERSION,
  Fighter,
  Brain,
  FOES,
  T,
  K,
  step: simStep,
  advance,
  render,
  hud,
  newRound,
  newMatch,
  play,
  show,
  over,
  get rounds() {
    return state.rounds;
  },
  get mode() {
    return state.mode;
  },
  get me() {
    return state.me;
  },
  get foes() {
    return state.fighters.slice(1);
  },
  get events() {
    return state.events;
  },
  get all() {
    return state.fighters;
  },
  get score() {
    return state.score;
  },
  get arrows() {
    return state.arrows;
  },
  WEAPONS,
  clear() {
    state.events = [];
  },
  turn(x, y = 0) {
    state.pend[0] += x;
    state.pend[1] += y;
  },
  hitKey,
  press,
  get BIND() {
    return state.BIND;
  },
  setMode(m) {
    state.mode = m;
  },
  setLesson(n) {
    state.lesson = n;
  },
  /* make fights repeatable: seeds the fight and effects random numbers */
  seed: reseed,
  get now() {
    return state.now;
  },
};
