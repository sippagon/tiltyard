import { state } from '../core/state.js';
import { audio } from '../audio/sound.js';
import { FOES } from '../combat/foes.js';
import { WEAPONS } from '../combat/weapons.js';
import { T } from '../core/settings.js';
import { $ } from '../core/util.js';
import { newMatch } from './match.js';
import { grab, keys, mb, moves, view } from '../input/input.js';
import { modeName, show } from '../ui/menu.js';
import { closeKit } from '../ui/quickkit.js';

export function play(fresh) {
  audio();
  state.capturing = null;
  for (const k in mb) mb[k] = false;
  if (fresh) newMatch();
  state.mode = 'play';
  state.acc = 0;
  for (const k in keys) keys[k] = false;
  state.held = null;
  state.me.hold = state.me.wantBlock = false;
  /* a throw held when the game paused is called off: its key may have been let go meanwhile */
  if (state.me.state === 'aim') state.me.feint();
  moves();
  $('menu').hidden = true;
  $('hud').hidden = false;
  document.activeElement?.blur();
  grab();
}
export function pause() {
  if (state.mode !== 'play') return;
  closeKit(false);
  state.mode = 'pause';
  view.style.cursor = '';
  document.exitPointerLock?.();
  $('menu').hidden = false;
  $('psub').textContent = FOES[T.foe].battle
    ? `Team battle. Red ${state.score[0]}, blue ${state.score[1]}`
    : FOES[T.foe].practice
      ? 'Training'
      : `${modeName()}. Rounds ${state.rounds[0]} : ${state.rounds[1]}`;
  show('pause', true);
}
export function over() {
  closeKit(false);
  state.mode = 'over';
  view.style.cursor = '';
  document.exitPointerLock?.();
  $('hud').hidden = true;
  $('menu').hidden = false;
  const w = state.matchOver > 0,
    war = FOES[T.foe].battle;
  $('overt').textContent = war ? (w ? 'Red wins' : 'Blue wins') : w ? 'Victory' : 'Defeat';
  $('overs').textContent = war
    ? `${state.score[0]} to ${state.score[1]} kills. You: ${state.me.kills} kills, ${state.me.deaths} deaths.`
    : `${modeName()}, rounds ${state.rounds[0]} : ${state.rounds[1]}. Matches won ${T.wins}, lost ${T.losses}.`;
  const b = $('board');
  b.hidden = !war;
  if (war) {
    b.innerHTML =
      '<tr><th>Fighter</th><th>Weapon</th><th>Kills</th><th>Deaths</th></tr>' +
      [...state.fighters]
        .sort((a, c) => c.kills - a.kills || a.deaths - c.deaths)
        .map(
          (f) =>
            `<tr class="t${f.team}${f === state.me ? ' me' : ''}"><td>${f.name}</td><td>${WEAPONS[f.slots[0]].n}</td><td>${f.kills}</td><td>${f.deaths}</td></tr>`,
        )
        .join('');
  }
  show('over', true);
}
