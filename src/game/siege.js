import { state } from '../core/state.js';
import { Fighter } from '../combat/fighter.js';
import { FOES } from '../combat/foes.js';
import { Brain } from '../ai/brain.js';
import { T } from '../core/settings.js';
import { PI, clamp, hypot, max, min, rnd } from '../core/util.js';
import { WEAPONS } from '../combat/weapons.js';

/* Team objectives: attackers win three stages in a row, or the defenders win when the clock runs out.
   Modelled on Chivalry 2's Team Objective; its timings are not published, so every number here is
   ours, tuned on computer-only matches. A map (game/maps) names its goal for each stage:

     ram   push the ram to the gate and break it         ring  hold a ring on the ground
     lord  kill the lord                                 burn  set every barn alight
     haul  haul the wagon away; defenders haul it back

   state.siege holds the match: attack is the attacking team, stage 0 to 2, prog 0 to 1 within it,
   clock in seconds, gap the pause before a stage opens, holds how many of each side are on the
   objective [attackers, defenders]. It is stepped by the fight, so it uses rnd only and tells the
   rest of the game what happened through state.said (read by ui/siegehud.js). */

export const STAGES = 3;
export const RULES = {
  /* by map. clock: seconds each stage adds. wave: seconds between respawns, for [attackers, defenders]
     in each stage; defenders come back close to what they defend, so they wait longer */
  castle: {
    clock: [220, 180, 150],
    wave: [
      [7, 14],
      [7, 10],
      [8, 9],
    ],
  },
  village: {
    clock: [215, 105, 105],
    wave: [
      [7, 11],
      [8, 8],
      [8, 8],
    ],
  },
  /* the pause before a stage opens */
  gap: 5,
  /* the ram and the wagon: metres a second for one, two and three or more attackers over the defenders' number,
     how near counts, and blows to break the gate with the seconds between them */
  push: [0.85, 1.15, 1.45],
  near: 2.5,
  blows: 4,
  blow: 3,
  /* how fast the defenders alone haul the wagon back */
  pull: 0.7,
  /* the barns: seconds for one attacker more than the defenders to set one alight, and for the
     defenders to put it out again. Once well alight it stays so */
  light: 14,
  douse: 20,
  /* the courtyard: seconds to take it with one more than the defenders, and for them to win it back */
  capture: 30,
  drain: 60,
  /* the lord's health, and how near him counts as on the objective */
  lord: 600,
  around: 6,
  /* overtime ends when no attacker has been on the objective for this long */
  linger: 3,
};

const ALLIES = ['Aldric', 'Bram', 'Cedric', 'Doran', 'Osric', 'Leofric', 'Wystan'],
  ENEMIES = ['Edric', 'Fulk', 'Gareth', 'Hugh', 'Ivo', 'Jocelyn', 'Kenric', 'Lambert'],
  /* two of every class a side; your allies are all but the first */
  GEAR = [
    ['knight', 'long'],
    ['footman', 'halberd'],
    ['vanguard', 'greatsword'],
    ['archer', 'javelin'],
    ['knight', 'axe'],
    ['footman', 'shield'],
    ['vanguard', 'daneaxe'],
    ['archer', 'bow'],
  ],
  RED = { col: '#a3182a', col2: '#f2ead6' };

const rules = () => RULES[state.map.name];
/* what the stage being played asks for */
export const goal = () => state.map.goals[state.siege.stage];
const every = (team) => rules().wave[state.siege?.stage ?? 0][(T.side === 'attack' ? 0 : 1) === team ? 0 : 1];
const ram = () => state.map.walls.find((w) => w.ram);
/* the middle of the ram or the wagon */
export const ramZ = () => ram().z0 + state.map.cart.l;
/* how far along it is, 0 to 1 */
export const along = () => (state.map.cart.from - ramZ()) / (state.map.cart.from - state.map.cart.to);
export const standing = () => state.map.fires.filter((q) => q.f < 1);
export const lord = () => state.fighters.find((f) => f.lord);
export const attacking = (f) => f.team === state.siege.attack;

