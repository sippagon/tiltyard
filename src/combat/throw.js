import { state, emit } from '../core/state.js';
import { T } from '../core/settings.js';
import { confine, outside, stops } from '../game/world.js';
import { PI, abs, cos, hypot, max, rnd, sin, wrap } from '../core/util.js';
import { armour } from './classes.js';
import { FOES } from './foes.js';
import { inBox } from './hits.js';
import { zoneAt } from './poses.js';
import { ONEARM, WEAPONS, flies } from './weapons.js';

/* Thrown weapons. One is a point that flies in an arc from the thrower's shoulder, hits the first
   enemy it meets or is turned aside by a guard, and then becomes a weapon on the ground: the same
   object moves from state.thrown to state.drops. Damage and windup are Chivalry 2's; the speeds,
   the arc and the head and leg multipliers (the same as for swings) are ours. */

/* an arrow to the head: the usual 1.5 and the Archer's 25% (Chivalry 2) */
const HEADSHOT = 1.875;
const G = 9;
/* throws are sighted in at this distance: there, a weapon lands on the crosshair */
const ZERO = 6;
export const speed = (w) => (w === 'javelin' ? 22 : flies(w) ? 19 : WEAPONS[w].one ? 17 : 14.5);

export function launch(f, slot) {
  const v = speed(f.w),
    cp = cos(f.pitch),
    sy = sin(f.yaw),
    cy = cos(f.yaw),
    d = [-sy * cp, sin(f.pitch), -cy * cp],
    eye = [f.x, 1.62 - 0.5 * f.crouch, f.z],
    p = [eye[0] + cy * 0.2 + d[0] * 0.35, eye[1] + d[1] * 0.35, eye[2] - sy * 0.2 + d[2] * 0.35],
    a = d.map((c, i) => eye[i] + c * ZERO - p[i]),
    l = hypot(...a);
  state.thrown.push({
    f,
    slot,
    w: f.w,
    x: p[0],
    y: p[1],
    z: p[2],
    px: p[0],
    py: p[1],
    pz: p[2],
    vx: (a[0] / l) * v,
    vy: (a[1] / l) * v + (G * l) / v / 2,
    vz: (a[2] / l) * v,
    t: 0,
    seen: new Set(),
  });
}
/* An arrow is a thrown thing too, but flies faster and flatter, is spent when it hits, and only a
   shield stops it. It leaves from beside the eye, so it goes where the crosshair is: sighted in at
   SIGHT, a hand's breadth off at most up to 20 m, and low beyond that */
const SIGHT = 15,
  FLAT = 4;
