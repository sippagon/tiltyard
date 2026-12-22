import { state } from '../core/state.js';
import { flow } from './poses.js';
import { ONEARM } from './weapons.js';
import { armour } from './classes.js';
import { FOES } from './foes.js';
import { T } from '../core/settings.js';
import { emit } from '../core/state.js';
import { abs, clamp, cos, hypot, max, min, sin, wrap } from '../core/util.js';

export const bearing = (f, d) => Math.atan2(-(d.x - f.x), -(d.z - f.z));
/* parry box: a zone in front of a defender's shoulders. A blade that passes through it while they guard is blocked;
 one that swings round it and lands on the side or back gets through */
export const inBox = (d, x, y, z) => {
  const c = 1 - 0.36 * d.crouch,
    sy = sin(d.yaw),
    cy = cos(d.yaw),
    dx = x - d.x,
    dz = z - d.z,
    f = -(dx * sy + dz * cy),
    l = abs(dx * cy - dz * sy);
  return f > 0.02 && f < 0.75 && l < d.W.bw && y > 0.5 * c && y < 2.15 * c;
};
export const parry = (a, d) => {
  const A = a.atk,
    D = d.atk;
  if (a.team === d.team) return null;
  if (
    !A.sp &&
    d.state === 'windup' &&
    D.mode !== 'combo' &&
    D.fromBlock &&
    D.k === A.k &&
    state.now - D.at < 0.4 &&
    D.at > A.at
  )
    return 'counter';
  if (
    (d.state === 'block' && d.t > 0.05) ||
    ((d.state === 'windup' || d.state === 'release') && D.gt > state.now)
  )
    return 'guard';
  return null;
};
const covers = (d, p) => {
  const sy = sin(d.yaw),
    cy = cos(d.yaw),
    dx = p[0] - d.x,
    dz = p[2] - d.z,
    f = -(dx * sy + dz * cy),
    l = dx * cy - dz * sy;
  return Math.atan2(abs(l), f) < d.W.box;
};
/* how long after a block you can riposte, and how far each turned-aside strike extends an
   auto-parry (Chivalry 2 wiki: about half a second to riposte) */
export const RIPOSTE_WINDOW = 0.5;
const AUTOPARRY_CHAIN = 0.3;
/* Initiative, as in Chivalry 2: whoever lands a clean hit keeps the initiative. The victim is stunned
   long enough that the attacker's immediate combo, even their slowest attack, connects before the
   victim's fastest attack could. Each blow is judged by when it connects: its windup plus about 55%
   of the swing for a slash or overhead, 35% for a stab (a spear's low stab counts as a stab). The
   victim can still block it. Never shorter than the plain flinch and at most 1.1 s, so with the very
   slowest weapons against the very fastest a quick answer can still win the exchange. */
