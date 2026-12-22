import { state } from '../core/state.js';
import { T, save } from '../core/settings.js';
import { $, abs, clamp } from '../core/util.js';
import { FOCUS } from '../render/renderer.js';
import { pause } from '../game/flow.js';
import { FIXED, actOf } from './bindings.js';
import { syncView } from '../ui/menu.js';
import { closeKit, kitKey, openKit } from '../ui/quickkit.js';

export const keys = {},
  mb = {};
let free = false,
  mvx = [];
const left = () => state.BIND.alt.some((c) => keys[c] || mb[c]);
/* direction by mouse movement: moving left swings from the right, moving right swings from the left */
const mouseSide = () => {
  const n = performance.now();
  mvx = mvx.filter((m) => n - m[0] < 140);
  const x = mvx.reduce((a, m) => a + m[1], 0);
  return abs(x) < 12 ? 0 : x < 0 ? 1 : -1;
};
export function hitKey(k, tok, alt) {
  if (state.me.dead) return;
  const st = state.me.state;
  let b =
    st === 'windup'
      ? state.me.atk.b || 1
      : st === 'block' || state.me.rip > 0 || st === 'release' || st === 'recovery'
        ? -1
        : 1;
  if (T.mdir && st !== 'windup') {
    const m = mouseSide();
    if (m) b = m;
  }
  state.me.nb = b;
  state.me.attack(k, b * (alt || left() ? -1 : 1));
  if (tok && tok[0] !== 'W') {
    state.held = tok;
    state.me.hold = true;
  }
}
function unhold(tok) {
  if (state.held === tok) {
    state.held = null;
    state.me.hold = false;
  }
}
export function press(c, down) {
  const a = actOf(c);
  if (!a) return false;
  if (a === 'crouch') {
    moves();
    return true;
  }
  if (!down) {
    unhold(c);
    if (a === 'throw' || a === 'knife') state.me.wantThrow = false;
    return true;
  }
  if (a === 'slot1' || a === 'slot2') state.me.swap(a === 'slot1' ? 0 : 1);
  else if (a === 'throw' || a === 'knife') {
    state.me.aim(a === 'knife');
    /* the wheel has no release: it throws as soon as the arm is back */
    if (c[0] === 'W') state.me.wantThrow = false;
  } else if (a === 'pickup') state.me.pickup();
  else if (a === 'kit') openKit();
  else if (a === 'bandage') state.me.bandage();
  else if (a === 'view') {
    T.view = T.view === 'tp' ? 'fp' : 'tp';
    save();
    syncView();
  } else if (a === 'slash' || a === 'over' || a === 'stab') hitKey(a, c);
  else if (a === 'altSlash') hitKey('slash', c, 1);
  else if (a === 'altOver') hitKey('over', c, 1);
  else if (a === 'altStab') hitKey('stab', c, 1);
  else if (a === 'special') state.me.special();
  else if (a === 'jab') state.me.jab();
  else if (a === 'kick') state.me.kick();
  else if (a === 'cancel') state.me.feint();
  return true;
}
export function moves() {
  state.me.mx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  state.me.mz = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
  state.me.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
  state.me.duck = state.BIND.crouch.some((c) => keys[c] || mb[c]);
}
export const view = $('view'),
  playing = () => state.mode === 'play';
let wheelT = 0;
/* Pointer lock keeps the mouse inside the game while you fight. Browsers can refuse a request (Chrome
   does for about a second after Esc releases the lock), so the fight waits, with a prompt, until the
   mouse is locked; the next click on the view tries again. Raw (unaccelerated) mouse input is asked
   for where the browser supports it, so the same hand movement always turns the same amount. */
const canLock = 'requestPointerLock' in Element.prototype;
let locked = false;
const lockHint = () => {
  $('lockhint').hidden = !(playing() && canLock && !locked && !state.kit);
};
/* true when the fight can run: the mouse is locked, the browser has no pointer lock at all, or the
   loadout panel is using the mouse */
