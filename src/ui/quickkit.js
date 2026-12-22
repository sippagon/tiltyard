import { state } from '../core/state.js';
import { FOES } from '../combat/foes.js';
import { CLASSES, CLASS_KEYS } from '../combat/classes.js';
import { CATS, WEAPONS } from '../combat/weapons.js';
import { T, save } from '../core/settings.js';
import { $ } from '../core/util.js';
import { rearm } from '../game/match.js';
import { actOf } from '../input/bindings.js';
import { freeMouse, grab } from '../input/input.js';

/* Changing class and weapons while you play: a panel over the fight, opened with one key and by
   dying in a team battle. The fight goes on behind it; you can walk and block but not attack.
   It writes the same settings as the Loadout screen (T.cls, T.weapon, T.second), which the match
   reads whenever you spawn, so a choice counts from your next life. state.kit is true while open. */

/* weapons grouped by kind: [heading, keys] */
export const groups = (keys) =>
  CATS.map(([c, name]) => [name, keys.filter((k) => WEAPONS[k].cat === c)]).filter(([, ks]) => ks.length);
/* keep the loadout to weapons the class can carry */
export const fitLoadout = () => {
  const C = CLASSES[T.cls];
  if (!C.main.includes(T.weapon)) T.weapon = C.def[0];
  if (!C.side.includes(T.second)) T.second = C.def[1];
};
/* what you chose is not what you carry yet */
export const kitWaits = () => {
  const m = state.me;
  return !!m && (m.cls !== T.cls || m.slots[0] !== T.weapon || m.slots[1] !== T.second);
};
const names = (cls, a, b) =>
  `${CLASSES[cls].n}, ${WEAPONS[a].n.toLowerCase()}, ${WEAPONS[b].n.toLowerCase()}`;
export const kitName = () => names(T.cls, T.weapon, T.second);

const button = (kind, key, text, on, title) =>
  `<button type="button" data-kind="${kind}" data-key="${key}" aria-pressed="${on}" title="${title}">${text}</button>`;
const column = (kind, title, keys, val) =>
  `<div><h3>${title}</h3>${groups(keys)
    .map(
      ([g, ks]) =>
        `<b class="grp">${g}</b>` +
        ks.map((k) => button(kind, k, WEAPONS[k].n, k === val, WEAPONS[k].t)).join(''),
    )
    .join('')}</div>`;
export function drawKit() {
  const p = $('kit'),
    list = p.querySelector('.lists'),
    top = list?.scrollTop || 0,
    at = document.activeElement?.dataset,
    was =
      at?.kind && p.contains(document.activeElement) ? `[data-kind="${at.kind}"][data-key="${at.key}"]` : '',
    C = CLASSES[T.cls],
    m = state.me,
    L = FOES[T.foe],
    when = L.practice ? 'when you close this' : L.battle ? 'when you respawn' : 'next round';
  p.innerHTML =
    `<h2>Change loadout</h2><p>${
      kitWaits()
        ? `<b>Next: ${kitName()}</b>. You change ${when}.`
        : `You carry this now. A change counts ${when}.`
    }<br>Now: ${names(m.cls, ...m.slots)}</p>` +
    `<div class="cls">${CLASS_KEYS.map((k, i) => button('cls', k, `<i>${i + 1}</i>${CLASSES[k].n}`, k === T.cls, CLASSES[k].t)).join('')}</div>` +
    `<div class="lists">${column('weapon', 'Main weapon', C.main, T.weapon)}${column('second', 'Sidearm', C.side, T.second)}</div>`;
  p.querySelector('.lists').scrollTop = top;
  if (was) p.querySelector(was)?.focus({ preventScroll: true });
}
function choose(kind, key) {
  T[kind] = key;
  if (kind === 'cls') fitLoadout();
  state.pvWant = T.weapon;
  save();
  drawKit();
}
export function openKit() {
  if (state.kit || state.mode !== 'play') return;
  const m = state.me;
  /* put down whatever was held: the release of that key or button will not reach the fight */
  state.held = null;
  m.hold = m.wantBlock = false;
  if (m.state === 'aim') m.feint();
  state.kit = true;
  drawKit();
  $('kit').hidden = false;
  freeMouse();
}
/* back: take the mouse again and fight on */
export function closeKit(back = true) {
  if (!state.kit) return;
  state.kit = false;
  $('kit').hidden = true;
  document.activeElement?.blur();
  /* nobody respawns in training, so there the change is made here */
  if (FOES[T.foe].practice && kitWaits()) rearm(state.me.x, state.me.z, state.me.yaw);
  if (back) grab();
}
/* a key pressed while the panel is open. Returns whether the panel used it */
export function kitKey(code) {
  if (code === 'Escape' || actOf(code) === 'kit') {
    closeKit();
    return true;
  }
  const n = /^Digit([1-4])$/.exec(code);
  if (n) {
    choose('cls', CLASS_KEYS[n[1] - 1]);
    return true;
  }
  const all = [...$('kit').querySelectorAll('.lists button')],
    i = all.indexOf(document.activeElement),
    go = (el) => {
      el?.focus();
      return true;
    };
  if (code === 'ArrowDown') return go(all[Math.min(all.length - 1, i + 1)]);
  if (code === 'ArrowUp') return go(all[Math.max(0, i - 1)]);
  if (code === 'ArrowLeft')
    return go(all.find((b) => b.dataset.kind === 'weapon' && b.ariaPressed === 'true'));
  if (code === 'ArrowRight')
    return go(all.find((b) => b.dataset.kind === 'second' && b.ariaPressed === 'true'));
  if (code === 'Enter' || code === 'NumpadEnter') {
    const b = document.activeElement;
    if ($('kit').contains(b) && b.dataset.kind) choose(b.dataset.kind, b.dataset.key);
    return true;
  }
  return false;
}

/* Wires up event listeners and builds this part of the page. Called once from main.js. */
export function initKit() {
  $('kit').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) choose(b.dataset.kind, b.dataset.key);
  });
}
