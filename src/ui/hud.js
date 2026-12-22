import { state } from '../core/state.js';
import { FOES } from '../combat/foes.js';
import { bearing } from '../combat/hits.js';
import { GOAL, WEAPONS, WIND } from '../combat/weapons.js';
import { T } from '../core/settings.js';
import { $, abs, clamp, hypot, max, wrap } from '../core/util.js';
import { blocked } from '../game/world.js';
import { keyName } from '../input/bindings.js';
import { drawLesson } from './feedback.js';
import { kitName, kitWaits } from './quickkit.js';
import { siegeHud, siegePanel } from './siegehud.js';

/* ---------- HUD ---------- */
let bars = [];
export function hudBuild() {
  const war = FOES[T.foe].battle;
  $('goal').hidden = true;
  $('news').classList.remove('on');
  $('banner').textContent = '';
  $('kills').textContent = '';
  $('them').innerHTML =
    (state.siege
      ? siegePanel()
      : war
        ? '<div id="teams"><b></b><small>first to ' + GOAL + '</small><b></b></div>'
        : '') +
    (war ? [0] : state.fighters.slice(1))
      .map(
        () =>
          '<div class="foe"><span></span><div class="bar hp"><i></i></div><div class="bar st"><i></i></div></div>',
      )
      .join('');
  bars = [...$('them').querySelectorAll('.foe')];
  drawLesson();
}
const PH = {
  windup: ['#ffcb45', 'Windup'],
  release: ['#ff5a4d', 'Swing'],
  recovery: ['#c9c2bb', 'Recovery'],
  block: ['#7cc4ff', 'Block'],
  flinch: ['#ff9a9a', 'Stunned'],
  kick: ['#ffcb45', 'Kick'],
  jab: ['#ffcb45', 'Jab'],
  feint: ['#c9c2bb', 'Cancelled'],
  bandage: ['#7ee08a', 'Bandaging'],
  swap: ['#c9c2bb', 'Switching'],
  pickup: ['#7ee08a', 'Picking up'],
  restock: ['#7ee08a', 'Refilling arrows'],
  aim: ['#ffcb45', 'Drawing back'],
  draw: ['#ffcb45', 'Drawing'],
  reload: ['#7ee08a', 'Reloading'],
};
export function hud() {
  const b = $('me').querySelectorAll('i');
  b[0].style.width = max(0, (state.me.hp / state.me.maxHp) * 100) + '%';
  b[1].style.width = (state.me.st / state.me.maxSt) * 100 + '%';
  const war = FOES[T.foe].battle;
  let aim = null;
  if (war) {
    if (state.siege) siegeHud();
    else {
      const t = $('teams').children;
      t[0].textContent = state.score[0];
      t[2].textContent = state.score[1];
    }
    let bs = 0.3;
    for (const f of state.fighters)
      if (f.team !== state.me.team && !f.dead) {
        const l = hypot(f.x - state.me.x, f.z - state.me.z),
          g = abs(wrap(bearing(state.me, f) - state.me.yaw));
        if (l < 22 && g + l * 0.004 < bs && !blocked(state.me.x, state.me.z, f.x, f.z)) {
          bs = g + l * 0.004;
          aim = f;
        }
      }
    bars[0].style.visibility = aim ? 'visible' : 'hidden';
    if (aim)
      bars[0].firstChild.textContent = `${aim.name} · ${aim.C.n} · ${aim.W.n}${aim.armless === null ? '' : ' · one arm'}`;
  }
  $('score').textContent =
    `${state.me.W.n}. ` +
    (war
      ? `Kills ${state.me.kills}, deaths ${state.me.deaths}`
      : FOES[T.foe].practice
        ? 'Training'
        : `Rounds ${state.rounds[0]} : ${state.rounds[1]}`);
  $('dir').style.opacity = state.dirT;
  $('dir').style.transform = `rotate(${state.dirA - 0}rad)`;
  bars.forEach((d, i) => {
    const f = war ? aim : state.fighters[i + 1];
    if (!f) return;
    if (!war) {
      const n = `${f.name} · ${f.C.n} · ${f.W.n}${f.armless === null ? '' : ' · one arm'}`;
      if (d.firstChild.textContent !== n) d.firstChild.textContent = n;
    }
    const x = d.querySelectorAll('i');
    x[0].style.width = max(0, (f.hp / f.maxHp) * 100) + '%';
    x[1].style.width = (f.st / f.maxSt) * 100 + '%';
  });
  const p = PH[state.me.state],
    P = $('phase'),
    u = P.querySelector('.fg');
  P.style.visibility = p ? 'visible' : 'hidden';
  if (p) {
    const a = state.me.atk,
      w = state.me.state === 'windup',
      bk = w && !a.go,
      rel = state.me.state === 'release',
      f = w
        ? state.me.t / state.me.dur
        : rel
          ? 1 - state.me.t / state.me.dur
          : state.me.state === 'block'
            ? 1
            : state.me.state === 'bandage' ||
                state.me.state === 'pickup' ||
                state.me.state === 'restock' ||
                state.me.state === 'aim' ||
                state.me.state === 'draw' ||
                state.me.state === 'reload'
              ? state.me.t / state.me.dur
              : 1 - clamp(state.me.t / (state.me.dur || 1), 0, 1);
    u.style.stroke = w ? (bk ? (a.heavy || a.sp ? '#ff9d2e' : '#fff') : '#ffcb45') : p[0];
    u.style.strokeDasharray = `${clamp(f, 0, 1) * 100} 100`;
    P.style.opacity = state.me.state === 'recovery' || state.me.state === 'block' ? 0.55 : 1;
    if (rel !== (hud.r || false)) {
      hud.r = rel;
      P.classList.toggle('hit', rel);
    }
    P.lastElementChild.textContent =
      a?.k && (w || rel)
        ? `${a.sp ? 'Special ' : a.run ? 'Sprint ' : a.heavy ? 'Heavy ' : ''}${a.counter ? 'Counter ' : a.mode === 'riposte' ? 'Riposte ' : ''}${w ? 'Windup' : 'Release'}`
        : state.me.state === 'aim' && state.me.t >= state.me.dur
          ? 'Release to throw'
          : state.me.state === 'draw' && state.me.t >= state.me.dur
            ? 'Let go to shoot'
            : p[1];
  }
  const sl = `${state.me.slots.map((w, i) => `<span class="${!state.me.has(i) ? 'out' : state.me.slot === i ? 'on' : ''}"><b>${keyName(state.BIND['slot' + (i + 1)][0] || '')}</b>${WEAPONS[w].n}${WEAPONS[w].ammo && !i ? ` ${state.me.ammo}${state.me.loaded || !WEAPONS[w].load ? '' : ', unloaded'}` : ''}</span>`).join('')}<span class="${state.me.bandages ? '' : 'out'}${state.me.heal > 0 || state.me.state === 'bandage' ? ' on' : ''}"><b>${keyName(state.BIND.bandage[0] || '')}</b>Bandage ${state.me.bandages}</span>${state.me.C.knives ? `<span class="${state.me.w === 'throwknife' ? 'on' : state.me.knives ? '' : 'out'}"><b>${keyName(state.BIND.knife[0] || '')}</b>Knives ${state.me.knives}</span>` : ''}`;
  if (sl !== hud.sl) {
    hud.sl = sl;
    $('slots').innerHTML = sl;
  }
  /* standing over your dropped weapon, or at a supply crate */
  const dr = state.me.dead || ['pickup', 'restock'].includes(state.me.state) ? null : state.me.reachable(),
    pk = dr
      ? `<b>${keyName(state.BIND.pickup[0] || '')}</b>${dr === 'crate' ? 'Refill arrows' : `Pick up ${WEAPONS[state.me.near().w].n.toLowerCase()}`}`
      : '';
  if (pk !== hud.pk) {
    hud.pk = pk;
    $('pickhint').innerHTML = pk;
    $('pickhint').hidden = !pk;
  }
  /* a loadout chosen but not carried yet */
  const nx = !state.kit && kitWaits() ? `Next: ${kitName()}` : '';
  if (nx !== hud.nx) {
    hud.nx = nx;
    $('nextkit').textContent = nx;
    $('nextkit').hidden = !nx;
  }
  /* bleeding out */
  const bl = state.me.dead ? null : state.me.bleed,
    bt = bl
      ? `<b>Bleeding out: ${Math.ceil(bl.t)}</b>${Math.ceil(WIND - bl.dealt)} more damage${state.me.bandages ? ' or a bandage' : ''} saves you`
      : '';
  if (bt !== hud.bt) {
    hud.bt = bt;
    $('bleed').innerHTML = bt;
    $('bleed').hidden = !bt;
  }
  $('hurt').style.opacity = max(state.hurt, state.me.hp < 35 && !state.me.dead ? 0.35 : 0);
}