/* where a fighter comes in at this stage: [x, z, yaw] */
function spawn(f) {
  const S = state.siege,
    a = attacking(f),
    l = state.map.spawns[a ? 'attack' : 'defend'][S.stage],
    [x, z] = l[f.slot % l.length];
  return [x + (rnd() - 0.5) * 0.6, z, a ? 0 : PI];
}
/* both sides and the lord, into state.fighters and state.brains. You are first in the red team */
export function muster() {
  const S = (state.siege = {
      attack: T.side === 'attack' ? 0 : 1,
      stage: 0,
      prog: 0,
      blows: 0,
      clock: rules().clock[0],
      gap: 0,
      empty: 0,
      over: false,
      overtime: false,
      contest: false,
      holds: [0, 0],
      wave: [0, 1].map((t) => state.now + every(t)),
    }),
    L = FOES.siege;
  state.said = [];
  state.map.stage = 0;
  state.me = new Fighter({
    team: 0,
    slot: 0,
    w: T.weapon,
    slots: [T.weapon, T.second],
    cls: T.cls,
    name: 'You',
    held: 0,
  });
  state.fighters.push(state.me);
  const add = (name, team, slot, [cls, w], more) => {
    const lv = slot % 2 ? 'knight' : 'squire',
      f = new Fighter({
        team,
        slot,
        w,
        cls,
        name,
        home: w,
        held: 0,
        L: { ...FOES[lv], ...(team ? { col: L.col, col2: L.col2 } : RED) },
        ...more,
      });
    state.fighters.push(f);
    state.brains.push(new Brain(f, FOES[lv]));
    return f;
  };
  ALLIES.forEach((n, i) => add(n, 0, i + 1, GEAR[i + 1]));
  ENEMIES.forEach((n, i) => add(n, 1, i, GEAR[i]));
  for (const f of state.fighters) {
    [f.x, f.z, f.yaw] = spawn(f);
    /* the weapon too, for the picture behind the menu: nothing moves there */
    f.hilt();
  }
  if (!state.map.lord) return;
  /* he waits in the hall from the start; nobody can reach him before its doors open */
  const { x, z } = state.map.lord;
  add('The lord', 1 - S.attack, 9, ['knight', 'battleaxe'], {
    lord: true,
    bandages: 0,
    hp: RULES.lord,
    maxHp: RULES.lord,
    x,
    z,
    yaw: PI,
  });
}

const at = ({ x, z }) => ({ x, z });
const near = (o, f) => hypot(f.x - o.x, f.z - o.z) <= o.r;
/* is a fighter on the objective of this stage? */
export function onObjective(f) {
  if (f.dead || f.lord) return false;
  const kind = goal();
  if (kind === 'burn') return standing().some((q) => near(q, f));
  if (kind === 'ram' || kind === 'haul') {
    const w = ram(),
      dx = max(w.x0 - f.x, 0, f.x - w.x1),
      dz = max(w.z0 - f.z, 0, f.z - w.z1);
    return hypot(dx, dz) <= RULES.near;
  }
  return kind === 'ring' ? near(state.map.ring, f) : near({ ...at(lord()), r: RULES.around }, f);
}
const tell = (what, more) => state.said.push({ what, ...more });
const open = (kind) => (state.map.walls.find((w) => w.kind === kind).open = state.now);
const place = (z) => Object.assign(ram(), { z0: z - state.map.cart.l, z1: z + state.map.cart.l });

function advance() {
  const S = state.siege;
  /* the gate is down at once; the hall's doors open when its stage does */
  if (!S.stage) open('gate');
  S.stage++;
  S.prog = 0;
  S.clock += rules().clock[S.stage];
  S.gap = RULES.gap;
  S.overtime = false;
  S.empty = 0;
  tell('won', { stage: S.stage });
}
/* one step of the match. comeBack(f, x, z, yaw) puts a fighter back in. Returns the winning team, or
   null while it goes on */