const STRIKE = { slash: 0.55, over: 0.55, stab: 0.35 };
const contact = (w, k) => w[k][0] + w[k][1] * T.swing * (k === 'slash' && w.y?.low ? STRIKE.stab : STRIKE[k]);
function stun(a, d, A) {
  const kinds = ['slash', 'over', 'stab'],
    base = (A.sp ? 0.8 : 0.44) + a.W.stag,
    left = a.state === 'release' ? max(0, a.dur - a.t) : 0,
    need =
      left + max(...kinds.map((k) => contact(a.W, k))) - min(...kinds.map((k) => contact(d.W, k))) + 0.08;
  return clamp(max(base, need), base, 1.1);
}
export function strike(a, d, zone, p, haft) {
  const A = a.atk,
    facing = (zone === 'box' || covers(d, p)) && abs(wrap(bearing(d, a) - d.yaw)) < 2.1,
    D = d.atk,
    ally = a.team === d.team,
    mv = A.mv || 0,
    man = A.k === 'stab' ? '' : mv > 0.1 ? 'accel' : mv < -0.1 ? 'drag' : '';
  const why =
    d.state === 'block'
      ? facing
        ? 'Too late'
        : abs(wrap(bearing(d, a) - d.yaw)) < d.W.arc
          ? 'They hit around your block. Turn it to their blade'
          : 'Face the attacker'
      : d.wantBlock && !d.W.bow
        ? 'Too late'
        : '';
  const counter =
    !ally &&
    !A.sp &&
    facing &&
    d.state === 'windup' &&
    D.mode !== 'combo' &&
    D.fromBlock &&
    D.k === A.k &&
    state.now - D.at < 0.4 &&
    D.at > A.at;
  const guard =
    facing &&
    ((d.state === 'block' && d.t > 0.05) ||
      ((d.state === 'windup' || d.state === 'release') && D.gt > state.now));
  const bounce = () => {
    a.uEnd = a.state === 'release' ? flow(clamp(a.t / a.dur, 0, 1)) : 1;
    a.set('recovery', a.W.bnc);
    a.bounced = true;
    a.queue = null;
    a.vx *= 0.2;
    a.vz *= 0.2;
  };
  if (counter) {
    /* a counter is a perfect parry: it costs the defender nothing (and, as in Chivalry 2, gives nothing back) */
    bounce();
    D.mode = 'riposte';
    D.counter = true;
    D.heavy = false;
    D.go = false;
    D.gt = state.now + 0.5;
    d.set('windup', 0.32);
    d.hd = 0.22;
    emit('counter', {
      f: d,
      d: a,
      p,
    });
    return;
  }
  /* what the blow does to a body, before where it lands */
  const blow =
    (a.stat(A)[3] + (A.heavy ? a.W.hv : 0)) *
    (A.run ? 1.25 : 1) *
    armour(d.cls, a.W.dt) * // class armour against chop and blunt
    T.dmg;
  if (guard) {
    /* a riposte or counter turned this strike aside with its auto-parry: as in Chivalry 2 the
       auto-parry stays up a little longer each time, so attackers queuing in get chained away */
    /* that turn-aside is a perfect parry like a counter: no stamina, no push back. A held block
       pays a third of the blow (more for heavies and draining weapons) and is pushed back a little */
    const auto = d.state !== 'block';
    if (auto) {
      bounce();
      D.gt = max(D.gt, state.now + AUTOPARRY_CHAIN);
    } else {
      d.spend(
        ((a.stat(A)[3] + (A.heavy ? a.W.hv : 0)) / 3) *
          (A.heavy ? 1.35 : 1) *
          a.W.drain *
          d.W.guard *
          (d.armless === null ? 1 : ONEARM),
      );
      const l = hypot(d.x - a.x, d.z - a.z) || 1;
      d.vx += ((d.x - a.x) / l) * 1.5;
      d.vz += ((d.z - a.z) / l) * 1.5;
      /* no stamina left for the block: disarmed, as in Chivalry 2. Half the blow gets through and the
         swing carries on, so the attacker keeps the initiative. Fists cannot be knocked away, and the
         practice partner and the lord of the castle keep theirs; those only have their guard broken */
      if (d.st <= 0 && !d.W.item && !d.lord && !(FOES[T.foe].practice && d !== state.me)) {
        const n = blow / 2,
          w = d.W.n;
        d.calm = 0;
        d.struck(a, 'body', 1.2, A.k, A.s);
        d.hp -= n;
        d.disarm(a);
        emit('disarm', {
          f: a,
          d,
          p,
          n: Math.round(n),
          w,
        });
        if (d.hp <= 0) d.die(a);
        return;
      }
      bounce();
    }
    if (!auto && d.st <= 0) {
      d.guardBreak();
      emit('parry', {
        f: d,
        d: a,
        p,
      });
      return;
    }
    if (d.state === 'block') d.rip = A.sp ? 0 : RIPOSTE_WINDOW;
    emit('parry', {
      f: d,
      d: a,
      p,
      sp: A.sp,
    });
    return;
  }
  let n =
    blow *
    (zone === 'head' ? (A.sp ? 1.15 : A.k === 'over' ? 1.35 : 1.5) : zone === 'legs' ? 0.8 : 1) *
    (haft ? 0.45 : 1) *
    (ally ? 0.5 : 1);
  d.calm = 0;
  d.struck(a, zone, (A.sp ? 1.6 : A.heavy || A.run ? 1.35 : 1) * (haft ? 0.5 : 1), A.k, A.s);
  if (d.state === 'recovery' || d.state === 'release') n *= 1.05;
  d.hp -= n;
  const l = hypot(d.x - a.x, d.z - a.z) || 1;
  d.vx += ((d.x - a.x) / l) * 2.6;
  d.vz += ((d.z - a.z) / l) * 2.6;
  emit('hit', {
    f: a,
    d,
    p,
    zone,
    n: Math.round(n),
    k: A.k,
    w: a.w,
    man,
    around: d.state === 'block',
    mode: A.mode,
    counter: A.counter,
    heavy: A.heavy || A.sp,
    sp: A.sp,
    opened: d.gb,
    cut: d.state === 'windup' || d.state === 'release',
    haft,
    why,
    dir: [d.hitA.x, d.hitA.z],
  });
  if (!ally) a.dealt(n);
  if (d.hp <= 0 && !d.maim(a, p, zone, a.w, A.k, haft)) d.die(a);
  else {
    d.set('flinch', stun(a, d, A));
    d.queue = null;
    d.atk = null;
    d.rip = 0;
  }
}
