import { state } from '../core/state.js';
import { bearing } from '../combat/hits.js';
import { WEAPONS } from '../combat/weapons.js';
import { eyeY, lift } from '../combat/throw.js';
import { abs, clamp, hypot, lerp, max, min, rnd, wrap } from '../core/util.js';
import { blocked, outside, route } from '../game/world.js';

/* How the computer fights with a bow, and what everyone else does about being shot at. An archer plays
   by your rules: it draws as long, tires as fast, carries as many arrows and refills at the same
   crates. It keeps its distance, draws the sidearm when someone gets close, and its aim is worse the
   slower its reactions are. */

/* metres: sidearm out inside NEAR, bow again beyond AWAY, back off inside ROOM, close in beyond FAR */
const NEAR = 4,
  AWAY = 7,
  ROOM = 6,
  FAR = 20,
  RANGE = 25,
  /* a wall higher than this stops an arrow on its way to someone's chest */
  CHEST = 1.25,
  /* times the pause between swings: between one shot and the next */
  SLOW = 2.2,
  /* how far off the aim can be, in radians, for a second of reaction time */
  ERR = 0.15;

export const bowman = (f) => !!WEAPONS[f.slots[0]].bow && f.has(0);

/* the nearest enemy who could come at you from there */
function threat(f) {
  let l = Infinity;
  for (const o of state.fighters) {
    if (o.team === f.team || o.dead || o.lord) continue;
    const d = hypot(o.x - f.x, o.z - f.z);
    /* the walls last: looking for them is the slow part */
    if (d < l && !blocked(f.x, f.z, o.x, o.z)) l = d;
  }
  return l;
}
/* nothing in the way of a shot: no wall, and no teammate */
export function lane(f, o) {
  if (blocked(f.x, f.z, o.x, o.z, CHEST)) return false;
  const dx = o.x - f.x,
    dz = o.z - f.z,
    l = hypot(dx, dz) || 1;
  return !state.fighters.some((g) => {
    if (g === f || g.dead || g.team !== f.team) return false;
    const a = ((g.x - f.x) * dx + (g.z - f.z) * dz) / l;
    return a > 0 && a < l + 0.5 && abs((g.x - f.x) * dz - (g.z - f.z) * dx) / l < 0.6;
  });
}
/* walk toward a place without turning to it */
function steer(f, x, z) {
  const dx = x - f.x,
    dz = z - f.z,
    l = hypot(dx, dz) || 0.01,
    [fx, fz] = f.dir();
  f.mz = clamp((dx * fx + dz * fz) / l, -1, 1);
  f.mx = clamp((dz * fx - dx * fz) / l, -1, 1);
}
/* out of arrows with room to breathe: to the nearest crate. Returns whether there is one */
function restock(b, dt) {
  const f = b.f,
    far = (c) => hypot(c.x - f.x, c.z - f.z),
    c = state.crates.filter((q) => far(q) < 35).sort((p, q) => far(p) - far(q))[0];
  if (!c) return false;
  f.wantBlock = f.sprint = false;
  if (f.crate()) {
    f.mx = f.mz = 0;
    f.pickup();
    return true;
  }
  const [x, z] = route(f.x, f.z, c.x, c.z),
    off = wrap(Math.atan2(-(x - f.x), -(z - f.z)) - f.yaw),
    lim = 5 * dt;
  f.yaw += clamp(off, -lim, lim);
  f.mx = 0;
  f.mz = max(0, Math.cos(off));
  f.sprint = abs(off) < 0.5;
  b.spread();
  return true;
}