/* how much higher than the target to aim an arrow of speed v at l metres */
export const lift = (v, l) => (FLAT * l * (l - SIGHT)) / (2 * v * v);
export const eyeY = (f) => 1.68 - 0.56 * f.crouch;
export function loose(f, k) {
  const W = f.W,
    v = W.v * k,
    cp = cos(f.pitch),
    sy = sin(f.yaw),
    cy = cos(f.yaw),
    d = [-sy * cp, sin(f.pitch), -cy * cp],
    eye = [f.x, eyeY(f), f.z],
    p = [eye[0] + cy * 0.05 + d[0] * 0.4, eye[1] + d[1] * 0.4 - 0.04, eye[2] - sy * 0.05 + d[2] * 0.4],
    a = d.map((c, i) => eye[i] + c * SIGHT - p[i]),
    l = hypot(...a);
  state.thrown.push({
    f,
    arrow: true,
    n: W.shot * k,
    g: FLAT,
    w: f.w,
    x: p[0],
    y: p[1],
    z: p[2],
    px: p[0],
    py: p[1],
    pz: p[2],
    vx: (a[0] / l) * v,
    vy: (a[1] / l) * v + (FLAT * l) / W.v / 2,
    vz: (a[2] / l) * v,
    t: 0,
    seen: new Set(),
  });
}
/* spent: gone, or left standing in what it struck. Only for show, so the oldest make way */
function spent(o, stick) {
  state.thrown = state.thrown.filter((q) => q !== o);
  if (!stick) return;
  const v = hypot(o.vx, o.vy, o.vz) || 1;
  state.arrows.push({ x: o.x, y: o.y, z: o.z, d: [o.vx / v, o.vy / v, o.vz / v] });
  if (state.arrows.length > 64) state.arrows.shift();
}
/* an arrow meets a body, or the raised shield in front of it */
function pierce(o, d) {
  const a = o.f,
    ally = a.team === d.team,
    p = [o.x, o.y, o.z],
    src = { x: o.x - o.vx, z: o.z - o.vz, yaw: 0 },
    n0 = o.n * (WEAPONS[o.w].pierce?.[d.cls] ?? 1) * T.dmg;
  if (!ally && d.W.shield && guarding(d) && inBox(d, o.x, o.y, o.z)) {
    if (d.state === 'block') d.spend((n0 / 5) * d.W.guard);
    if (d.st <= 0) d.guardBreak();
    emit('parry', { f: d, d: a, p, arrow: true });
    spent(o);
    return true;
  }
  const zone = zoneAt(d, o.x, o.y, o.z);
  if (!zone) return false;
  const n = n0 * (zone === 'head' ? HEADSHOT : zone === 'legs' ? 0.8 : 1) * (ally ? 0.5 : 1),
    was = d.state,
    l = hypot(o.vx, o.vz) || 1;
  d.calm = 0;
  d.struck(src, zone, 0.8, 'stab');
  d.hp -= n;
  d.vx += (o.vx / l) * 1.2;
  d.vz += (o.vz / l) * 1.2;
  emit('hit', {
    f: a,
    d,
    p,
    zone,
    n: Math.round(n),
    k: 'stab',
    w: o.w,
    arrow: true,
    opened: d.gb,
    cut: was === 'windup' || was === 'release',
    dir: [d.hitA.x, d.hitA.z],
  });
  if (!ally) a.dealt(n);
  if (d.hp <= 0) d.die(a);
  else {
    d.set('flinch', 0.4);
    d.queue = null;
    d.atk = null;
    d.rip = 0;
  }
  spent(o);
  return true;
}
/* the weapon comes to rest. Edged and pointed ones stick where they strike the ground */
function land(o, stick, x = o.x, z = o.z) {
  const at = { x, z },
    moved = confine(at, 0.4),
    v = hypot(o.vx, o.vy, o.vz) || 1;
  state.thrown = state.thrown.filter((q) => q !== o);
  Object.assign(o, {
    x0: o.x,
    y0: o.y,
    z0: o.z,
    x: at.x,
    z: at.z,
    yaw: rnd() * PI * 2,
    at: state.now - (stick ? 1 : 0),
    stick: stick && !moved ? [o.vx / v, o.vy / v, o.vz / v] : null,
    air: false,
  });
  state.drops.push(o);
}
/* knocked down by a body or a guard: falls a little way back toward the thrower */
function fall(o) {
  const l = hypot(o.vx, o.vz) || 1,
    b = 0.35 + rnd() * 0.5,
    s = (rnd() - 0.5) * 1.2;
  land(o, false, o.x - (o.vx / l) * b + (o.vz / l) * s, o.z - (o.vz / l) * b - (o.vx / l) * s);
}
const guarding = (d) =>
  (d.state === 'block' && d.t > 0.05) ||
  ((d.state === 'windup' || d.state === 'release') && d.atk?.gt > state.now);

