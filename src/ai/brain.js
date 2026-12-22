import { state } from '../core/state.js';
import { FOES } from '../combat/foes.js';
import { bearing } from '../combat/hits.js';
import { T } from '../core/settings.js';
import { abs, clamp, hypot, lerp, max, min, rnd, wrap } from '../core/util.js';
import { speed } from '../combat/throw.js';
import { attacking, cares, post } from '../game/siege.js';
import { aimedAt, archer, bowman, cover, lane, weather } from './archer.js';
import { blocked, route } from '../game/world.js';
import { LESSONS, practiceAttacks } from '../game/lessons.js';

/* ---------- Enemy brain: plays by the same rules, and only sees you after a reaction delay ---------- */
const BLANK = {
  s: 'idle',
  t: 0,
  dur: 0,
  id: 0,
  c: 0,
};
export class Brain {
  constructor(f, L) {
    Object.assign(this, {
      f,
      L,
      log: [],
      next: 1 + rnd(),
      turn: rnd() < 0.5 ? 1 : -1,
      turnT: 1,
      seenId: 0,
      plan: null,
      guard: 0,
      baited: 0,
      aimY: 1.3,
      act: null,
    });
  }
  /* choose a target: near, not already crowded by teammates, and whoever is swinging at me */
  pick(dt) {
    const f = this.f;
    this.tT = (this.tT || 0) - dt;
    if (this.tgt && !this.tgt.dead && this.tT > 0) return this.tgt;
    this.tT = 0.4 + rnd() * 0.35;
    let best = null,
      bs = 1e9;
    for (const o of state.fighters) {
      if (o.team === f.team || o.dead) continue;
      const l = hypot(o.x - f.x, o.z - f.z);
      if (state.siege && (!cares(f, o, l) || blocked(f.x, f.z, o.x, o.z))) continue;
      let c = o.lord ? l - 3 : l;
      for (const b of state.brains)
        if (b !== this && b.f.team === f.team && b.tgt === o && !b.f.dead) c += 2.4;
      if (o === this.tgt) c -= 1.6;
      /* archers look for someone they can hit; everyone else would rather catch an archer */
      if (f.W.bow) c += lane(f, o) ? 0 : 6;
      else if (o.W.bow) c -= 0.65 * l;
      if (l < 2.7 && o.state === 'windup' && abs(wrap(bearing(o, f) - o.yaw)) < 0.4) c -= 2.5;
      if (c < bs) {
        bs = c;
        best = o;
      }
    }
    if (best !== this.tgt) {
      this.tgt = best;
      this.log = [];
      this.plan = null;
      this.act = null;
    }
    return best;
  }
  pause() {
    const [a, b] = this.L.gap;
    return a + rnd() * (b - a);
  }
  step(dt, you) {
    const f = this.f,
      L = this.L;
    if (f.dead) return;
    if (bowman(f) && !L.practice && archer(this, dt, you)) return;
    this.under = L.practice ? null : aimedAt(this);
    if (state.siege && !state.siege.over) {
      if (!you) return this.march(dt);
      /* something stands between them: walk round it first */
      if (hypot(you.x - f.x, you.z - f.z) > 3.2) {
        const [x, z] = route(f.x, f.z, you.x, you.z);
        if (x !== you.x || z !== you.z) return this.march(dt, you);
      }
    }
    if (!you) {
      f.mx = f.mz = 0;
      f.wantBlock = f.hold = f.sprint = false;
      return;
    }
    this.log.push({
      s: you.state,
      t: you.t,
      dur: you.dur,
      id: you.atk?.id || 0,
      k: you.atk?.k,
      sd: you.atk?.s,
      c: you.crouch,
      rip: you.atk?.mode === 'riposte',
      sp: you.atk?.sp,
      gb: you.gb,
      at: you.atk?.at,
      tip: you.blade?.[1],
    });
    const lag = Math.round(L.react / dt);
    while (this.log.length > lag + 1) this.log.shift();
    const o = this.log.length > lag ? this.log[0] : BLANK,
      ext = f.W.len - 1.16;
    const dist = hypot(you.x - f.x, you.z - f.z);
    this.next -= dt;
    this.baited -= dt;
    this.guard -= dt;
    const passive = you.dead || (L.practice && !practiceAttacks());
    /* defend */
    if (o.s === 'windup' && o.id !== this.seenId && dist < 3.1 && !L.practice) {
      if (this.seenId && this.plan && this.plan.id === this.seenId) this.baited = 0.8;
      this.seenId = o.id;
      const left = max(0, o.dur - o.t - L.react),
        r = rnd(),
        jb = dist < 1.4 && rnd() < L.jab;
      let p = L.parry * (this.baited > 0 ? 0.55 : 1) * (o.rip ? 0.85 : 1);
      this.plan = jb
        ? {
            id: o.id,
            do: 'jab',
            at: state.now,
          }
        : r < L.counter && !o.sp
          ? {
              id: o.id,
              do: 'counter',
              at: state.now + left - 0.02,
            }
          : r < L.counter + p
            ? {
                id: o.id,
                do: 'block',
                at: state.now + max(0, left - 0.02 - rnd() * 0.1),
              }
            : rnd() < L.duck
              ? {
                  id: o.id,
                  do: o.k === 'slash' && rnd() < 0.6 ? 'duck' : 'back',
                  at: state.now + left * 0.6,
                  k: o.k,
                }
              : r > 0.94
                ? {
                    id: o.id,
                    do: 'dodge',
                    at: state.now + left * 0.7,
                  }
                : null;
      /* a counter must start from a held block: guard up until the moment to strike */
      if (this.plan?.do === 'counter') this.guard = max(this.guard, this.plan.at - state.now + 0.1);
      /* they saw you counter their accel rhythm: drag the next ones */
      if (f.state === 'windup' && f.atk && o.k === f.atk.k && o.at > f.atk.at) this.ctr = (this.ctr || 0) + 1;
    }
    const P = this.plan;
    if (P) {
      if (o.s !== 'windup' && o.s !== 'release' && state.now < P.at && o.id !== P.id) {
        this.plan = null;
        this.baited = 0.8;
      } else if (state.now >= P.at && !P.done) {
        P.done = true;
        if (P.do === 'block') this.guard = 0.55 + (rnd() < L.turtle ? 0.6 + rnd() * 0.8 : 0);
        else if (P.do === 'jab') f.jab();
        else if (P.do === 'counter' && (f.state === 'idle' || f.state === 'block')) {
          /* counters start from a held block: drop the guard and attack */
          this.guard = 0;
          f.wantBlock = false;
          f.attack(o.k || 'slash', o.sd || 1);
          this.act = null;
        } else if (P.do === 'dodge') {
          f.mx = 0;
          f.mz = -1;
          f.dodge();
        } else if (P.do === 'duck' || P.do === 'back')
          this.evade = {
            do: P.do,
            until: state.now + 0.7,
          };
      }
      if (
        P.done &&
        P.do === 'block' &&
        (you.state === 'windup' || you.state === 'release') &&
        (o.s === 'windup' || o.s === 'release')
      )
        this.guard = max(this.guard, 0.12);
    }
    /* a throw: some guard as soon as they see it drawn back, others react to it in the air */
    if (!L.practice) {
      if (o.s !== 'aim') this.sawAim = false;
      else if (!this.sawAim && o.t > 0.5) {
        this.sawAim = true;
        if (rnd() < L.parry * 0.5) this.guard = max(this.guard, 0.9);
      }
      for (const p of state.thrown) {
        if (p.f.team === f.team || p.t < L.react * 0.7 || p.seen.has(f)) continue;
        /* only a shield stops an arrow */
        if (p.arrow && !f.W.shield) continue;
        const l = hypot(f.x - p.x, f.z - p.z),
          v = hypot(p.vx, p.vz) || 1;
        if (l > (p.arrow ? 12 : 6) || ((f.x - p.x) * p.vx + (f.z - p.z) * p.vz) / (l * v || 1) < 0.95)
          continue;
        p.seen.add(f);
        if (rnd() < L.parry) this.guard = max(this.guard, l / v + 0.25);
      }
    }
    const ev = this.evade && state.now < this.evade.until ? this.evade : null;
    f.duck = !!ev && ev.do === 'duck';
    f.wantBlock = this.guard > 0 && !(f.state === 'windup' && f.atk.mode === 'riposte');
    /* punish a miss or a broken guard, and kick through a held block */
    if (o.s === 'recovery' && this.pun !== o.id) {
      this.pun = o.id;
      if (rnd() < L.pun) this.next = min(this.next, 0.04);
    }
    if (o.gb && !passive) this.next = min(this.next, 0);
    /* bleeding out: nothing to lose, so attack for a second wind */
    if (f.bleed) this.next = min(this.next, 0.3);
    if (
      o.s === 'block' &&
      o.t > 0.5 &&
      dist < 1.72 &&
      f.state === 'idle' &&
      !f.wantBlock &&
      !passive &&
      f.st > 24 &&
      rnd() < L.kick * dt
    ) {
      f.kick();
      this.next = min(this.next, 0.1);
    }
    if (L.practice && ['Kick', 'Punish', 'Around the block'].includes(LESSONS[state.lesson]?.[0]) && !f.gb)
      this.guard = 0.4;
    /* riposte */
    if (f.rip > 0 && f.state === 'block' && this.ripSeen !== you.atk?.id) {
      this.ripSeen = you.atk?.id;
      if (rnd() < L.rip) {
        this.guard = 0;
        f.wantBlock = false;
        this.go('riposte');
      }
    }
    /* attack */
    if (dist > 5.5) {
      if (!this.far) {
        this.far = 1;
        this.chg = !L.practice && rnd() < L.sp * 2.5;
      }
    } else this.far = 0;
    if (this.chg && f.state === 'idle' && dist < 3.4 && f.st > 30 && hypot(f.vx, f.vz) > 4.2) {
      this.chg = false;
      this.go('run');
      return;
    }
    if (
      f.bandages &&
      f.hp < f.maxHp * 0.45 &&
      f.state === 'idle' &&
      dist > (f.bleed ? 3.2 : 4.2) + ext &&
      !L.practice &&
      rnd() < 1.5 * dt
    ) {
      f.bandage();
      return;
    }
    if (f.state === 'bandage' && dist < 2.6 + ext && rnd() < 4 * dt * (L.parry || 0.3)) f.wantBlock = true;
    if (this.hurl(dt, you, dist, passive)) return;
    const reach = dist < 2.05 + ext,
      mates = state.fighters.filter(
        (g) =>
          g !== f &&
          g.team === f.team &&
          !g.dead &&
          ['windup', 'release'].includes(g.state) &&
          hypot(g.x - you.x, g.z - you.z) < 2.6,
      ).length;
    if (
      f.state === 'idle' &&
      !f.wantBlock &&
      this.next <= 0 &&
      reach &&
      !passive &&
      f.st > 22 &&
      mates < (FOES[T.foe].battle ? 2 : 1)
    ) {
      this.go();
    }
    const A = this.act;
    if (A && f.state === 'windup' && f.atk.id === A.id) {
      const q = f.t / f.hd;
      f.hold = A.heavy;
      if (A.trick === 'feint' && q > 0.72) {
        f.feint();
        this.next = 0.06 + rnd() * 0.25;
        this.act = null;
      } else if (A.trick === 'morph' && q > A.at) {
        const k = ['slash', 'over', 'stab'].filter((x) => x !== f.atk.k)[(rnd() * 2) | 0];
        f.attack(k, rnd() < 0.5 ? 1 : -1);
        this.act = {
          id: f.atk.id,
        };
      }
    } else f.hold = false;
    if (f.state === 'release' && this.comboId !== f.atk.id && f.t > f.dur * 0.6) {
      this.comboId = f.atk.id;
      this.next = this.pause();
      if (rnd() < L.combo && dist < 2.3 + ext && f.st > 25) {
        f.attack(['slash', 'slash', 'over', 'stab'][(rnd() * 4) | 0], rnd() < 0.3 ? 1 : -1);
      }
    }
    /* aim, with lagged view of your ducking */
    const k = f.atk?.k;
    let target = bearing(f, you),
      ay = k === 'stab' ? 1.4 : 1.5,
      pm = 0;
    ay *= 1 - 0.34 * o.c;
    /* swing manipulation: chosen at the start of release, never in windup. Accels set a rhythm, drags break it */
    if (f.state === 'release' && f.atk && !f.atk.sp && k !== 'stab') {
      if (this.mmId !== f.atk.id) {
        this.mmId = f.atk.id;
        const c = this.ctr || 0;
        this.mm = rnd() < L.manip ? (rnd() < 0.35 + 0.2 * min(2, c) ? 'drag' : 'accel') : 0;
        if (this.mm === 'drag') this.ctr = max(0, c - 1);
      }
      const g = this.mm === 'accel' ? 1 : this.mm === 'drag' ? (f.t < f.dur * 0.55 ? -1 : 0.35) : 0,
        S = f.atk.s;
      if (k === 'slash') target += g * S * 0.85;
      else pm = -g * 0.32;
    } else if (f.state === 'windup' && f.atk?.mode !== 'riposte' && this.mm) this.mm = 0;
    /* blocking: turn the block toward the incoming blade */
    if (f.state === 'block' && o.tip && o.s === 'release')
      target = Math.atan2(-(lerp(you.x, o.tip[0], 0.7) - f.x), -(lerp(you.z, o.tip[2], 0.7) - f.z));
    if (L.practice && LESSONS[state.lesson]?.[0] === 'Around the block')
      target = f.yaw + clamp(wrap(bearing(f, you) - f.yaw), -0.65 * dt, 0.65 * dt);
    const lim = (f.state === 'release' ? min(1.9 + 0.6 * L.manip, f.turnCap()) : min(5, f.turnCap())) * dt;
    f.yaw += clamp(wrap(target - f.yaw), -lim, lim);
    const pt = clamp(Math.atan2(ay - 1.4 + f.crouch * 0.5, max(0.9, dist)), -0.7, 0.4);
    f.pitch =
      f.state === 'release'
        ? clamp(f.pitch + pm * 3 * dt, -0.7, 0.5)
        : lerp(f.pitch, pt, 1 - Math.exp(-9 * dt));
    /* footwork */
    this.turnT -= dt;
    if (this.turnT < 0) {
      this.turnT = 0.8 + rnd() * 1.8;
      this.turn = rnd() < 0.25 ? 0 : rnd() < 0.5 ? 1 : -1;
      if (dist < 2.8 && f.st > 45 && this.next > 0.3 && rnd() < L.turtle * 0.7)
        this.guard = 0.9 + rnd() * 0.9;
    }
    const ready = this.next < 0.5 && f.st > 22 && !passive,
      want =
        f.state === 'windup' || f.state === 'release'
          ? 1.25 + (f.W.head ? 0.15 : 0)
          : passive
            ? 1.6
            : (ready ? 1.7 : 2.6) + ext,
      e = dist - want;
    f.mz = clamp(e * 2.2, -1, 1);
    if (f.state === 'release' && this.mm) f.mz = this.mm === 'accel' ? 0.8 : f.t < f.dur * 0.5 ? -0.7 : 0.6;
    if (ev && ev.do === 'back') f.mz = -1;
    f.mx = this.turn * (dist < 4 ? 0.6 : 0.1);
    f.sprint = dist > 4.5 || (this.chg && dist > 2.2);
    if (L.practice) f.mx = 0;
    if (this.under && dist > 3) weather(this);
    this.fetch(dist, o);
    this.spread();
  }
  /* your place in the siege, thought over again every couple of seconds */
  station(dt) {
    this.postT = (this.postT || 0) - dt;
    if (!this.at || this.postT < 0 || this.atStage !== state.siege.stage) {
      this.postT = 1.5 + rnd() * 1.5;
      this.atStage = state.siege.stage;
      this.at = post(this.f);
    }
    return this.at;
  }
  /* in the siege, with nobody near enough to fight: go where the objective needs you, or to a place
     given. Bandages and lost weapons are seen to on the way */
  march(dt, to) {
    const f = this.f;
    f.wantBlock = f.hold = f.duck = f.wantThrow = false;
    this.guard = 0;
    this.plan = this.act = this.evade = null;
    if (f.state === 'aim') f.feint();
    this.station(dt);
    /* hurt and under fire: behind something first */
    if (this.under && !to && f.bandages && f.hp < f.maxHp * 0.6 && !(this.hideT > state.now)) {
      this.hide = cover(f, this.under);
      this.hideT = state.now + 4;
    }
    const hide = !to && this.hideT > state.now && f.bandages ? this.hide : null;
    if (
      f.bandages &&
      !to &&
      (!hide || hypot(hide.x - f.x, hide.z - f.z) < 0.8) &&
      f.state === 'idle' &&
      (f.bleed || (f.hp < f.maxHp * 0.5 && f.calm > 1.5)) &&
      rnd() < 2 * dt
    )
      return f.bandage();
    /* your own main weapon lying near: fetch it, unless it has proved out of reach */
    const lost = !to && f.lost[0] && f.can(f.slots[0]) && state.drops.find((d) => d.f === f && d.slot === 0);
    let g = to || hide || this.at;
    if (lost && state.now - lost.at < 14 && hypot(lost.x - f.x, lost.z - f.z) < 8) {
      g = lost;
      if (f.near()?.slot === 0) {
        f.mx = f.mz = 0;
        return f.pickup();
      }
    }
    const D = hypot(g.x - f.x, g.z - f.z),
      [x, z] = route(f.x, f.z, g.x, g.z),
      there = D < 0.6,
      /* standing in place: look out toward the other side */
      head = there ? (attacking(f) ? 0 : Math.PI) : Math.atan2(-(x - f.x), -(z - f.z)),
      off = wrap(head - f.yaw),
      lim = min(5, f.turnCap()) * dt;
    f.yaw += clamp(off, -lim, lim);
    f.pitch = lerp(f.pitch, 0, 1 - Math.exp(-6 * dt));
    f.mz = there ? 0 : clamp(Math.cos(off), 0, 1);
    f.mx = 0;
    f.sprint = D > 2.5 && abs(off) < 0.5;
    /* held up by a crowd or a corner: step aside for a moment */
    this.wasT = (this.wasT || 0) + dt;
    if (this.wasT > 0.8) {
      if (this.was && !there && D > 1.5 && hypot(f.x - this.was[0], f.z - this.was[1]) < 0.5) {
        this.aside = state.now + 0.6;
        this.turn = rnd() < 0.5 ? 1 : -1;
      }
      this.was = [f.x, f.z];
      this.wasT = 0;
    }
    if (this.aside > state.now) {
      f.mx = this.turn;
      f.mz = 0.2;
      f.sprint = false;
    }
    if (this.under && !there) weather(this);
    this.spread();
  }
  /* throwing: javelins, throwing axes and mallets often, belt knives now and then, at someone out of
     reach with no teammate in the way. Aim errs more the slower the fighter's reactions */
  hurl(dt, you, dist, passive) {
    const f = this.f,
      L = this.L;
    if (f.state === 'aim') {
      f.wantThrow = false;
      if (dist < 1.8 || passive) f.feint();
      const t = dist / speed(f.w),
        q = { x: you.x + you.vx * t * 0.7, z: you.z + you.vz * t * 0.7 },
        lim = 4 * dt;
      f.yaw += clamp(wrap(bearing(f, q) + this.err - f.yaw), -lim, lim);
      f.pitch = lerp(f.pitch, Math.atan2(1.2 - 1.62, max(1, dist)), 1 - Math.exp(-9 * dt));
      f.mz = 0.2;
      f.mx = this.turn * 0.4;
      f.sprint = false;
      return true;
    }
    if (f.state !== 'idle' || f.wantBlock || passive || L.practice || f.st < 35) return false;
    const thrower = ['javelin', 'throwaxe', 'mallet'].includes(f.w);
    if (dist < (thrower ? 3 : 4) || dist > 9 || abs(wrap(bearing(f, you) - f.yaw)) > 0.4) return false;
    if (!thrower && f.knives < 1) return false;
    if (rnd() > (thrower ? 1.4 : 0.12) * dt) return false;
    const [fx, fz] = f.dir();
    for (const g of state.fighters) {
      if (g === f || g.dead || g.team !== f.team) continue;
      const a = (g.x - f.x) * fx + (g.z - f.z) * fz;
      if (a > 0 && a < dist && abs((g.x - f.x) * fz - (g.z - f.z) * fx) < 0.8) return false;
    }
    this.err = (rnd() * 2 - 1) * 0.3 * L.react;
    f.aim(!thrower);
    this.act = null;
    return f.state === 'aim';
  }
  /* disarmed, or after a throw: go back for the main weapon when there is room, and pick it up when nobody is swinging */
  fetch(dist, o) {
    const f = this.f;
    if (
      !f.lost[0] ||
      !f.can(f.slots[0]) ||
      this.L.practice ||
      f.state === 'windup' ||
      f.state === 'release' ||
      f.wantBlock
    )
      return;
    const d = state.drops.find((x) => x.f === f && x.slot === 0);
    if (!d) return;
    const dx = d.x - f.x,
      dz = d.z - f.z,
      l = hypot(dx, dz) || 0.01;
    if (l > 8 || o.s === 'windup' || o.s === 'release') return;
    if (f.near()?.slot === 0) {
      f.mx = f.mz = 0;
      f.pickup();
      return;
    }
    const [fx, fz] = f.dir(),
      k = dist > 2.6 || l < 1.6 ? 1 : 0.5;
    f.mz = lerp(f.mz, clamp((dx * fx + dz * fz) / l, -1, 1), k);
    f.mx = lerp(f.mx, clamp((dz * fx - dx * fz) / l, -1, 1), k);
    f.sprint = false;
  }
  /* keep elbow room from teammates */
  spread() {
    const f = this.f,
      [fx, fz] = f.dir();
    for (const g of state.fighters) {
      if (g === f || g.dead || g.team !== f.team) continue;
      const dx = f.x - g.x,
        dz = f.z - g.z,
        l = hypot(dx, dz) || 0.01;
      if (l < 1.9) {
        const k = ((1.9 - l) / l) * 0.8;
        f.mz = clamp(f.mz + (dx * fx + dz * fz) * k, -1, 1);
        f.mx = clamp(f.mx + (dz * fx - dx * fz) * k, -1, 1);
      }
    }
  }
  go(mode) {
    const f = this.f,
      L = this.L,
      k = ['slash', 'slash', 'over', 'stab'][(rnd() * 4) | 0];
    if (mode !== 'riposte' && f.st > 45 && rnd() < L.sp) {
      f.special();
      this.act = null;
      this.next = this.pause();
      return;
    }
    f.attack(k, rnd() < 0.55 ? 1 : -1);
    if (f.state !== 'windup') return;
    const r = rnd();
    this.act = {
      id: f.atk.id,
      at: 0.55 + rnd() * 0.35,
      heavy: mode !== 'riposte' && rnd() < L.heavy,
      trick: mode === 'riposte' ? 0 : r < L.feint ? 'feint' : r < L.feint + L.morph ? 'morph' : 0,
    };
    this.next = this.pause();
  }
}
