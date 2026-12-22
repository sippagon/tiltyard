import * as THREE from 'three';
import { state } from '../core/state.js';
import { hiss, place, thud, tone } from '../audio/sound.js';
import { $, clamp, hypot, max } from '../core/util.js';
import { RULES, STAGES, attacking, goal, lord, onObjective, ramZ, standing } from '../game/siege.js';

/* Team objectives on screen: the task, clock and progress at the top, a marker over the objective,
   and the sounds and messages when something happens to it. */

/* by map and side: the task of each stage, how to do it; what is said when a stage is won, and at the
   end if the attackers got no further than that stage, or all the way */
const TEXT = {
  castle: {
    attack: {
      task: ['Push the ram to the gate', 'Take the courtyard', 'Kill the lord'],
      how: [
        'Outnumber them beside the ram',
        'Outnumber them inside the ring',
        'He is by the throne in the great hall',
      ],
    },
    defend: {
      task: ['Stop the ram', 'Hold the courtyard', 'Protect your lord'],
      how: [
        'Match their numbers beside it and it stops',
        'Match their numbers inside the ring',
        'Keep them away from the throne',
      ],
    },
    won: ['The gate is down', 'The courtyard has fallen'],
    held: ['The gate held.', 'The courtyard held.', 'The lord lives and the castle stands.'],
    lost: 'The lord is dead and the castle has fallen.',
  },
  village: {
    attack: {
      task: ['Burn the barns', 'Take the bridge', 'Haul the gold away'],
      how: [
        'Outnumber them inside the ring at a barn',
        'Outnumber them inside the ring',
        'Outnumber them beside the wagon, back over the bridge',
      ],
    },
    defend: {
      task: ['Save the barns', 'Hold the bridge', 'Keep the gold'],
      how: [
        'Outnumber them at a barn to put the fire out',
        'Match their numbers inside the ring',
        'Outnumber them beside the wagon to pull it back',
      ],
    },
    won: ['The barns are burning', 'The bridge has fallen'],
    held: ['The barns were saved.', 'The bridge held.', 'The gold stays in the village.'],
    lost: 'The gold is gone and the barns are ash.',
  },
};
const text = () => TEXT[state.map.name];
const mine = () => (attacking(state.me) ? 'attack' : 'defend');

export const siegePanel = () =>
  '<div id="siege"><div class="top"><b class="task"></b><span class="clock"></span></div>' +
  '<div class="bar"><i></i></div><div class="low"><span class="pips">' +
  '<i></i>'.repeat(STAGES) +
  '</span><span class="how"></span></div></div>';

const set = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};
const at = new THREE.Vector3(),
  local = new THREE.Vector3();