/* what is hit near a point: the weapon is wider than a point, so look around it too */
function touch(o, d) {
  const l = hypot(o.vx, o.vz) || 1,
    sx = (o.vz / l) * 0.09,
    sz = (-o.vx / l) * 0.09;
  return (
    zoneAt(d, o.x, o.y, o.z) ||
    zoneAt(d, o.x + sx, o.y, o.z + sz) ||
    zoneAt(d, o.x - sx, o.y, o.z - sz) ||
    zoneAt(d, o.x, o.y - 0.08, o.z)
  );
}
function meet(o, d) {
  const a = o.f,
    w = WEAPONS[o.w],
    ally = a.team === d.team,
    p = [o.x, o.y, o.z],
    /* where it came from, for the direction of the push and the block */
    src = { x: o.x - o.vx, z: o.z - o.vz, yaw: 0 },
    to = Math.atan2(-(src.x - d.x), -(src.z - d.z)),
    n0 = w.throw * armour(d.cls, w.dt) * T.dmg;
  if (!ally && guarding(d) && abs(wrap(to - d.yaw)) < 2.1 && inBox(d, o.x, o.y, o.z)) {
    const auto = d.state !== 'block';
    if (!auto) d.spend((w.throw / 3) * d.W.guard * (d.armless === null ? 1 : ONEARM));
    const spent = !auto && d.st <= 0;
    if (spent && !d.W.item && !d.lord && !(FOES[T.foe].practice && d !== state.me)) {
      const n = n0 / 2,
        lost = d.W.n;
      d.calm = 0;
      d.struck(src, 'body', 1.2, 'stab');
      d.hp -= n;
      d.disarm(src);
      emit('disarm', { f: a, d, p, n: Math.round(n), w: lost });
      if (d.hp <= 0) d.die(a);
    } else {
      if (spent) d.guardBreak();
      emit('parry', { f: d, d: a, p, thrown: true });
    }
    fall(o);
    return true;
  }
  const zone = touch(o, d);
  if (!zone) return false;
  const n = n0 * (zone === 'head' ? 1.5 : zone === 'legs' ? 0.8 : 1) * (ally ? 0.5 : 1),
    was = d.state,
    l = hypot(o.vx, o.vz) || 1;
  d.calm = 0;
  d.struck(src, zone, 1.2, 'stab');
  d.hp -= n;
  d.vx += (o.vx / l) * 2.6;
  d.vz += (o.vz / l) * 2.6;
  emit('hit', {
    f: a,
    d,
    p,
    zone,
    n: Math.round(n),
    k: 'throw',
    w: o.w,
    thrown: true,
    opened: d.gb,
    cut: was === 'windup' || was === 'release',
    dir: [d.hitA.x, d.hitA.z],
  });
  if (!ally) a.dealt(n);
  if (d.hp <= 0 && !d.maim(a, p, zone, o.w, 'throw')) d.die(a);
  else {
    d.set('flinch', 0.55 + w.stag);
    d.queue = null;
    d.atk = null;
    d.rip = 0;
  }
  fall(o);
  return true;
}
const SUB = 3;
export function stepThrown(dt) {
  for (const o of [...state.thrown]) {
    o.t += dt;
    o.px = o.x;
    o.py = o.y;
    o.pz = o.z;
    /* fast arrows in smaller steps, so that none passes through anybody */
    const steps = o.arrow ? Math.ceil((hypot(o.vx, o.vy, o.vz) * dt) / 0.07) : SUB,
      h = dt / steps;
    fly: for (let i = 0; i < steps; i++) {
      o.vy -= (o.g ?? G) * h;
      o.x += o.vx * h;
      o.y += o.vy * h;
      o.z += o.vz * h;
      for (const d of state.fighters)
        if (d !== o.f && !d.dead && (d.team !== o.f.team || T.ff) && hypot(d.x - o.x, d.z - o.z) < 1.2)
          if ((o.arrow ? pierce : meet)(o, d)) break fly;
      if (o.arrow) {
        const hard = stops(o.x, o.y, o.z);
        if (o.y > 0.02 && !hard) continue;
        /* over the fence it is gone */
        spent(o, !hard || !outside(o.x, o.z, 1));
        emit('stick', { f: o.f, p: [o.x, max(0.05, o.y), o.z] });
        break;
      }
      const w = WEAPONS[o.w];
      if (o.y <= 0.03) {
        const stick = w.dt !== 'blunt' || o.w === 'goedendag';
        emit('land', { f: o.f, p: [o.x, 0.05, o.z], stick });
        land(o, stick);
        break;
      }
      /* the fence or a wall, and nothing leaves the ground */
      if (stops(o.x, o.y, o.z)) {
        emit('land', { f: o.f, p: [o.x, max(0.05, o.y), o.z], stick: false });
        land(o, false);
        break;
      }
    }
  }
}