/* one step of a fighter whose main weapon is a bow. Returns false to fight on like anyone else */
export function archer(b, dt, you) {
  const f = b.f,
    W = WEAPONS[f.slots[0]],
    T = threat(f);
  if (f.state === 'restock') {
    f.mx = f.mz = 0;
    if (T < NEAR + 1) f.feint();
    return true;
  }
  if (f.W.bow) {
    if (T < NEAR || (!f.ammo && T < AWAY)) f.swap(1);
  } else if (f.ammo && T > AWAY && f.state === 'idle') f.swap(0);
  if (!f.ammo && T > AWAY && ['idle', 'loose'].includes(f.state) && restock(b, dt)) return true;
  if (!f.W.bow || !f.ammo || !you || you.dead) {
    if (f.state === 'draw') f.feint();
    return false;
  }
  f.wantBlock = f.sprint = f.duck = false;
  b.guard = 0;
  b.plan = b.act = b.evade = null;
  if (f.state === 'idle' && f.bandages && f.hp < f.maxHp * 0.5 && T > AWAY + 2 && rnd() < 2 * dt) {
    f.hold = false;
    f.bandage();
    return true;
  }
  const D = hypot(you.x - f.x, you.z - f.z),
    t = D / W.v,
    to = { x: you.x + you.vx * t * 0.9, z: you.z + you.vz * t * 0.9 },
    [ey, ep] = b.off || [0, 0],
    yaw = bearing(f, to) + ey,
    pitch = Math.atan2(1.25 - 0.4 * you.crouch - eyeY(f) + lift(W.v, D), max(1, D)) + ep,
    lim = min(4, f.turnCap()) * dt;
  f.yaw += clamp(wrap(yaw - f.yaw), -lim, lim);
  f.pitch = lerp(f.pitch, pitch, 1 - Math.exp(-9 * dt));
  const on = abs(wrap(yaw - f.yaw)) < 0.02 && abs(pitch - f.pitch) < 0.02,
    clear = lane(f, you);
  b.next -= dt;
  if (f.state === 'draw') {
    f.hold = true;
    if (f.t >= f.dur + b.keep && on && clear) {
      f.hold = false;
      b.next = b.pause() * SLOW;
    } else if (f.t > f.dur + 2) {
      f.feint();
      b.next = 0.4;
    }
  } else if (f.state === 'idle') {
    if (W.load && !f.loaded) f.hold = T > NEAR + 2;
    else if (b.next <= 0 && D < RANGE + 2 && clear && f.st > 20) {
      const e = () => (rnd() + rnd() - 1) * ERR * b.L.react * 2;
      b.off = [e(), e() * 0.6];
      b.keep = 0.1 + rnd() * 0.35;
      f.hold = true;
    }
  } else f.hold = false;
  /* footwork: away from whoever is close, toward your place in the siege, else sideways */
  b.turnT -= dt;
  if (b.turnT < 0) {
    b.turnT = 0.9 + rnd() * 1.6;
    b.turn = rnd() < 0.5 ? 1 : -1;
  }
  const [fx, fz] = f.dir(),
    post = state.siege && b.station(dt);
  if (T < ROOM) {
    const wall = outside(f.x - fx * 1.4, f.z - fz * 1.4, -0.5);
    f.mz = wall ? 0 : -1;
    f.mx = b.turn * (wall ? 1 : 0.35);
  } else if (post && hypot(post.x - f.x, post.z - f.z) > 2.5) steer(f, ...route(f.x, f.z, post.x, post.z));
  else {
    f.mz = !post && D > FAR ? 1 : 0;
    f.mx = b.turn * (clear ? 0.5 : 1);
  }
  b.spread();
  return true;
}

/* ---------- Being shot at ---------- */
/* an enemy with a bow drawn and pointed this way, seen after the usual delay. Whether this fighter
   does something about it is decided once for each arrow */
export function aimedAt(b) {
  const f = b.f;
  for (const o of state.fighters) {
    if (o.state !== 'draw' || o.team === f.team || o.dead || o.t < b.L.react) continue;
    if (hypot(o.x - f.x, o.z - f.z) > RANGE + 3 || abs(wrap(bearing(o, f) - o.yaw)) > 0.12) continue;
    if (blocked(f.x, f.z, o.x, o.z)) continue;
    const id = o.name + o.ammo + o.deaths;
    if (b.sawBow !== id) {
      b.sawBow = id;
      b.wary = rnd() < 0.3 + b.L.parry * 0.6;
    }
    if (b.wary) return o;
  }
  return null;
}
/* on the way to a fight or an objective: a shield goes up, anyone else weaves */
export function weather(b) {
  const f = b.f;
  if (f.W.shield) f.wantBlock = f.state === 'idle' || f.state === 'block';
  else f.mx = Math.sin(state.now * 7 + f.seed) > 0 ? 0.9 : -0.9;
}
/* the nearest place to stand, within 6 metres, with something solid between you and an archer */
export function cover(f, o) {
  let best = null,
    bl = 6;
  for (const w of state.map?.walls || []) {
    if (w.open || w.high || w.h < 1.8) continue;
    const cx = (w.x0 + w.x1) / 2,
      cz = (w.z0 + w.z1) / 2,
      l = hypot(cx - o.x, cz - o.z) || 1,
      r = hypot(w.x1 - w.x0, w.z1 - w.z0) / 2 + 0.5,
      p = { x: cx + ((cx - o.x) / l) * r, z: cz + ((cz - o.z) / l) * r },
      d = hypot(p.x - f.x, p.z - f.z);
    if (d < bl && !outside(p.x, p.z, -0.4)) {
      bl = d;
      best = p;
    }
  }
  return best;
}
