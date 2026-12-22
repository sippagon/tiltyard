import { state } from '../core/state.js';
import { QUALITY } from '../render/post.js';
import { FOES } from '../combat/foes.js';
import { MAIN, SECOND, WEAPONS } from '../combat/weapons.js';
import { CLASSES, CLASS_KEYS } from '../combat/classes.js';
import { SLIDERS, T, VSL, save } from '../core/settings.js';
import { $ } from '../core/util.js';
import { play } from '../game/flow.js';
import { newMatch } from '../game/match.js';
import { keyName } from '../input/bindings.js';
import { drawBinds } from './controls.js';
import { fitLoadout, groups } from './quickkit.js';

/* ---------- Menu ---------- */
const GORE = [
  ['full', 'Full', 'Blood, and killing blows can sever heads and limbs'],
  ['blood', 'Blood only', 'Nobody comes apart'],
  ['off', 'Off', 'No blood at all'],
];
const MODES = [
  ['duel', 'Duel', 'One opponent. First to 3 rounds'],
  ['pair', 'Outnumbered', 'Two squires at once. First to 3 rounds'],
  ['siege', 'Team objective', '8 v 8. Attack or defend over three objectives'],
  ['battle', 'Team battle', '5 v 5 with respawns. First team to 30 kills'],
  ['practice', 'Training', 'A partner teaches one move at a time'],
];
export const MAPS = [
  ['castle', 'Castle siege', 'Ram the gate, take the courtyard, kill the lord'],
  ['village', 'Village raid', 'Burn the barns, take the bridge, haul off the gold'],
];
const SIDES = [
  ['attack', 'Attack', 'Win all three objectives before time runs out'],
  ['defend', 'Defend', 'Hold them off until time runs out'],
];
export const modeOf = () => (['siege', 'battle', 'pair', 'practice'].includes(T.foe) ? T.foe : 'duel'),
  modeName = () => MODES.find((m) => m[0] === modeOf())[1];
let home = 'main';
export function show(n, root) {
  if (root) home = n;
  state.screen = n;
  for (const x of $('menu').querySelectorAll('section')) x.hidden = x.dataset.s !== n;
  $('menu').scrollTop = 0;
  if (n === 'main')
    $('record').textContent = T.wins + T.losses ? `Matches won ${T.wins}, lost ${T.losses}` : '';
  $('kitname').textContent =
    `${CLASSES[T.cls].n}: ${WEAPONS[T.weapon].n.toLowerCase()} and ${WEAPONS[T.second].n.toLowerCase()}`;
  if (n === 'play')
    $('kitnote').textContent =
      `You fight as a ${CLASSES[T.cls].n.toLowerCase()}, with the ${WEAPONS[T.weapon].n.toLowerCase()} and a ${WEAPONS[T.second].n.toLowerCase()}.`;
  if (n === 'loadout') {
    /* it may have been changed from the panel in the fight */
    classRadios();
    loadoutLists();
    kitNote();
    state.pvWant = T.weapon;
  }
  if (n === 'controls') drawBinds();
  if (n === 'settings') syncView();
  const f = $('menu').querySelector(`section[data-s="${n}"] h1`);
  if (f && n !== 'main') {
    f.tabIndex = -1;
    f.focus({
      preventScroll: true,
    });
  }
}
const radio = (id, name, list, val) => {
  $(id).innerHTML = list
    .map(
      ([k, n, t]) =>
        `<label><input type="radio" name="${name}" value="${k}" id="${name}-${k}"${k === val ? ' checked' : ''}><span><b>${n}</b><span>${t}</span></span></label>`,
    )
    .join('');
};
/* weapons under a heading for each kind */
const weaponRadios = (id, name, keys, val) => {
  $(id).innerHTML = groups(keys)
    .map(
      ([g, ks]) =>
        `<b class="grp">${g}</b>` +
        ks
          .map(
            (k) =>
              `<label><input type="radio" name="${name}" value="${k}" id="${name}-${k}"${k === val ? ' checked' : ''}><span><b>${WEAPONS[k].n}</b><span>${WEAPONS[k].t}</span></span></label>`,
          )
          .join(''),
    )
    .join('');
};
/* the class picker */
const classRadios = () =>
  radio(
    'classes',
    'cls',
    CLASS_KEYS.map((k) => {
      const C = CLASSES[k];
      return [
        k,
        C.n,
        `${C.t}. ${C.hp} health, ${C.stamina} stamina, ${C.speed < 100 ? 'slow' : C.speed > 100 ? 'fast' : 'medium pace'}`,
      ];
    }),
    T.cls,
  );
