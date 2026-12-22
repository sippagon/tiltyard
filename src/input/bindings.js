import { state } from '../core/state.js';

/* ---------- Input ---------- */
/* bindings: every attack, its alt version and the utility moves can be put on any key or mouse button */
export const BDEF = {
  slash: ['M0'],
  altSlash: ['M3'],
  over: ['WD', 'KeyX'],
  altOver: ['M4'],
  stab: ['WU', 'KeyE'],
  altStab: ['M1'],
  alt: ['AltLeft', 'AltRight', 'KeyZ'],
  special: ['KeyQ'],
  jab: ['KeyR'],
  kick: ['KeyF'],
  cancel: ['KeyV'],
  crouch: ['ControlLeft', 'KeyC'],
  slot1: ['Digit1'],
  slot2: ['Digit2'],
  bandage: ['Digit3'],
  throw: ['KeyT'],
  knife: ['Digit4'],
  pickup: ['KeyG'],
  kit: ['KeyB'],
  view: ['KeyP'],
};
export const BN = [
  ['slash', 'Slash'],
  ['altSlash', 'Alt slash'],
  ['over', 'Overhead'],
  ['altOver', 'Alt overhead'],
  ['stab', 'Stab'],
  ['altStab', 'Alt stab'],
  ['alt', 'Alt (hold: flip any attack)'],
  ['special', 'Special'],
  ['jab', 'Jab'],
  ['kick', 'Kick'],
  ['cancel', 'Cancel (feint)'],
  ['crouch', 'Crouch and duck'],
  ['slot1', 'Main weapon'],
  ['slot2', 'Sidearm'],
  ['bandage', 'Bandage'],
  ['throw', 'Throw your weapon (hold to aim)'],
  ['knife', 'Throwing knife (hold to aim)'],
  ['pickup', 'Pick up your weapon, refill arrows'],
  ['kit', 'Change loadout during a fight'],
  ['view', 'First or third person'],
];
export const FIXED = ['M2', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight', 'Space', 'Escape'];
/* saved codes end up in the page as HTML, so only accept what KeyboardEvent.code and our mouse
   and wheel tokens can produce: short alphanumeric names such as KeyQ, Digit1, M3 or WU */
const isCode = (x) => typeof x === 'string' && /^[A-Za-z0-9]{1,32}$/.test(x);
state.BIND = JSON.parse(JSON.stringify(BDEF));
try {
  const b = JSON.parse(localStorage.getItem('tiltyard-keys') || 'null');
  if (b) for (const k in BDEF) if (Array.isArray(b[k])) state.BIND[k] = b[k].filter(isCode);
} catch (e) {}
export const saveKeys = () => {
  try {
    localStorage.setItem('tiltyard-keys', JSON.stringify(state.BIND));
  } catch (e) {}
};
export const actOf = (c) => {
  for (const k in state.BIND) if (state.BIND[k].includes(c)) return k;
  return null;
};
export const keyName = (c) =>
  ({
    M0: 'Left click',
    M1: 'Middle click',
    M2: 'Right click',
    M3: 'Mouse 4',
    M4: 'Mouse 5',
    WU: 'Wheel up',
    WD: 'Wheel down',
    AltLeft: 'Alt',
    AltRight: 'Right Alt',
    ControlLeft: 'Ctrl',
    ControlRight: 'Right Ctrl',
    ShiftLeft: 'Shift',
    Tab: 'Tab',
    Backquote: '`',
  })[c] || (/^M\d$/.test(c) ? 'Mouse ' + (+c[1] + 1) : c.replace(/^Key|^Digit|^Numpad/, ''));