export const mouseReady = () => locked || !canLock || state.kit;
/* let the mouse go on purpose. Losing it any other way pauses the game */
let letGo = false;
export function freeMouse() {
  lockHint();
  if (!document.pointerLockElement) return;
  letGo = true;
  document.exitPointerLock();
}
export function grab() {
  if (!canLock || document.pointerLockElement === view) return;
  const ask = (opts) => {
    try {
      return Promise.resolve(view.requestPointerLock(opts));
    } catch (e) {
      return Promise.reject(e);
    }
  };
  ask({ unadjustedMovement: true })
    .catch((e) => (e?.name === 'NotSupportedError' ? ask() : Promise.reject(e)))
    .catch(lockHint);
  lockHint();
}

/* Wires up event listeners and builds this part of the page. Called once from main.js. */
export function initInput() {
  addEventListener('keydown', (e) => {
    if (!playing()) return;
    if (e.code !== 'Escape' && !e.metaKey) e.preventDefault();
    /* holding a key down repeats it: only useful for moving through the panel's lists */
    if (e.repeat && !(state.kit && e.code.startsWith('Arrow'))) return;
    if (state.kit && kitKey(e.code)) return;
    keys[e.code] = true;
    moves();
    if (state.kit) {
      /* the panel is open: walk and dodge, nothing else */
      if (e.code === 'Space') state.me.dodge();
      return;
    }
    if (!FIXED.includes(e.code)) press(e.code, true);
    if (e.code === 'Space') state.me.dodge();
    if (e.code === 'Escape') pause();
  });
  /* Ctrl+W can't be blocked: during a match, ask the browser to confirm before leaving */
  addEventListener('beforeunload', (e) => {
    if (state.mode === 'play' || state.mode === 'pause') {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  addEventListener('keyup', (e) => {
    keys[e.code] = false;
    if (!playing()) return;
    e.preventDefault();
    moves();
    press(e.code, false);
  });
  view.addEventListener('mousedown', (e) => {
    if (!playing()) return;
    e.preventDefault();
    if (state.kit && e.button !== 2) {
      closeKit();
      return;
    }
    if (!mouseReady()) {
      /* this click only captures the mouse; it does not also swing */
      grab();
      return;
    }
    if (e.button === 2) {
      state.me.wantBlock = true;
      return;
    }
    const c = 'M' + e.button;
    mb[c] = true;
    press(c, true);
  });
  addEventListener('mouseup', (e) => {
    if (e.button > 2 && (playing() || state.capturing)) e.preventDefault();
    if (!state.me) return;
    const c = 'M' + e.button;
    mb[c] = false;
    if (e.button === 2) state.me.wantBlock = false;
    else if (playing()) press(c, false);
  });
  addEventListener('auxclick', (e) => {
    if (playing() || state.capturing) e.preventDefault();
  });
  addEventListener('contextmenu', (e) => {
    if (playing() || state.capturing) e.preventDefault();
  });
  addEventListener('mousemove', (e) => {
    if (!playing() || !mouseReady() || state.kit) return;
    /* slower while looking closer with a bow, as much as the picture is larger */
    const k = 0.0021 * T.sens * (state.me.wantBlock && state.me.W.bow ? FOCUS : 1);
    state.pend[0] -= clamp(e.movementX, -300, 300) * k;
    state.pend[1] -= clamp(e.movementY, -300, 300) * k;
    if (e.movementX && abs(e.movementX) < 250) mvx.push([performance.now(), e.movementX]);
    if (mvx.length > 60) mvx.shift();
  });
  addEventListener(
    'wheel',
    (e) => {
      if (!playing() || state.kit) return;
      e.preventDefault();
      const n = performance.now();
      if (n - wheelT < 140 || abs(e.deltaY) < 2) return;
      wheelT = n;
      press(e.deltaY > 0 ? 'WD' : 'WU', true);
    },
    {
      passive: false,
    },
  );
  document.addEventListener('pointerlockchange', () => {
    const l = !!document.pointerLockElement;
    if (locked && !l && playing() && !letGo) pause();
    /* the panel was closed again before the mouse was free: take it back */
    const again = !l && letGo && playing() && !state.kit;
    if (!l) letGo = false;
    locked = l;
    lockHint();
    if (again) grab();
  });
  document.addEventListener('pointerlockerror', lockHint);
  addEventListener('blur', () => {
    if (playing()) pause();
  });
}