const loadoutLists = () => {
  weaponRadios('arms', 'arm', CLASSES[T.cls].main, T.weapon);
  weaponRadios('second', 'sec', CLASSES[T.cls].side, T.second);
};
const modeUI = () => {
  const m = modeOf();
  $('duelopts').hidden = m !== 'duel';
  $('battleopts').hidden = m !== 'battle' && m !== 'siege';
  $('siegeopts').hidden = m !== 'siege';
};
const backdrop = () => {
  if (state.mode === 'menu') {
    state.lesson = 0;
    newMatch();
    $('hud').hidden = true;
  }
};
const kitNote = () => {
  $('loadnote').textContent =
    state.mode === 'menu'
      ? 'Your main weapon is in slot 1 and your sidearm in slot 2. You also carry one bandage each life.'
      : 'You will carry the new weapons when you next spawn.';
};
const fmt = (v, k) =>
  k === 'hold'
    ? `${v > 0 ? '+' : ''}${Math.round(v * 1000)} ms`
    : k === 'fov'
      ? Math.round(v) + '°'
      : k === 'camd'
        ? v.toFixed(1) + ' m'
        : Math.round(v * 100) + '%';
const sliders = (id, list) => {
  $(id).innerHTML = list
    .map(
      ([k, n, a, b, st = 0.05]) =>
        `<label for="t-${k}"><span>${n}</span><output id="o-${k}"></output><input type="range" id="t-${k}" min="${a}" max="${b}" step="${st}"></label>`,
    )
    .join('');
  $(id).addEventListener('input', (e) => {
    const k = e.target.id.slice(2);
    T[k] = +e.target.value;
    $('o-' + k).textContent = fmt(T[k], k);
    save();
  });
};
const sync = () => {
  [...SLIDERS, ...VSL].forEach(([k]) => {
    $('t-' + k).value = T[k];
    $('o-' + k).textContent = fmt(T[k], k);
  });
  $('soundb').textContent = 'Sound: ' + (T.sound ? 'on' : 'off');
};
export function syncView() {
  $('view-' + T.view).checked = true;
  $('viewkey').textContent = `Press ${keyName(state.BIND.view[0] || 'P')} during a fight to switch.`;
}
const toMain = () => {
  state.mode = 'menu';
  $('hud').hidden = true;
  newMatch();
  show('main', true);
};