export function stepSiege(dt, comeBack) {
  const S = state.siege,
    m = state.map,
    kind = goal(),
    C = m.cart;
  for (const team of [0, 1])
    if (state.now >= S.wave[team]) {
      S.wave[team] += every(team);
      for (const f of state.fighters)
        if (f.team === team && f.dead && !f.lord && state.now >= f.back - 1) comeBack(f, ...spawn(f));
    }
  if (S.gap > 0) {
    S.gap -= dt;
    S.holds = [0, 0];
    S.contest = false;
    /* the ram is hauled back out of the gateway */
    if (C.back && S.stage === 1 && ramZ() < C.back) place(min(C.back, ramZ() + 1.9 * dt));
    if (S.gap <= 0) {
      m.stage = S.stage;
      if (goal() === 'lord') open('halldoor');
      tell('open', { stage: S.stage });
    }
    return null;
  }
  S.holds = [0, 0];
  for (const f of state.fighters)
    if (onObjective(f)) {
      S.holds[attacking(f) ? 0 : 1]++;
      f.held += dt;
    }
  const [a, d] = S.holds,
    lead = a - d;
  S.contest = a > 0 && d >= a;
  if (kind === 'burn') {
    /* each barn for itself */
    S.contest = false;
    for (const q of standing()) {
      let n = 0,
        g = 0;
      for (const f of state.fighters) if (!f.dead && near(q, f)) attacking(f) ? n++ : g++;
      if (n && g >= n) S.contest = true;
      q.on = n > g ? 1 : g > n ? -1 : 0;
      if (n > g) q.f = min(1, q.f + ((1 + 0.25 * min(3, n - g - 1)) * dt) / RULES.light);
      else if (g > n) q.f = max(0, q.f - dt / RULES.douse);
      if (q.f >= 1) {
        q.lit = state.now;
        tell('burnt', { x: q.x, z: q.z, left: standing().length });
      }
    }
    S.prog = m.fires.reduce((p, q) => p + q.f, 0) / m.fires.length;
    if (!standing().length) {
      advance();
      return null;
    }
  } else if (kind === 'haul') {
    const z = ramZ();
    if (lead > 0) place(min(C.to, z + RULES.push[min(3, lead) - 1] * dt));
    else if (d > a) place(max(C.from, z - RULES.pull * dt));
    S.prog = along();
    if (ramZ() >= C.to) {
      S.over = true;
      return S.attack;
    }
  } else if (kind === 'ram') {
    const z = ramZ();
    if (z > C.to) {
      if (lead > 0) place(max(C.to, z - RULES.push[min(3, lead) - 1] * dt));
    } else {
      /* at the gate: draw the log back and let it go, for as long as they hold the ram */
      if (S.blow === undefined && lead > 0) S.blow = m.blow = state.now;
      if (S.blow !== undefined && !S.struck && state.now - S.blow > 1.15) {
        S.struck = true;
        S.blows++;
        tell('blow', { n: S.blows });
      }
      if (S.blow !== undefined && state.now - S.blow > RULES.blow) {
        S.blow = undefined;
        S.struck = false;
      }
    }
    S.prog = 0.8 * along() + (0.2 * S.blows) / RULES.blows;
    if (S.blows >= RULES.blows) {
      advance();
      return null;
    }
  } else if (kind === 'ring') {
    if (lead > 0) S.prog += ((1 + 0.25 * min(3, lead - 1)) * dt) / RULES.capture;
    else if (d > a) S.prog = max(0, S.prog - dt / RULES.drain);
    m.tint =
      lead > 0 ? (S.attack ? '#5fa8ff' : '#ff6a5a') : d > a ? (S.attack ? '#ff6a5a' : '#5fa8ff') : '#f2ead6';
    if (S.prog >= 1) {
      advance();
      return null;
    }
  } else {
    const l = lord();
    S.prog = 1 - max(0, l.hp) / l.maxHp;
    if (l.dead) {
      S.over = true;
      return S.attack;
    }
  }
  S.clock = max(0, S.clock - dt);
  if (S.clock > 0) return null;
  if (!S.overtime) {
    S.overtime = true;
    S.empty = 0;
    tell('overtime');
  }
  S.empty = a ? 0 : S.empty + dt;
  if (S.empty < RULES.linger) return null;
  S.over = true;
  return 1 - S.attack;
}
/* seconds until a dead fighter is back */
export function wait(f) {
  let w = state.siege.wave[f.team];
  while (w < f.back - 1) w += every(f.team);
  return max(0, w - state.now);
}