/* a marker over the objective, kept on screen: at the edge, pointing the way, when it is out of view */
function drawGoal(S) {
  const el = $('goal'),
    kind = goal(),
    far = (q) => hypot(q.x - state.me.x, q.z - state.me.z),
    o =
      kind === 'lord'
        ? { x: lord().x, z: lord().z, y: 2.5 }
        : kind === 'ring'
          ? { ...state.map.ring, y: 1.2 }
          : kind === 'burn'
            ? { x: 0, z: 0, ...standing().sort((a, b) => far(a) - far(b))[0], y: 2 }
            : { x: 0, z: ramZ(), y: 3 },
    d = far(o);
  el.hidden = S.over || state.kit;
  if (el.hidden) return;
  at.set(o.x, o.y, o.z);
  local.copy(at).applyMatrix4(state.cam.matrixWorldInverse);
  const behind = local.z > -0.1;
  at.project(state.cam);
  let x = at.x,
    y = at.y;
  if (behind) {
    /* turn toward it: off to whichever side is shorter */
    x = local.x < 0 ? -1 : 1;
    y = 0;
  }
  const off = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.62;
  x = clamp(x, -0.9, 0.9);
  y = clamp(y, -0.5, 0.5);
  el.style.transform = `translate(${((x + 1) / 2) * innerWidth}px, ${((1 - y) / 2) * innerHeight}px) translate(-50%, -100%)`;
  el.classList.toggle('off', off);
  set(el.lastElementChild, `${Math.round(d)} m`);
}
export function siegeHud() {
  const S = state.siege,
    p = $('siege'),
    side = mine(),
    { task, how } = text()[side],
    kind = goal(),
    q = (c) => p.querySelector(c),
    left = Math.ceil(S.clock),
    here = !state.me.dead && S.gap <= 0 && onObjective(state.me);
  set(q('.task'), (S.gap > 0 ? 'Next: ' : '') + task[S.stage]);
  set(
    q('.clock'),
    S.over ? '' : S.overtime ? 'Overtime' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`,
  );
  q('.clock').classList.toggle('late', S.overtime || S.clock < 30);
  q('.bar i').style.width = clamp(S.prog, 0, 1) * 100 + '%';
  q('.bar').className =
    'bar' + (S.attack ? ' blue' : '') + (S.contest ? ' stuck' : '') + (here ? ' here' : '');
  [...q('.pips').children].forEach(
    (e, i) => (e.className = i < S.stage ? 'won' : i === S.stage ? 'now' : ''),
  );
  const [a, d] = S.holds,
    count =
      kind !== 'lord' && (a || d)
        ? `${side === 'attack' ? a : d} of yours, ${side === 'attack' ? d : a} of theirs`
        : '';
  set(
    q('.how'),
    S.gap > 0
      ? `Opens in ${Math.ceil(S.gap)}`
      : kind === 'burn' && (count || standing().length < state.map.fires.length)
        ? `${standing().length} of ${state.map.fires.length} barns left${S.contest ? '. Contested' : ''}${count ? '. ' + count : ''}`
        : S.contest && kind !== 'lord'
          ? `Contested: ${count}`
          : kind === 'ram' && ramZ() <= state.map.cart.to
            ? `At the gate: ${S.blows} of ${RULES.blows} blows${count ? '. ' + count : ''}`
            : count || how[S.stage],
  );
  drawGoal(S);
}

const horn = (notes) =>
  notes.forEach(([f, l], i) =>
    setTimeout(
      () => {
        state.att = 1;
        state.pan = 0;
        tone(f, f * 1.01, l, 0.2, 'sawtooth');
        tone(f * 1.5, f * 1.51, l, 0.08, 'triangle');
      },
      i ? 260 * i : 0,
    ),
  );
const shout = (text, sub) => {
  $('news').innerHTML = '';
  for (const [tag, t] of [
    ['b', text],
    ['span', sub],
  ]) {
    const e = document.createElement(tag);
    e.textContent = t;
    $('news').append(e);
  }
  $('news').classList.remove('on');
  void $('news').offsetWidth;
  $('news').classList.add('on');
};
/* what happened to the objectives since the last step */
export function siegeNews() {
  if (!state.said.length) return;
  const win = mine() === 'attack',
    { task, how } = text()[mine()];
  for (const e of state.said) {
    if (e.what === 'blow') {
      place(0, state.map.cart.to - 3);
      thud(1);
      hiss(500, 90, 0.5, 0.5);
      state.shake = max(state.shake, 1.2 * state.att);
      if (e.n === RULES.blows) hiss(1800, 200, 0.9, 0.7);
    } else if (e.what === 'burnt') {
      place(e.x, e.z);
      hiss(700, 120, 1.4, 0.6);
      thud(0.8);
      if (e.left) shout('A barn is lost', `${e.left} left`);
    } else if (e.what === 'won') {
      state.cheer = 1;
      horn(
        win
          ? [
              [196, 0.3],
              [262, 0.3],
              [330, 0.9],
            ]
          : [
              [196, 0.4],
              [165, 1],
            ],
      );
      shout(text().won[e.stage - 1], `Next: ${task[e.stage]}`);
    } else if (e.what === 'open') {
      horn([[220, 0.7]]);
      shout(task[e.stage], how[e.stage]);
    } else if (e.what === 'overtime') {
      for (let i = 0; i < 3; i++) setTimeout(() => ((state.att = 1), tone(880, 870, 0.7, 0.16)), i * 330);
      shout('Overtime', win ? 'Stay on the objective or it is lost' : 'Clear the objective to win');
    }
  }
  state.said.length = 0;
}
/* how it ended, from your side */
export const siegeEnd = () => {
  const won = state.matchOver > 0;
  return {
    title: won ? 'Victory' : 'Defeat',
    text: won === (mine() === 'attack') ? text().lost : text().held[state.siege.stage],
  };
};
