import * as THREE from 'three';
import { state } from '../core/state.js';
import { Brain } from '../ai/brain.js';
import { Fighter } from '../combat/fighter.js';
import { FOES } from '../combat/foes.js';
import { muster, stepSiege, wait } from './siege.js';
import { castleMap } from './maps/castle.js';
import { villageMap } from './maps/village.js';
import { stepThrown } from '../combat/throw.js';
import { GOAL, HP, WEAPONS } from '../combat/weapons.js';
import { CLASSES, CLASS_KEYS, classFor } from '../combat/classes.js';
import { T, save } from '../core/settings.js';
import { $, PI, clamp, hypot, max, rnd } from '../core/util.js';
import { over } from './flow.js';
import { moves } from '../input/input.js';
import { buildModels } from '../render/model.js';
import { yard } from '../render/scene.js';
import { hudBuild } from '../ui/hud.js';
import { closeKit } from '../ui/quickkit.js';

const WINS = 3;
/* ---------- Round state ---------- */
let ended = 0;
const spot = (team, i) => [
  (i - 2) * 2.2 + (rnd() - 0.5),
  team ? -state.ARENA + 2.5 : state.ARENA - 2.5,
  team ? PI : 0,
];
/* the same place, or the nearest free one beside it: nobody comes back on top of somebody */
const clear = (x, z, yaw) => {
  const free = (x) => state.fighters.every((f) => f.dead || hypot(f.x - x, f.z - z) > 0.9),
    side = [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4].find((d) => free(x + d)) || 0;
  return [x + side, z, yaw];
};
const RED = {
  col: '#a3182a',
  col2: '#f2ead6',
};
export function newMatch() {
  state.rounds = [0, 0];
  state.matchOver = 0;
  newRound();
}
export function newRound() {
  const L = FOES[T.foe];
  state.fighters = [];
  state.brains = [];
  state.events = [];
  state.arrows = [];
  state.drops = [];
  state.thrown = [];
  state.score = [0, 0];
  ended = 0;
  state.freeze = 0;
  state.pend = [0, 0];
  /* the ground: a map, or a round yard. Drawn again only when it is another one */
  const R = L.battle ? 21 : 14,
    look = () => (state.map ? state.map.name + state.map.attack : state.ARENA),
    was = look();
  state.map = L.siege ? (T.map === 'village' ? villageMap : castleMap)(T.side === 'attack' ? 0 : 1) : null;
  state.siege = null;
  state.ARENA = R;
  /* supply crates: a map says where; in the round battle one stands by the fence behind each side */
  state.crates = state.map
    ? state.map.walls
        .filter((w) => w.kind === 'crate')
        .map((w) => ({ x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2 }))
    : L.battle
      ? [1, -1].map((s) => ({ x: 0, z: s * (R + 0.5) }))
      : [];
  if (state.scene && was !== look()) yard();
  if (L.siege) muster();
  else if (L.battle) {
    /* each side fields every class: [class, weapon, skill] for the four allies after you, and the five
       foes. Tuned on computer-only battles so each side wins about half: gear decides it (blue
       used to win one in four, mostly for its throwing axe archer), so measure again after changing any */
    const gear = [
        ['knight', 'long', 'knight'],
        ['footman', 'halberd', 'squire'],
        ['vanguard', 'greatsword', 'knight'],
        ['archer', 'bow', 'squire'],
      ],
      foes = [
        ['knight', 'axe', 'knight'],
        ['footman', 'shield', 'squire'],
        ['vanguard', 'daneaxe', 'knight'],
        ['knight', 'long', 'knight'],
        ['archer', 'bow', 'squire'],
      ],
      A = ['Aldric', 'Bram', 'Cedric', 'Doran'],
      B = ['Edric', 'Fulk', 'Gareth', 'Hugh', 'Ivo'];
    const [x, z, yaw] = spot(0, 2);
    state.me = new Fighter({
      x,
      z,
      yaw,
      team: 0,
      w: T.weapon,
      slots: [T.weapon, T.second],
      cls: T.cls,
      name: 'You',
    });
    state.fighters.push(state.me);
    A.forEach((name, i) => add(name, 0, i < 2 ? i : i + 1, gear[i]));
    B.forEach((name, i) => add(name, 1, i, foes[i]));
    function add(name, team, i, [cls, w, lv]) {
      const [x, z, yaw] = spot(team, i),
        f = new Fighter({
          x,
          z,
          yaw,
          team,
          w,
          cls,
          name,
          slot: i,
          home: w,
          L: team
            ? {
                ...FOES[lv],
                col: L.col,
                col2: L.col2,
              }
            : {
                ...FOES[lv],
                ...RED,
              },
        });
      state.fighters.push(f);
      state.brains.push(new Brain(f, FOES[lv]));
    }
  } else {
    state.me = new Fighter({
      z: 3.4,
      team: 0,
      w: T.weapon,
      slots: [T.weapon, T.second],
      cls: T.cls,
      name: 'You',
    });
    state.fighters.push(state.me);
    for (let i = 0; i < (L.two ? 2 : 1); i++) {
      /* the opponent's class: random with any weapon (then a weapon of that class), else the class
         that carries the chosen weapon. Its level scales the class's health */
      const cls = L.practice
          ? 'knight'
          : T.foew === 'any'
            ? CLASS_KEYS[(rnd() * CLASS_KEYS.length) | 0]
            : classFor(T.foew),
        /* a bow only when it was asked for */
        list = CLASSES[cls].main.filter((k) => !WEAPONS[k].bow),
        w = L.practice ? 'long' : T.foew === 'any' ? list[(rnd() * list.length) | 0] : T.foew,
        hp = Math.round((CLASSES[cls].hp * L.hp) / HP),
        f = new Fighter({
          x: L.two ? (i ? 1.5 : -1.5) : 0,
          z: -3 - (WEAPONS[w].len - 1.16),
          yaw: PI,
          team: 1,
          w,
          cls,
          hp,
          maxHp: hp,
          name: L.n.replace('Two squires', i ? 'Second squire' : 'First squire'),
          L,
        });
      state.fighters.push(f);
      state.brains.push(new Brain(f, L));
    }
  }
  /* a duel with a bow in it starts further apart, or there would be time for one arrow */
  if (!L.battle && !L.practice && state.fighters.some((f) => f.W.bow))
    for (const f of state.fighters) f.z += f.team ? -5 : 5;
  /* the lessons are about fighting up close: an archer starts them with the sidearm out */
  if (L.practice && state.me.W.bow) {
    state.me.slot = 1;
    state.me.w = state.me.slots[1];
  }
  if (THREE && state.scene) buildModels();
  hudBuild();
  closeKit();
}
/* you, into the fight at a spot with the loadout you chose, class included */
export function rearm(x, z, yaw) {
  const f = state.me;
  f.cls = T.cls;
  f.maxHp = CLASSES[T.cls].hp;
  f.maxSt = CLASSES[T.cls].stamina;
  f.respawn(x, z, yaw, [T.weapon, T.second]);
  state.pend = [0, 0];
  moves();
  f.wantBlock = f.hold = false;
}
export function simStep(dt) {
  state.now += dt;
  if (!state.me.dead) {
    const cap = state.me.turnCap() * dt,
      d = clamp(state.pend[0], -cap, cap);
    state.me.yaw += d;
    state.pend[0] = state.me.state === 'release' ? clamp(state.pend[0] - d, -0.12, 0.12) : state.pend[0] - d;
    const e = clamp(state.pend[1], -cap, cap);
    state.me.pitch = clamp(state.me.pitch + e, -1.2, 1.1);
    state.pend[1] = state.me.state === 'release' ? clamp(state.pend[1] - e, -0.1, 0.1) : state.pend[1] - e;
  }
  const war = FOES[T.foe].battle;
  for (const b of state.brains) b.step(dt, war && ended ? null : b.pick(dt) || (war ? null : state.me));
  for (const f of state.fighters) f.step(dt);
  stepThrown(dt);
  apart();
  if (state.siege) {
    const won = ended ? null : stepSiege(dt, comeBack);
    if (won !== null) decided(won === 0);
    else if (state.me.dead && !ended) $('banner').textContent = `Back in ${Math.ceil(wait(state.me))}`;
    else if (ended && state.now > ended) over();
    return;
  }
  if (war) {
    for (const f of state.fighters)
      if (f.dead && !ended && state.now > f.back)
        comeBack(f, ...clear(...spot(f.team, f === state.me ? 2 : f.slot)));
    if (state.me.dead && !ended) $('banner').textContent = `Back in ${Math.ceil(state.me.back - state.now)}`;
    if (!ended && max(...state.score) >= GOAL) decided(state.score[0] >= GOAL);
    else if (ended && state.now > ended) over();
    return;
  }
  if (FOES[T.foe].practice)
    for (const f of state.fighters)
      if (f.hp < 50) {
        f.hp = f.maxHp;
      }
  if (!ended) {
    if (state.me.dead) finish(false);
    else if (state.fighters.every((f) => f === state.me || f.dead)) finish(true);
  } else if (state.now > ended) {
    if (state.matchOver) over();
    else {
      newRound();
      $('banner').textContent = 'Round ' + (state.rounds[0] + state.rounds[1] + 1);
      setTimeout(() => {
        if (!ended && /^Round/.test($('banner').textContent)) $('banner').textContent = '';
      }, 1300);
    }
  }
}
/* a fallen fighter back into a team fight */
function comeBack(f, x, z, yaw) {
  if (f !== state.me) return f.respawn(x, z, yaw, [f.home, 'short']);
  rearm(x, z, yaw);
  $('banner').textContent = '';
  closeKit();
}
/* a team fight is decided */
function decided(red) {
  red ? T.wins++ : T.losses++;
  save();
  ended = state.now + 3.5;
  state.matchOver = red ? 1 : -1;
  state.cheer = 1;
  $('banner').textContent = state.siege ? (red ? 'Victory' : 'Defeat') : red ? 'Red wins' : 'Blue wins';
}
/* nobody stands inside anybody else */
function apart() {
  for (let i = 0; i < state.fighters.length; i++)
    for (let j = i + 1; j < state.fighters.length; j++) {
      const a = state.fighters[i],
        b = state.fighters[j];
      if (a.dead || b.dead) continue;
      let dx = b.x - a.x,
        dz = b.z - a.z,
        l = hypot(dx, dz) || 0.01,
        o = 0.85 - l;
      if (o > 0) {
        dx *= o / l / 2;
        dz *= o / l / 2;
        a.x -= dx;
        a.z -= dz;
        b.x += dx;
        b.z += dz;
      }
    }
}
/* duels and outnumbered fights: first to WINS rounds takes the match */
function finish(w) {
  state.rounds[w ? 0 : 1]++;
  const done = max(...state.rounds) >= WINS;
  ended = state.now + (done ? 2.4 : 3);
  if (done) {
    state.matchOver = w ? 1 : -1;
    w ? T.wins++ : T.losses++;
    save();
  }
  $('banner').textContent =
    (w ? 'Victory' : 'You fall') + (FOES[T.foe].practice ? '' : `  ${state.rounds[0]} : ${state.rounds[1]}`);
}