/* ---------- Where the computer's fighters go ---------- */
/* the first barn still standing, coming from the fields, or the nth after it */
const fire = (n) => {
  const l = standing();
  return l[min(n, l.length - 1)] || state.map.fires.at(-1);
};
/* onto the bridge, if it would be in the river */
function dry(o) {
  const w = state.map.walls.find((q) => q.kind === 'river');
  if (w && o.z > w.z0 - 0.5 && o.z < w.z1 + 0.5) o.x = clamp(o.x, -state.map.ring.w, state.map.ring.w);
  return o;
}
/* a place to be for the next few seconds, by side, stage and number in the team. Most attackers go to
   the objective and the rest ahead of it; some defenders stand on it and the rest go to meet them */
export function post(f) {
  const m = state.map,
    r = () => rnd() * 2 - 1,
    i = f.slot % 8,
    kind = goal();
  if (f.lord) return { ...m.lord };
  /* archers stand back from it, to one side, with a view of it */
  if (WEAPONS[f.w].bow) {
    const a = attacking(f) ? 1 : -1,
      s = i % 2 ? 1 : -1;
    if (kind === 'ram') return { x: s * (3 + rnd() * 2.5), z: max(-2.6, ramZ() + a * (9 + r())) };
    if (kind === 'burn') return { x: s * (1 + rnd() * 2), z: max(-3, fire(0).z + a * (9.5 + r())) };
    if (kind === 'haul')
      /* the raiders' archer ahead of the wagon, the village's behind it */
      return dry({ x: s * (3 + rnd() * 2.5), z: clamp(ramZ() + a * (9 + r()), -51, 6) });
    if (kind === 'ring') return { x: s * (3 + rnd() * 3), z: m.ring.z + a * (9.5 + r()) };
    return a > 0 ? { x: s * (1.5 + rnd() * 2), z: -39 + r() } : { x: s * (3 + rnd()), z: -52.5 };
  }
  if (kind === 'burn') {
    /* most to the nearest barn still standing, the rest to the next */
    const q = fire(i % 8 < 5 ? 0 : 1),
      a = rnd() * PI * 2,
      k = Math.sqrt(rnd()) * 2.3;
    return { x: q.x + Math.cos(a) * k, z: q.z + Math.sin(a) * k };
  }
  if (kind === 'haul') {
    const z = ramZ();
    /* the rest of the raiders stand between it and the church, the rest of the village in its way */
    if (i < (attacking(f) ? 6 : 5))
      return dry({ x: (i % 2 ? 1 : -1) * (1.9 + rnd() * 0.8), z: z + r() * 1.8 });
    return dry({ x: r() * 3.5, z: max(-51, z + (attacking(f) ? -4.5 : 4) + r()) });
  }
  if (kind === 'ram') {
    const z = ramZ();
    if (attacking(f))
      return i < 6
        ? { x: (i % 2 ? 1 : -1) * (1.9 + rnd() * 0.9), z: z + r() * 2 }
        : { x: r() * 3.5, z: max(-3.6, z - 5.5 + r()) };
    return i < 5
      ? { x: (i % 2 ? 1 : -1) * (1.8 + rnd()), z: max(-3.6, z - 1.8 + r() * 1.2) }
      : { x: r() * 4, z: max(-3.6, z - 5 + r()) };
  }
  if (kind === 'ring') {
    const a = rnd() * PI * 2,
      k = Math.sqrt(rnd()) * (i < 6 ? 4.2 : 5.4);
    return dry({ x: m.ring.x + Math.cos(a) * k, z: m.ring.z + Math.sin(a) * k });
  }
  const l = lord();
  if (attacking(f)) return { x: l.x + r() * 1.5, z: l.z + 1.5 };
  return i < 3 ? { x: l.x + r() * 2.5, z: l.z + 1.5 + rnd() } : { x: r() * 5, z: l.z + 4 + rnd() * 2.5 };
}
/* can this fighter bother with that enemy, l metres away? */
export function cares(f, o, l) {
  const S = state.siege;
  if (f.lord) return l < 5 && hypot(o.x - state.map.lord.x, o.z - state.map.lord.z) < 6.5;
  if (o.lord) return goal() === 'lord' && S.gap <= 0 && l < (WEAPONS[f.w].bow ? 20 : 12);
  if (WEAPONS[f.w].bow) return l < 25;
  return l < (['javelin', 'throwaxe'].includes(f.w) ? 9 : onObjective(f) ? 5 : 7);
}
