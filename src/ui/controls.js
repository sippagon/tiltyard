import { state } from '../core/state.js';
import { T, save } from '../core/settings.js';
import { $ } from '../core/util.js';
import { BDEF, BN, FIXED, actOf, keyName, saveKeys } from '../input/bindings.js';

/* rebinding: click a control in the menu, then press a key, mouse button or wheel */
let swallow = false;
export function drawBinds(msg = '') {
  $('binds').innerHTML =
    BN.map(
      ([k, n]) =>
        `<span>${n}</span><button data-a="${k}" class="${state.capturing === k ? 'wait' : state.BIND[k].length ? '' : 'none'}">${state.capturing === k ? 'Press a key or mouse button…' : state.BIND[k].length ? state.BIND[k].map(keyName).join(' or ') : 'Not set'}</button>`,
    ).join('') + `<div id="bindmsg">${msg}</div>`;
  $('mdirb').textContent = 'Swing side from mouse movement: ' + (T.mdir ? 'on' : 'off');
}
function setBind(c) {
  const a = state.capturing;
  state.capturing = null;
  if (c === null) return drawBinds();
  if (FIXED.includes(c)) return drawBinds(keyName(c) + ' is kept for movement, blocking or the menu');
  const was = actOf(c);
  for (const k in state.BIND) state.BIND[k] = state.BIND[k].filter((x) => x !== c);
  state.BIND[a] = [c];
  saveKeys();
  drawBinds(was && was !== a ? `${keyName(c)} moved from ${BN.find((b) => b[0] === was)[1]}` : '');
}

/* Wires up event listeners and builds this part of the page. Called once from main.js. */
export function initControls() {
  $('binds').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || swallow) return;
    state.capturing = b.dataset.a;
    drawBinds();
  });
  addEventListener(
    'keydown',
    (e) => {
      if (!state.capturing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setBind(e.code === 'Escape' ? null : e.code);
    },
    true,
  );
  addEventListener(
    'mousedown',
    (e) => {
      if (!state.capturing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      swallow = true;
      setTimeout(() => (swallow = false), 300);
      setBind('M' + e.button);
    },
    true,
  );
  addEventListener(
    'wheel',
    (e) => {
      if (!state.capturing) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setBind(e.deltaY > 0 ? 'WD' : 'WU');
    },
    {
      capture: true,
      passive: false,
    },
  );
  $('keyreset').onclick = () => {
    state.BIND = JSON.parse(JSON.stringify(BDEF));
    saveKeys();
    state.capturing = null;
    drawBinds('Controls reset');
  };
  $('mdirb').onclick = () => {
    T.mdir = !T.mdir;
    save();
    drawBinds();
  };
}
