import { state, emit } from '../core/state.js';
import { T } from '../core/settings.js';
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
/* the weapon comes to rest. Edged and pointed ones stick where they strike the ground */
function land(o, stick, x = o.x, z = o.z) {
  const r = hypot(x, z),
    m = state.ARENA - 0.4,
    k = r > m ? m / r : 1,
    v = hypot(o.vx, o.vy, o.vz) || 1;
  state.thrown = state.thrown.filter((q) => q !== o);
  Object.assign(o, {
    x0: o.x,
    y0: o.y,
    z0: o.z,
    x: x * k,
    z: z * k,
    yaw: rnd() * PI * 2,
    at: state.now - (stick ? 1 : 0),
    stick: stick && k === 1 ? [o.vx / v, o.vy / v, o.vz / v] : null,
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
    if (spent && !d.W.item && !(FOES[T.foe].practice && d !== state.me)) {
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
    const h = dt / SUB;
    fly: for (let i = 0; i < SUB; i++) {
      o.vy -= G * h;
      o.x += o.vx * h;
      o.y += o.vy * h;
      o.z += o.vz * h;
      for (const d of state.fighters)
        if (d !== o.f && !d.dead && (d.team !== o.f.team || T.ff) && hypot(d.x - o.x, d.z - o.z) < 1.2)
          if (meet(o, d)) break fly;
      const w = WEAPONS[o.w];
      if (o.y <= 0.03) {
        const stick = w.dt !== 'blunt' || o.w === 'goedendag';
        emit('land', { f: o.f, p: [o.x, 0.05, o.z], stick });
        land(o, stick);
        break;
      }
      /* the fence, and nothing leaves the yard */
      const r = hypot(o.x, o.z);
      if ((r > state.ARENA + 0.6 && o.y < 1.2) || r > state.ARENA + 3) {
        emit('land', { f: o.f, p: [o.x, max(0.05, o.y), o.z], stick: false });
        land(o, false);
        break;
      }
    }
  }
}