/* Wires up event listeners and builds this part of the page. Called once from main.js. */
export function initMenu() {
  $('menu').addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    const g = b.dataset.go;
    show(g === 'back' ? home : g);
  });
  addEventListener('keydown', (e) => {
    if (
      e.code === 'Escape' &&
      !state.capturing &&
      (state.mode === 'menu' || state.mode === 'pause') &&
      state.screen !== home
    ) {
      e.preventDefault();
      show(home);
    }
  });
  if (!Object.hasOwn(FOES, T.foe)) T.foe = 'battle';
  if (!['squire', 'knight', 'champion'].includes(T.lvl)) T.lvl = 'knight';
  if (!CLASS_KEYS.includes(T.cls)) T.cls = 'knight';
  if (!MAIN.includes(T.weapon)) T.weapon = 'long';
  if (!SECOND.includes(T.second)) T.second = 'short';
  fitLoadout();
  classRadios();
  if (!['fp', 'tp'].includes(T.view)) T.view = 'fp';
  if (!QUALITY.some(([k]) => k === T.gfx)) T.gfx = 'auto';
  radio('gfx', 'gfx', QUALITY, T.gfx);
  radio('gore', 'gore', GORE, T.gore);
  radio('modes', 'mode', MODES, modeOf());
  radio('maps', 'map', MAPS, T.map);
  radio('sides', 'side', SIDES, T.side);
  radio(
    'foes',
    'foe',
    ['squire', 'knight', 'champion'].map((k) => [k, FOES[k].n, FOES[k].t]),
    T.lvl,
  );
  loadoutLists();
  modeUI();
  $('ff').checked = T.ff;
  $('foew').innerHTML =
    '<option value="any">Any weapon</option>' +
    groups(MAIN)
      .map(
        ([g, ks]) =>
          `<optgroup label="${g}">${ks.map((k) => `<option value="${k}">${WEAPONS[k].n}</option>`).join('')}</optgroup>`,
      )
      .join('');
  if (!WEAPONS[T.foew] || !MAIN.includes(T.foew)) T.foew = 'any';
  $('foew').value = T.foew;
  $('modes').addEventListener('change', (e) => {
    T.foe = e.target.value === 'duel' ? T.lvl : e.target.value;
    save();
    modeUI();
    backdrop();
  });
  $('maps').addEventListener('change', (e) => {
    T.map = e.target.value;
    save();
    backdrop();
  });
  $('sides').addEventListener('change', (e) => {
    T.side = e.target.value;
    save();
    backdrop();
  });
  $('foes').addEventListener('change', (e) => {
    T.lvl = e.target.value;
    T.foe = T.lvl;
    save();
    backdrop();
  });
  $('foew').addEventListener('change', (e) => {
    T.foew = e.target.value;
    save();
    backdrop();
  });
  $('ff').addEventListener('change', (e) => {
    T.ff = e.target.checked;
    save();
  });
  $('classes').addEventListener('change', (e) => {
    T.cls = e.target.value;
    fitLoadout();
    loadoutLists();
    state.pvWant = T.weapon;
    save();
    kitNote();
    backdrop();
  });
  $('arms').addEventListener('change', (e) => {
    T.weapon = e.target.value;
    state.pvWant = T.weapon;
    save();
    kitNote();
    backdrop();
  });
  $('second').addEventListener('change', (e) => {
    T.second = e.target.value;
    state.pvWant = T.second;
    save();
    kitNote();
  });
  $('nums').tBodies[0].innerHTML = MAIN.map((k) => WEAPONS[k])
    .filter((w) => !w.bow)
    .map(
      (w) =>
        `<tr><td>${w.n}</td>${w.slash
          .slice(0, 3)
          .map((v) => `<td>${Math.round(v * 1000)}</td>`)
          .join(
            '',
          )}<td>${w.slash[3]}, ${w.over[3]}, ${w.stab[3]}, ${w.sp[3]}</td><td>${w.throw}</td><td>${Math.round(w.rg)}</td></tr>`,
    )
    .join('');
  sliders('tune', SLIDERS);
  sliders('vtune', VSL);
  sync();
  $('views').addEventListener('change', (e) => {
    T.view = e.target.value;
    save();
  });
  $('gore').addEventListener('change', (e) => {
    T.gore = e.target.value;
    save();
  });
  $('gfx').addEventListener('change', (e) => {
    T.gfx = e.target.value;
    save();
  });
  $('reset').onclick = () => {
    SLIDERS.forEach(([k]) => (T[k] = k === 'hold' ? 0 : 1));
    sync();
    save();
  };
  $('soundb').onclick = () => {
    T.sound = !T.sound;
    sync();
    save();
  };
  $('fight').onclick = () => play(true);
  $('resume').onclick = () => play(false);
  $('restart').onclick = () => play(true);
  $('rematch').onclick = () => play(true);
  $('quit').onclick = toMain;
  $('tomain').onclick = toMain;
  show('main', true);
  $('touch').hidden = !matchMedia('(hover:none) and (pointer:coarse)').matches;
}
