import { state } from '../core/state.js';
import { blocked, confine } from '../game/world.js';
import { FOES } from './foes.js';
import { RIPOSTE_WINDOW, bearing, inBox, parry, strike } from './hits.js';
import {
  BEAT,
  BOWA,
  BOWI,
  GUARD,
  IDLE,
  ROLL,
  SGUARD,
  UPR,
  XBOWA,
  XBOWI,
  XBOWR,
  blend,
  flow,
  out,
  swing,
  zoneAt,
} from './poses.js';
import {
  BANDAGE,
  BLEED,
  DISARM,
  HEAL,
  HEALT,
  HOLD,
  HP,
  OVERKILL,
  PICKR,
  CRATER,
  RESTOCK,
  PICKUP,
  STEADY,
  STUMP,
  THROW,
  WEAPONS,
  WIND,
  WINDHP,
  flies,
  oneArm,
  severs,
} from './weapons.js';
import { launch, loose } from './throw.js';
import { CLASSES } from './classes.js';
import { T } from '../core/settings.js';
import { emit } from '../core/state.js';
import { PI, abs, clamp, cos, ease, hypot, lerp, max, min, rnd, sin, wrap } from '../core/util.js';

let uid = 1;
export class Fighter {
  constructor(o) {
    Object.assign(
      this,
      {
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        yaw: 0,
        pitch: 0,
        hp: HP,
        maxHp: HP,
        st: 100,
        state: 'idle',
        t: 0,
        dur: 0,
        atk: null,
        pose: [...IDLE],
        from: [...IDLE],
        mx: 0,
        mz: 0,
        sprint: false,
        wantBlock: false,
        duck: false,
        crouch: 0,
        rip: 0,
        rest: 0,
        queue: null,
        hold: false,
        dodgeCd: 0,
        walk: 0,
        fall: 0,
        kickT: 0,
        blade: null,
        w: 'long',
        sp: [-0.3, 1.1, 0.34],
        pull: 0,
        seed: rnd() * 9,
        hurtSide: 1,
        an: {
          tw: 0,
          ln: 0.05,
          hz: 0,
          dip: 0,
          st: 0,
          sd: 1,
          rl: 0,
          run: 0,
          turn: 0,
          hop: 0,
          vw: 0,
          pl: 0,
        },
        dd: [0, 0],
        lastYaw: 0,
        hitA: null,
        fallDir: [0, 1],
        drag: 0,
        safe: 0,
        kills: 0,
        deaths: 0,
        bandages: 1,
        heal: 0,
      },
      o,
    );
    if (!this.slots) this.slots = [this.w, 'short'];
    /* the slot in hand, and which slots' weapons are on the ground */
    this.slot = 0;
    this.lost = [false, false];
    /* the arm that is gone (0 the right, 1 the left, null neither), and the bleeding it causes */
    this.armless = null;
    this.bleed = null;
    /* the class sets health, the top of the stamina bar and pace; a fighter given its own health
       (a duel opponent's level) keeps it */
    this.cls ??= 'knight';
    const C = CLASSES[this.cls];
    this.maxSt = C.stamina;
    this.knives = C.knives || 0;
    this.wantThrow = false;
    this.ammo = WEAPONS[this.slots[0]].ammo || 0;
    this.loaded = true;
    this.sway = [0, 0];
    if (o.st === undefined) this.st = this.maxSt;
    if (o.hp === undefined) this.hp = this.maxHp = C.hp;
    this.poseNow();
  }
  get C() {
    return CLASSES[this.cls];
  }
  get W() {
    return WEAPONS[this.w];
  }
  /* can this fighter hold it: anything with two arms, a one-handed weapon with one */
  can(w) {
    return this.armless === null || oneArm(w);
  }
  has(i) {
    return !this.lost[i] && this.can(this.slots[i]);
  }
  /* weapon slots: the main weapon and a sidearm. Switching takes a moment and only works when you are not swinging */
  swap(i) {
    if (!this.has(i) || (this.slot === i && !this.W.item)) return;
    if (!['idle', 'block', 'lock', 'draw', 'reload', 'restock'].includes(this.state)) return;
    this.slot = i;
    this.w = this.slots[i];
    this.hold = false;
    this.wantBlock = false;
    this.set('swap', 0.45);
    emit('swap', {
      f: this,
    });
  }
  /* a blow you had no stamina left to block knocks the weapon out of your hands. It lands behind you
     or to a side; you stagger, then draw what you have left (see step) */
  disarm(by) {
    this.letGo(by);
    this.opened(DISARM);
    this.st = min(45, this.maxSt);
  }
  /* the weapon in hand falls to the ground */
  letGo(by) {
    const a = Math.atan2(this.x - by.x, this.z - by.z) + (rnd() < 0.5 ? -1 : 1) * (0.4 + rnd() * 0.9),
      l = 1.1 + rnd() * 0.8;
    let x = this.x + sin(a) * l,
      z = this.z + cos(a) * l;
    /* not through a wall, and on the ground you can walk on */
    const at = { x, z };
    if (blocked(this.x, this.z, x, z)) Object.assign(at, { x: this.x, z: this.z });
    confine(at, 0.4);
    ({ x, z } = at);
    const knife = this.w === 'throwknife';
    state.drops.push({
      f: this,
      slot: knife ? -1 : this.slot,
      w: this.w,
      x0: this.x,
      z0: this.z,
      x,
      z,
      yaw: rnd() * PI * 2,
      at: state.now,
    });
    if (knife) this.knives--;
    else this.lost[this.slot] = true;
    this.w = 'fists';
    this.hold = false;
  }
  /* a blow that would only just have killed takes an arm instead: the one on the side it struck. Both
     hands' weapon falls, or the sword arm's; you go on with what one hand can hold, and bleed.
     Returns whether it did. It happens once a life; the practice partner keeps its arms */
  maim(by, p, zone, w, k, haft) {
    if (
      zone !== 'body' ||
      this.lord ||
      this.armless !== null ||
      this.hp <= -OVERKILL ||
      by.team === this.team ||
      FOES[T.foe].practice ||
      !severs(w, k, haft)
    )
      return false;
    const i = (p[0] - this.x) * cos(this.yaw) - (p[2] - this.z) * sin(this.yaw) > 0 ? 0 : 1;
    this.armless = i;
    this.hp = STUMP;
    this.heal = 0;
    this.bleed = { t: BLEED, dealt: 0, by };
    if (this.w !== 'fists' && (i === 0 || !this.can(this.w))) this.letGo(by);
    /* thrown back out of the next swing's reach, more or less */
    const l = hypot(this.x - by.x, this.z - by.z) || 1;
    this.vx += ((this.x - by.x) / l) * 3;
    this.vz += ((this.z - by.z) / l) * 3;
    emit('maim', {
      f: by,
      d: this,
      i,
      p,
      dir: [this.hitA.x, this.hitA.z],
    });
    return true;
  }
  /* damage you deal while bleeding out earns a second wind */
  dealt(n) {
    if (!this.bleed || this.dead) return;
    this.bleed.dealt += n;
    if (this.bleed.dealt < WIND) return;
    this.bleed = null;
    this.hp = max(this.hp, WINDHP);
    emit('wind', {
      f: this,
    });
  }
  /* your own weapon lying within reach, once it has landed */
  near() {
    const l = state.drops.filter(
      (d) =>
        d.f === this && this.can(d.w) && state.now - d.at > 0.5 && hypot(d.x - this.x, d.z - this.z) < PICKR,
    );
    return l.find((d) => d.slot >= 0) || l[0];
  }
  /* throw: draw back and aim for as long as wantThrow holds, then let go. Throws the weapon in hand,
     or a knife from the belt, which goes in the hand for as long as it takes */
  aim(knife) {
    if (!['idle', 'block', 'lock'].includes(this.state) || this.st < THROW) return;
    if (knife) {
      if (this.knives < 1) return;
      this.w = 'throwknife';
    } else if (!this.W.throw || this.W.item) return;
    this.wantBlock = false;
    this.hold = false;
    this.wantThrow = true;
    this.set('aim', HOLD + T.hold + this.W.tw);
    emit('windup', {
      f: this,
    });
  }
  toss() {
    const knife = this.w === 'throwknife';
    this.spend(THROW);
    launch(this, knife ? -1 : this.slot);
    if (knife) this.knives--;
    else this.lost[this.slot] = true;
    /* the pose the next state starts from belongs to an empty hand */
    this.w = 'fists';
    this.set('toss', 0.4);
    emit('throw', {
      f: this,
    });
  }
  /* let an arrow go, drawn to c (0 to 1): a weak draw is slower and does less */
  shoot(c) {
    this.ammo--;
    this.loaded = false;
    loose(this, 0.35 + 0.65 * c);
    emit('shoot', {
      f: this,
      c,
    });
  }
  /* a full draw held too long: the aim itself wanders, so the arrow still goes where you see it point */
  wander(dt) {
    if (this.W.load) return;
    const over = this.t - this.dur - STEADY,
      k = over > 0 ? 0.012 * min(1, over / 1.5) + 0.012 * clamp((25 - this.st) / 25, 0, 1) : 0,
      n = [k * sin(this.t * 2.3 + this.seed), k * sin(this.t * 3.1 + this.seed * 2)];
    this.yaw += n[0] - this.sway[0];
    this.pitch += n[1] - this.sway[1];
    this.sway = n;
    if (over > 0) this.spend(12 * dt);
  }
  /* raise a guard? Not with a bow in hand: there the same button looks closer */
  get guards() {
    return this.wantBlock && !this.W.bow;
  }
  /* the supply crate within reach, for someone short of arrows. Anyone may use any crate */
  crate() {
    if (!(this.ammo < (WEAPONS[this.slots[0]].ammo || 0))) return;
    return state.crates.find((c) => hypot(c.x - this.x, c.z - this.z) < CRATER);
  }
  /* what the pick up key would do here: 'crate', 'drop' or nothing. The nearer of the two */
  reachable() {
    const c = this.crate(),
      d = this.near(),
      far = (o) => (o ? hypot(o.x - this.x, o.z - this.z) : Infinity);
    return !c && !d ? null : far(c) < far(d) ? 'crate' : 'drop';
  }
  /* pick it up: takes PICKUP seconds, or RESTOCK standing still at a crate. A hit or a block stops it */
  pickup() {
    const what = this.reachable();
    if (!['idle', 'block', 'lock'].includes(this.state) || !what) return;
    this.wantBlock = false;
    this.hold = false;
    if (what === 'crate') this.set('restock', RESTOCK);
    else this.set('pickup', PICKUP);
  }
  /* bandage: one per life. Takes BANDAGE seconds with the weapon lowered; a hit or a block stops it. Then heals HEAL over HEALT seconds, until you are hit */
  bandage() {
    if (this.bandages < 1 || this.hp >= this.maxHp || !['idle', 'block'].includes(this.state)) return;
    this.wantBlock = false;
    this.set('bandage', BANDAGE);
    emit('bandage', {
      f: this,
    });
  }
  respawn(x, z, yaw, sl) {
    Object.assign(this, {
      x,
      z,
      yaw,
      w: sl[0],
      slots: sl,
      slot: 0,
      lost: [false, false],
      armless: null,
      bleed: null,
      knives: this.C.knives || 0,
      ammo: WEAPONS[sl[0]].ammo || 0,
      loaded: true,
      wantThrow: false,
      bandages: 1,
      heal: 0,
      vx: 0,
      vz: 0,
      pitch: 0,
      hp: this.maxHp,
      st: this.maxSt,
      state: 'idle',
      t: 0,
      dur: 0,
      atk: null,
      queue: null,
      fall: 0,
      rip: 0,
      crouch: 0,
      hold: false,
      wantBlock: false,
      pose: [...IDLE],
      from: [...IDLE],
    });
    state.drops = state.drops.filter((d) => d.f !== this);
    state.thrown = state.thrown.filter((d) => d.f !== this);
    this.poseNow();
    emit('swap', {
      f: this,
    });
  }
  stat(a) {
    return a.sp ? this.W.sp : this.W[a.k];
  }
  /* when the weapon stops going back and starts coming forward: late in the windup, so the whole forward swing is the release */
  get turn() {
    return lerp(this.hd, this.dur, 0.42);
  }
  /* a spear's slash is a low stab: it moves (winds up, turns, leans) like a stab */
  get lowStab() {
    return this.atk?.k === 'slash' && !this.atk.sp && !!this.W.y?.low;
  }
  get dead() {
    return this.state === 'dead';
  }
  set(s, dur = 0) {
    this.gb = false;
    this.state = s;
    this.t = 0;
    this.dur = dur;
    this.from = [...this.pose];
  }
  spend(n) {
    this.st = max(0, this.st - n);
    this.rest = 0.8;
  }
  dir() {
    return [-sin(this.yaw), -cos(this.yaw)];
  }
  /* attack input: starts, morphs, combos or ripostes depending on the current state */
  attack(k, s) {
    if (this.W.bow) return;
    const st = this.state;
    if (st === 'idle' || st === 'block') {
      this.begin(k, s, this.rip > 0 ? 'riposte' : 'normal');
      /* only an attack started from a held block can counter (as in Chivalry 2) */
      this.atk.fromBlock = st === 'block';
      return;
    }
    /* feint: switch to a different attack at any point before the grunt, once per attack, also from a held attack, a riposte or a counter (a riposte keeps its auto-parry) */
    if (st === 'windup') {
      if (!this.canFeint() || (this.atk.k === k && this.atk.s === s) || this.st < 7) return;
      const { gt, fromBlock } = this.atk;
      this.spend(7);
      this.begin(k, s, 'morph');
      this.atk.fe = true;
      this.atk.gt = gt;
      this.atk.fromBlock = fromBlock;
      emit('morph', {
        f: this,
      });
      return;
    }
    if (['release', 'recovery', 'flinch', 'lock', 'feint', 'dodge', 'kick', 'jab'].includes(st))
      this.queue = {
        k,
        s,
        t: state.now,
        b: this.nb,
      };
  }
  /* chain the queued attack straight on: no recovery, and the side alternates as hitKey chose */
  combo() {
    const q = this.queue;
    this.spend(5);
    this.begin(q.k, q.s, 'combo', q.sp);
    emit('combo', {
      f: this,
    });
  }
  canFeint() {
    const a = this.atk;
    return this.state === 'windup' && !a.go && !a.sp && !a.run && !a.fe;
  }
  /* special: slow, very strong, can be blocked but not feinted, cancelled or countered */
  special() {
    if (this.W.bow || this.st < 20) return;
    const k = this.W.sp[4],
      st = this.state;
    if (st === 'idle' || st === 'block') this.begin(k, 1, 'normal', true);
    else if (['release', 'recovery', 'flinch', 'lock', 'feint', 'dodge', 'kick', 'jab'].includes(st))
      this.queue = {
        k,
        s: 1,
        t: state.now,
        sp: true,
      };
  }
  begin(k, s, mode, sp) {
    /* a combo winds up exactly like an opening attack: it replaces the recovery of the swing before
       it (as in Chivalry 2) instead of adding to it */
    const w = sp
        ? this.W.sp[0] + T.hold
        : (mode === 'riposte' ? 0.12 : mode === 'morph' ? 0.25 + T.hold : HOLD + T.hold) + this.W[k][0],
      h = sp ? w - 0.22 : w - this.W[k][0];
    if (sp) this.spend(18);
    this.atk = {
      k,
      s,
      b: this.queue ? this.queue.b : this.nb,
      mode,
      sp: !!sp,
      gt: mode === 'riposte' ? state.now + 0.5 : 0,
      heavy: false,
      hit: new Set(),
      id: uid++,
      at: state.now,
    };
    /* sprint attack: started while running flat out. Lunges, hits harder, can't be feinted, recovers slowly */
    if (mode === 'normal' && !sp && this.sprint && hypot(this.vx, this.vz) > 4.2 && this.st >= 15) {
      this.atk.run = true;
      this.spend(12);
    }
    this.queue = null;
    this.rip = 0;
    this.hd = h;
    this.heldBlock = this.wantBlock;
    this.set('windup', w);
    if (mode === 'riposte')
      emit('riposte', {
        f: this,
      });
    emit('windup', {
      f: this,
    });
  }
  feint(block) {
    if (['draw', 'aim', 'reload', 'restock'].includes(this.state)) {
      this.hold = false;
      this.set('lock', 0.12);
      return;
    }
    const a = this.atk;
    if (
      this.state !== 'windup' ||
      a.go ||
      a.sp ||
      a.run ||
      a.fe ||
      a.mode === 'riposte' ||
      this.st < (block ? 12 : 6)
    )
      return;
    this.spend(block ? 12 : 6);
    emit('feint', {
      f: this,
    });
    this.fk = [a.k, a.s];
    block ? this.set('block') : this.set('feint', 0.2);
    this.atk = null;
  }
  /* kicks and jabs also come out of a feint */
  free() {
    return this.state === 'idle' || this.state === 'block' || this.canFeint();
  }
  kick() {
    if (!this.free() || this.st < 10) return;
    this.spend(10);
    this.set('kick', 0.85);
    this.atk = {
      hit: new Set(),
    };
    emit('kick', {
      f: this,
    });
  }
  jab() {
    if (!this.free() || this.st < 12) return;
    this.spend(12);
    this.set('jab', 0.55);
    this.atk = {
      hit: new Set(),
    };
    emit('kick', {
      f: this,
    });
  }
  dodge() {
    if (!['idle', 'block', 'reload'].includes(this.state) || this.st < 15 || this.dodgeCd > 0) return;
    this.spend(15);
    this.dodgeCd = 0.7;
    const l = hypot(this.mx, this.mz);
    let mx = this.mx,
      mz = this.mz;
    if (l < 0.1) {
      mx = 0;
      mz = -1;
    } else {
      mx /= l;
      mz /= l;
    }
    const [fx, fz] = this.dir();
    this.vx = (fx * mz - fz * mx) * 7;
    this.vz = (fz * mz + fx * mx) * 7;
    this.dd = [mx, mz];
    this.set('dodge', 0.32);
    emit('dodge', {
      f: this,
    });
  }
  turnCap() {
    const s = this.state;
    return s === 'release'
      ? (this.atk.sp ? 1.3 : this.atk.k === 'stab' || this.lowStab ? 1.7 : 2.7) * T.turn
      : s === 'flinch'
        ? 5
        : s === 'kick' || s === 'jab'
          ? 2
          : s === 'block'
            ? 4.5 * (this.W.shield ? 1.15 : 1)
            : 40;
  }
  poseNow() {
    const p = this.state === 'windup' || this.state === 'release' ? this.atk : null,
      q = this.dur ? clamp(this.t / this.dur, 0, 1) : 1;
    const bow = this.W.bow,
      rest = this.W.load ? XBOWI : bow ? BOWI : IDLE,
      st = this.state;
    this.pull = st === 'draw' ? ease(clamp(this.t / this.dur, 0, 1)) : 0;
    if ((bow && st === 'draw') || st === 'loose')
      this.pose = blend(this.from, this.W.load ? XBOWA : BOWA, ease(min(1, this.t / 0.22)));
    else if (st === 'reload') this.pose = blend(this.from, XBOWR, ease(min(1, this.t / 0.3)));
    else if (this.state === 'windup') {
      const back = p.k === 'stab' || this.lowStab ? 0.26 : this.W.cb[p.k === 'over' ? 1 : 0],
        h0 = p.heavy ? p.h0 : this.turn,
        f = this.from;
      if (this.t < this.turn) {
        /* drawing back: never stops moving. A heavy keeps straining further back and shakes */
        const c = min(1, this.t / h0),
          x = p.heavy ? clamp((this.t - h0) / HOLD, 0, 1) : p.sp ? c * c : 0,
          u = 0.45 * c + 0.55 * ease(c),
          g = swing(p.k, p.s, -back * (p.sp ? 1.35 : 1 + 0.3 * x), this.W.y);
        const turn = (1 - (f[3] * g[3] + f[4] * g[4] + f[5] * g[5])) / 2,
          rip = p.mode === 'riposte',
          k = rip
            ? 0.85
            : p.mode === 'morph'
              ? max(0.7, min(1, turn * 1.7))
              : p.mode === 'combo'
                ? min(0.9, turn * 1.3)
                : 0;
        if (k > 0) {
          const m = blend(blend(f, g, 0.5), rip ? BEAT : ROLL, k);
          this.pose = blend(blend(f, m, u), blend(m, g, u), u);
        } else this.pose = blend(f, g, u);
        if (x > 0) {
          const z = sin(this.t * 52) * 0.007 * x;
          this.pose[0] += z;
          this.pose[4] += z * 2;
        }
        this.top = [...this.pose];
      } else {
        /* windup: the weapon comes forward, faster and faster, into the release */
        const c = clamp((this.t - this.turn) / max(0.03, this.dur - this.turn), 0, 1),
          b = back * (p.sp ? 1.35 : p.heavy ? 1.3 : 1);
        this.pose = blend(
          this.top || this.from,
          swing(p.k, p.s, -b * (1 - c ** 1.3), this.W.y),
          min(1, c * 3),
        );
      }
    } else if (st === 'feint') {
      const g = swing(this.fk[0], this.fk[1], 0.13, this.W.y),
        m = blend(this.from, g, out(min(1, this.t / 0.06)));
      this.pose = this.t < 0.06 ? m : blend(m, ROLL, ease(min(1, (this.t - 0.06) / 0.14)));
    } else if (this.state === 'release') this.pose = swing(p.k, p.s, flow(q), this.W.y);
    else if (this.state === 'block')
      this.pose = blend(this.from, this.W.shield ? SGUARD : GUARD, ease(min(1, this.t / 0.1)));
    else if (st === 'recovery' && this.atk?.k) {
      const a = this.atk,
        c = this.bounced ? 0.13 : this.W.y.h,
        e = this.bounced
          ? swing(a.k, a.s, max(-0.05, this.uEnd - 0.5), this.W.y)
          : swing(a.k, a.s, a.k === 'stab' ? 1 : this.W.y.f, this.W.y),
        m = blend(this.from, e, out(min(1, this.t / c)));
      if (this.t < c) this.pose = m;
      else {
        const q2 = clamp((this.t - c) / (this.dur - c), 0, 1),
          u2 = blend(m, UPR, ease(min(1, q2 / 0.6)));
        this.pose = q2 < 0.6 ? u2 : blend(u2, IDLE, ease((q2 - 0.6) / 0.4));
      }
    } else if (st === 'flinch' && this.gb) {
      const z = sin(this.t * 9) * 0.04,
        m = blend(this.from, [0.6, 1.5 + z, 0.02, 0.72, 0.5, -0.35], out(min(1, this.t / 0.1))),
        e = ease(clamp((this.t - this.dur * 0.45) / (this.dur * 0.3), 0, 1));
      this.pose = blend(
        blend(m, [0.46, 0.95 + z, 0.2, 0.75, -0.35, 0.4], e),
        IDLE,
        ease(clamp((this.t - this.dur * 0.82) / (this.dur * 0.18), 0, 1)),
      );
    } else if (st === 'bandage') {
      this.pose = blend(
        this.from,
        this.W.one ? [0.38, 0.98, 0.3, 0.25, -0.55, 0.8] : [0.34, 1.02, 0.34, 0.2, -0.62, 0.76],
        ease(min(1, this.t / 0.25)),
      );
    } else if (st === 'aim') {
      /* a spear is held level by the ear, anything else cocked back over the shoulder */
      const c = min(1, this.t / this.dur),
        g = flies(this.w)
          ? [0.32, 1.66, lerp(0.1, -0.22, ease(c)), -0.04, 0.06, 1]
          : [this.W.one ? 0.34 : 0.46, this.W.one ? 1.62 : 1.8, lerp(0.1, -0.12, ease(c)), 0.16, 0.78, -0.6];
      this.pose = blend(this.from, g, ease(min(1, c / 0.6)));
    } else if (st === 'toss') {
      const g = [0.06, 1.36, 0.74, -0.2, -0.35, 0.9];
      this.pose = blend(
        blend(this.from, g, out(min(1, this.t / 0.1))),
        IDLE,
        ease(clamp((this.t - 0.2) / 0.2, 0, 1)),
      );
    } else if (st === 'pickup' || st === 'restock') {
      /* reach down, then come back up */
      const q2 = this.t / this.dur;
      this.pose = blend(this.from, [0.3, 0.5, 0.5, 0.2, -0.6, 0.77], ease(min(1, q2 / 0.6)));
    } else if (st === 'flinch') {
      const g = this.hurtSide < 0 ? [0.05, 1.02, 0.36, -0.72, 0.2, 0.5] : [0.44, 1.0, 0.22, 0.85, 0.15, 0.35],
        m = blend(this.from, g, out(min(1, this.t / 0.1)));
      this.pose =
        this.t < 0.1 ? m : blend(m, rest, ease(clamp((this.t - 0.22) / max(0.1, this.dur - 0.22), 0, 1)));
    } else if (this.state === 'dead')
      this.pose = blend(this.from, [0.4, 0.8, 0.3, 0.9, -0.1, 0.4], ease(min(1, this.t / 0.4)));
    else if (st === 'jab' && !this.W.shield)
      this.pose = blend(this.from, [0.34, 1.2, 0.2, 0.3, 0.9, 0.1], ease(min(1, this.t / 0.12)));
    else {
      this.pose = blend(this.from, rest, ease(min(1, this.t / 0.25)));
      const R = this.an.run;
      if (R > 0.01 && !this.dead) {
        const g = sin(this.walk),
          c = abs(cos(this.walk)),
          sp = this.W.load
            ? [0.28, 1.1, 0.2 + 0.05 * g, -0.5, 0.45, 0.74]
            : bow
              ? [-0.26, 1.02, 0.26 + 0.09 * g, 0.25, 0.8, 0.5]
              : this.W.one
                ? [0.36, 1.02 + 0.03 * c, 0.12 - 0.13 * g, 0.2, 0.6, -0.55]
                : [0.27, 1.16 + 0.03 * c, 0.2 - 0.05 * g, 0.16, 0.72, -0.62];
        this.pose = blend(this.pose, sp, ease(R) * min(1, this.t / 0.2));
      }
      const b = sin(state.now * 2.1 + this.seed);
      this.pose[1] += 0.011 * b;
      this.pose[4] += 0.012 * b;
    }
    if (this.W.shield) {
      const g = this.gb
        ? [-0.64, 1.32, 0.04]
        : st === 'block'
          ? [-0.07, 1.3, 0.56]
          : st === 'jab'
            ? this.t < 0.11
              ? [-0.24, 1.28, 0.2]
              : this.t < 0.28
                ? [-0.04, 1.38, 1.02]
                : [-0.2, 1.2, 0.4]
            : st === 'windup' || st === 'release'
              ? [-0.38, 1.12, 0.16]
              : this.an.run > 0.3
                ? [-0.34, 1.08, 0.2 + 0.12 * sin(this.walk)]
                : [-0.3, 1.1, 0.34];
      this.sp = this.sp.map((v, i) => lerp(v, g[i], st === 'jab' ? 0.24 : 0.13));
    }
    this.hilt();
  }
  /* where the weapon is in the world, held as the pose has it */
  hilt() {
    const h = this.pose,
      L = this.W.len,
      c = this.crouch * 0.5,
      a = this.world(h[0], h[1], h[2], c),
      b = this.world(h[0] + h[3] * L, h[1] + h[4] * L, h[2] + h[5] * L, c);
    this.blade = [a, b];
  }
  /* weapon space to world, pitched around the shoulders */
  world(x, y, z, drop = 0) {
    const cp = cos(this.pitch),
      sp = sin(this.pitch),
      yy = y - 1.42,
      Y = 1.42 + yy * cp + z * sp,
      Z = z * cp - yy * sp,
      sy = sin(this.yaw),
      cy = cos(this.yaw);
    return [this.x + cy * x - sy * Z, Y - drop, this.z - sy * x - cy * Z];
  }
  /* whole-body motion, drawn only: twist, lean, hips, knees and the lunging foot */
  animate(dt) {
    const a = this.atk,
      s = this.state,
      q = this.dur ? clamp(this.t / this.dur, 0, 1) : 1,
      k = this.lowStab ? 'stab' : a?.k,
      S = a?.s || 1,
      A = this.an;
    const sY = sin(this.yaw),
      cY = cos(this.yaw),
      vf = -(this.vx * sY + this.vz * cY),
      vr = this.vx * cY - this.vz * sY,
      spd = hypot(vf, vr);
    let tw = 0,
      ln = 0.05,
      hz = 0,
      dip = 0.02,
      st = 0,
      v = 11,
      rl = 0;
    const free = s === 'idle' || s === 'lock' || s === 'loose',
      run = free && this.sprint && vf > 3.3 ? 1 : 0;
    if (free || s === 'block' || s === 'draw') {
      ln += clamp(vf, -2.2, 3) * 0.035 + run * 0.2;
      rl = -clamp(vr, -2.5, 2.5) * 0.045;
      dip += 0.015 * min(spd, 3) + run * 0.03;
      if (this.crouch > 0.5 && vf < -0.4) ln -= 0.75;
    }
    A.run = lerp(A.run, run, 1 - Math.exp(-9 * dt));
    A.turn = lerp(A.turn, min(8, abs(wrap(this.yaw - this.lastYaw)) / dt), 1 - Math.exp(-12 * dt));
    if (s === 'release' && a && !a.sp)
      a.mv =
        (a.mv || 0) +
        (k === 'over'
          ? -(this.pitch - (this.lp ?? this.pitch))
          : k === 'slash'
            ? wrap(this.yaw - this.lastYaw) * S
            : 0);
    this.lp = this.pitch;
    this.lastYaw = this.yaw;
    A.hop = s === 'dodge' ? sin(q * PI) * 0.1 : lerp(A.hop, 0, 0.2);
    const Y = this.W.y?.m || 1;
    if (s === 'windup') {
      const c = min(1, this.t / (a.heavy ? a.h0 : this.turn)),
        x = a.sp ? c : a.heavy ? clamp((this.t - a.h0) / HOLD, 0, 1) : 0,
        m = Y * (1 + 0.28 * x),
        f = ease(clamp((this.t - this.turn) / max(0.03, this.dur - this.turn), 0, 1));
      v = 22;
      A.sd = S;
      if (k === 'slash') {
        tw = lerp(1.0 * c * m, 0.62, f) * S;
        ln = lerp(-0.06 * c, 0.13, f);
        hz = lerp(-0.11 * c, 0.06, f);
        dip = lerp(0.08 * c, 0.08, f);
        st = lerp(-0.07 * c, 0.2, f);
      } else if (k === 'over') {
        tw = lerp(0.34 * c, 0.22, f) * S;
        ln = lerp(-0.36 * c * m, 0.02, f);
        hz = lerp(-0.12 * c, 0.06, f);
        dip = lerp(0.03 * c, 0.05, f);
        st = lerp(-0.08 * c, 0.22, f);
      } else {
        tw = lerp(0.85 * c * m, 0.3, f) * S;
        ln = lerp(0.02, 0.16, f);
        hz = lerp(-0.17 * c, 0.06, f);
        dip = lerp(0.12 * c, 0.12, f);
        st = lerp(-0.08 * c, 0.28, f);
      }
    }
    if (s === 'windup' && a.mode === 'morph' && this.t < 0.13) {
      v = 26;
      hz = 0.12;
      dip = 0.13;
      ln = 0.16;
      tw *= -0.4;
      st = 0.14;
    } /* sell the first attack, then re-coil */ else if (
      s === 'windup' &&
      a.mode === 'riposte' &&
      this.t < 0.1
    ) {
      v = 30;
      hz = 0.14;
      ln = 0.15;
      st = 0.18;
      dip = 0.08;
    } else if (s === 'feint') {
      v = 24;
      const f = this.t < 0.06;
      hz = f ? 0.12 : -0.06;
      ln = f ? 0.16 : -0.06;
      dip = 0.06;
      tw = f ? -0.2 * this.fk[1] : 0.15;
    } else if (s === 'release') {
      const u = flow(q),
        g = ease(min(1, q * 2.2));
      v = 30;
      if (k === 'slash') {
        tw = lerp(0.62, -0.9, u) * S;
        ln = 0.17;
        hz = lerp(0.06, 0.17, g);
        dip = 0.1;
        st = lerp(0.2, 0.27, g);
      } else if (k === 'over') {
        tw = lerp(0.22, -0.25, u) * S;
        ln = lerp(0.02, 0.6, u);
        hz = lerp(0.06, 0.18, g);
        dip = lerp(0.05, 0.16, u);
        st = lerp(0.22, 0.3, g);
      } else {
        tw = lerp(0.3, -0.6, g) * S;
        ln = lerp(0.16, 0.28, g);
        hz = lerp(0.06, 0.23, g);
        dip = 0.13;
        st = lerp(0.28, 0.4, g);
      }
    } else if (s === 'recovery') {
      v = 6;
      const hang = this.W.y?.h || 0.15;
      if (!this.bounced && this.t < hang * 1.5) {
        v = 10;
        ln = 0.2 * Y;
        hz = 0.12;
        st = 0.24;
        dip = 0.09 * Y;
        tw = k === 'slash' ? -0.8 * S * Y : k === 'stab' ? -0.5 * S : -0.15 * S;
      }
      if (this.bounced && this.t < 0.2) {
        v = 24;
        tw = 0.5 * S;
        ln = -0.2;
        hz = -0.1;
      }
    } else if (s === 'block') {
      tw = 0.12;
      ln = -0.02;
      dip = 0.07;
      hz = -0.04;
    } else if (s === 'kick') {
      v = 20;
      const t = this.t;
      if (t < 0.5) {
        ln = t < 0.15 ? -0.08 : -0.36;
        hz = t < 0.15 ? -0.04 : 0.08;
        tw = t < 0.15 ? 0.1 : -0.3;
        dip = 0.03;
      }
    } else if (s === 'jab') {
      v = 26;
      const t = this.t;
      if (t < 0.11) {
        tw = -0.45;
        hz = -0.05;
        dip = 0.05;
      } else if (t < 0.3) {
        tw = 0.75;
        ln = 0.2;
        hz = 0.16;
        dip = 0.06;
        st = 0.2;
        A.sd = 1;
      }
    } else if (s === 'aim') {
      v = 12;
      A.sd = 1;
      tw = 0.75 * q;
      ln = -0.14 * q;
      hz = -0.08 * q;
      st = -0.06 * q;
    } else if (s === 'toss') {
      v = 24;
      tw = -0.6;
      ln = 0.34;
      hz = 0.14;
      dip = 0.1;
      st = 0.28;
    } else if (s === 'pickup' || s === 'restock') {
      v = 14;
      ln = 0.6;
      dip = 0.3;
    } else if (s === 'reload') {
      ln = 0.32;
      dip = 0.12;
    } else if (s === 'draw' || s === 'loose') {
      tw = this.W.load ? 0.3 : 0.75;
      ln = -0.02;
      dip = 0.03;
    } else if (s === 'dodge') {
      v = 24;
      dip = lerp(0.24, 0.06, q);
      ln = this.dd[1] * 0.34;
      rl = -this.dd[0] * 0.36;
      hz = this.dd[1] * -0.06;
    }
    if (s === 'release' && Y !== 1) {
      tw *= Y;
      ln *= Y;
      dip *= Y;
      st *= 0.6 + 0.4 * Y;
    }
    if (s === 'release' && a.sp) {
      ln *= 1.25;
      st *= 1.35;
      hz *= 1.3;
    }
    if (this.gb) {
      const z = sin(this.t * 9);
      v = 16;
      ln = this.t < this.dur * 0.45 ? -0.42 : -0.1;
      tw = 0.35 + 0.12 * z;
      hz = -0.12;
      dip = 0.1 + 0.03 * z;
      rl = 0.1 * z;
      st = -0.12;
    }
    if (this.dead) {
      v = 9;
      ln = -0.04;
      dip = this.fall < 0.55 ? 0.34 * sin((this.fall / 0.55) * PI) : 0;
    }
    const e = 1 - Math.exp(-v * dt);
    A.tw = lerp(A.tw, tw, e);
    A.ln = lerp(A.ln, ln, e);
    A.hz = lerp(A.hz, hz, e);
    A.dip = lerp(A.dip, dip, e);
    A.rl = lerp(A.rl, rl, e);
    A.vw = lerp(
      A.vw,
      s === 'windup' || s === 'feint' ? 1 : 0,
      1 - Math.exp(-(s === 'release' ? (k === 'over' ? 8 : 15) : 18) * dt),
    );
    A.st = lerp(A.st, st, e);
    {
      const w = s === 'windup';
      A.pl = w
        ? this.t < this.turn
          ? min(1, this.t / this.turn) * (a.heavy || a.sp ? 1.15 : 1)
          : 1 - clamp((this.t - this.turn) / max(0.03, this.dur - this.turn), 0, 1) ** 1.3
        : lerp(A.pl, 0, 1 - Math.exp(-25 * dt));
    }
    if (this.hitA) (this.hitA.t += dt) > 1.2 && (this.hitA = null);
  }
  /* the push of a blow: forward from the attacker, and sideways with a slash */
  struck(by, zone, amp, k, S = 1) {
    const l = hypot(this.x - by.x, this.z - by.z) || 1,
      w = k === 'slash' ? 1.1 : 0;
    let x = (this.x - by.x) / l - cos(by.yaw) * S * w,
      z = (this.z - by.z) / l + sin(by.yaw) * S * w;
    const m = hypot(x, z) || 1;
    x /= m;
    z /= m;
    this.hitA = {
      t: 0,
      x,
      z,
      zone,
      amp,
      k,
    };
    this.fallDir = [x, z];
    this.hurtSide = x * cos(this.yaw) - z * sin(this.yaw) < 0 ? -1 : 1;
    by.drag = 0.03;
  }
  step(dt) {
    this.drag -= dt;
    this.t += dt * (this.drag > 0 && this.state === 'release' ? 0.5 : 1);
    this.animate(dt);
    this.calm = (this.calm || 0) + dt;
    if (this.calm <= dt * 1.01) this.heal = 0;
    if (this.heal > 0 && !this.dead) {
      this.heal -= dt;
      this.hp = min(this.maxHp, this.hp + (HEAL / HEALT) * dt);
    }
    if (this.bleed && !this.dead) {
      this.bleed.t -= dt;
      if (this.bleed.t <= 0) this.die(this.bleed.by);
    }
    if (FOES[T.foe].battle && this.calm > 7 && !this.dead && !this.bleed && !this.lord)
      this.hp = min(this.maxHp, this.hp + 7 * dt);
    this.rip = max(0, this.rip - dt);
    this.dodgeCd -= dt;
    this.rest -= dt;
    this.crouch = lerp(this.crouch, this.duck && !this.dead ? 1 : 0, 1 - Math.exp(-13 * dt));
    if (this.dead) {
      this.fall = min(1, this.fall + dt * 1.7);
      this.vx *= 0.95;
      this.vz *= 0.95;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.poseNow();
      return;
    }
    const s = this.state;
    if (s === 'block') this.spend(3.5 * dt);
    else if (this.rest <= 0) this.st = min(this.maxSt, this.st + (s === 'idle' ? 20 : 9) * dt);
    if (s === 'windup') {
      const a = this.atk;
      if (
        this.hold &&
        !a.heavy &&
        !a.sp &&
        !a.run &&
        a.mode !== 'riposte' &&
        this.t >= this.hd - 0.012 &&
        !a.go
      ) {
        a.heavy = true;
        a.h0 = this.hd;
        this.hd += HOLD;
        this.dur += HOLD;
        this.spend(5);
      }
      if (!a.go && this.t >= this.hd) {
        a.go = true;
        emit('commit', {
          f: this,
        });
      }
      if (!this.wantBlock) this.heldBlock = false;
      else if (!this.heldBlock) this.feint(true);
      if (this.state === 'windup' && this.t >= this.dur) {
        this.set('release', this.stat(a)[1] * T.swing);
        emit('swing', {
          f: this,
          a: {
            k: a.k,
            heavy: a.heavy,
          },
        });
      }
    } else if (s === 'release' && this.t >= this.dur) {
      const a = this.atk;
      if (!a.hit.size) this.spend(9);
      if (this.queue && this.st >= 8) this.combo();
      else this.set('recovery', this.stat(a)[2] + (a.run ? 0.3 : 0));
    } else if (s === 'recovery') {
      /* attacking during the recovery of a swing that was not blocked also combos, at once */
      if (this.queue && !this.bounced && this.st >= 8) this.combo();
      else if (this.wantBlock && this.bounced && this.t > this.dur * 0.4) this.set('block');
      else if (this.t >= this.dur) this.set('idle');
    } else if (s === 'block') {
      if (this.st <= 0) this.guardBreak();
      else if (!this.wantBlock && this.t > 0.28) this.set('lock', 0.14);
    } else if (s === 'draw') {
      this.wander(dt);
      if (this.st <= 0 && !this.W.load) this.hold = false;
      /* a crossbow shoots with all its strength: a quick click waits until it is aimed */
      if (!this.hold && !(this.W.load && this.t < this.dur)) {
        const c = clamp(this.t / this.dur, 0, 1);
        if (c > 0.3) {
          this.shoot(c);
          this.set('loose', 0.42);
        } else this.set('lock', 0.1);
      }
    } else if (s === 'reload') {
      if (this.t >= this.dur) {
        this.loaded = true;
        this.set('idle');
        emit('loaded', {
          f: this,
        });
      }
    } else if (s === 'jab') {
      if (this.t >= 0.15 && this.t < 0.26) this.kickHit(true);
      if (this.t >= this.dur) this.set('idle');
    } else if (s === 'kick') {
      if (this.t >= 0.2 && this.t < 0.36) this.kickHit();
      if (this.t >= this.dur) this.set('idle');
    } else if (s === 'bandage') {
      if (this.guards) this.set('block');
      else if (this.t >= this.dur) {
        this.bandages--;
        this.heal = HEALT;
        this.bleed = null;
        emit('healed', {
          f: this,
        });
        this.set('idle');
      }
    } else if (s === 'aim') {
      if (this.guards) this.set('block');
      else if (this.t >= this.dur && !this.wantThrow) this.toss();
      else if (this.t > this.dur + 1.5) {
        /* holding a throw is tiring */
        this.spend(12 * dt);
        if (this.st <= THROW) this.wantThrow = false;
      }
    } else if (s === 'restock') {
      if (this.guards) this.set('block');
      else if (!this.crate()) this.set('idle');
      else if (this.t >= this.dur) {
        this.ammo = WEAPONS[this.slots[0]].ammo;
        this.set('idle');
        emit('restock', {
          f: this,
        });
      }
    } else if (s === 'pickup') {
      const d = this.near();
      if (this.guards) this.set('block');
      else if (!d) this.set('idle');
      else if (this.t >= this.dur) {
        state.drops = state.drops.filter((o) => o !== d);
        if (d.slot < 0) this.knives++;
        else {
          this.lost[d.slot] = false;
          this.slot = d.slot;
          this.w = d.w;
        }
        this.set('idle');
        emit('pickup', {
          f: this,
          w: d.w,
        });
      }
    } else if (
      ['lock', 'feint', 'flinch', 'dodge', 'loose', 'swap', 'toss'].includes(s) &&
      this.t >= this.dur
    )
      this.set('idle');
    if (this.state === 'idle') {
      this.bounced = false;
      const q = this.queue;
      if (this.W.bow) {
        if (this.hold && this.ammo > 0 && this.W.load && !this.loaded) {
          this.hold = false;
          this.set('reload', this.W.load);
          emit('reload', {
            f: this,
          });
        } else if (this.hold && this.ammo > 0) {
          this.sway = [0, 0];
          this.set('draw', this.W.draw);
          emit('bend', {
            f: this,
          });
        } else if (this.hold) {
          this.hold = false;
          emit('dry', {
            f: this,
          });
        }
      } else if (this.wantBlock) this.set('block');
      /* empty-handed, or with a throwing knife: draw the weapon you still have, unless you are blocking */
      else if (this.W.item && (this.has(0) || this.has(1)))
        this.swap(this.has(this.slot) ? this.slot : this.has(0) ? 0 : 1);
      else if (this.w === 'throwknife') this.w = 'fists';
      else if (q && state.now - q.t < 0.35) this.begin(q.k, q.s, 'normal', q.sp);
      this.queue = null;
    }
    /* movement */
    if (this.state !== 'dodge') {
      const l = max(1, hypot(this.mx, this.mz)),
        mx = this.mx / l,
        mz = this.mz / l,
        [fx, fz] = this.dir();
      let v = mz > 0 ? 2.9 : 2.1;
      if (
        this.sprint &&
        mz > 0.5 &&
        ![
          'block',
          'recovery',
          'flinch',
          'draw',
          'bandage',
          'pickup',
          'aim',
          'toss',
          'reload',
          'restock',
        ].includes(this.state)
      )
        v = 4.9;
      v *=
        {
          bandage: 0.45,
          pickup: 0.3,
          aim: 0.75,
          toss: 0.8,
          block: 0.75,
          windup: 0.95,
          release: 1.05,
          recovery: 0.7,
          flinch: 0.6,
          kick: 0.3,
          jab: 0.7,
          draw: 0.5,
          reload: 0,
          restock: 0,
        }[this.state] ?? 1;
      v *= (1 - 0.45 * this.crouch) * this.W.mv * (this.C.speed / 100);
      let MX = mx,
        MZ = mz;
      if (this.atk?.run && (this.state === 'windup' || this.state === 'release')) {
        v = 4.6 * this.W.mv * (this.C.speed / 100);
        MX = 0;
        MZ = 1;
      }
      const tx = (fx * MZ - fz * MX * 0.85) * v,
        tz = (fz * MZ + fx * MX * 0.85) * v,
        g = 1 - Math.exp(-11 * dt);
      this.vx = lerp(this.vx, tx, g);
      this.vz = lerp(this.vz, tz, g);
    } else {
      this.vx *= 0.985;
      this.vz *= 0.985;
    }
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    confine(this);
    const sp = hypot(this.vx, this.vz),
      w = this.walk;
    this.walk += (sp * (2.6 - 0.75 * this.an.run) + (sp < 0.5 ? min(this.an.turn, 6) * 0.9 : 0)) * dt;
    if (Math.floor(w / PI) !== Math.floor(this.walk / PI))
      emit('foot', {
        f: this,
      });
    this.poseNow();
    if (this.state === 'release') this.trace();
  }
  /* the blade itself is the hitbox: sample points along it against head, torso and legs */
  trace() {
    const [a, b] = this.blade;
    for (const d of state.fighters) {
      if (
        d === this ||
        d.dead ||
        this.atk.hit.has(d) ||
        (d.team === this.team && !T.ff) ||
        hypot(d.x - this.x, d.z - this.z) > 2.8 ||
        blocked(this.x, this.z, d.x, d.z)
      )
        continue;
      const pr = parry(this, d);
      if (pr) {
        let bx = null;
        for (let i = 26; i > 0 && !bx; i--) {
          const q = 0.08 + (0.92 * i) / 26,
            x = lerp(a[0], b[0], q),
            y = lerp(a[1], b[1], q),
            z = lerp(a[2], b[2], q);
          if (inBox(d, x, y, z)) bx = [x, y, z];
        }
        if (bx && abs(wrap(bearing(d, this) - d.yaw)) < 2.1) {
          this.atk.hit.add(d);
          strike(this, d, 'box', bx);
          if (this.state !== 'release') return;
          continue;
        }
      }
      for (let i = 26; i > 0; i--) {
        const q = 0.08 + (0.92 * i) / 26,
          x = lerp(a[0], b[0], q),
          y = lerp(a[1], b[1], q),
          z = lerp(a[2], b[2], q),
          zone = zoneAt(d, x, y, z);
        if (zone) {
          this.atk.hit.add(d);
          strike(this, d, zone, [x, y, z], this.W.head && q < this.W.head);
          break;
        }
      }
      if (this.state !== 'release') return;
    }
  }
  /* kicks beat blocks; jabs beat windups and lose to blocks */
  kickHit(jab) {
    const [fx, fz] = this.dir();
    for (const d of state.fighters) {
      if (d.dead || d.team === this.team || this.atk.hit.has(d)) continue;
      const dx = d.x - this.x,
        dz = d.z - this.z,
        l = hypot(dx, dz) || 0.01,
        ux = dx / l,
        uz = dz / l;
      if (l > (jab ? 1.5 : 1.8) || ux * fx + uz * fz < 0.75 || blocked(this.x, this.z, d.x, d.z)) continue;
      this.atk.hit.add(d);
      const p = [d.x - ux * 0.2, jab ? 1.4 : 1.05, d.z - uz * 0.2];
      /* two kicks or two jabs stop each other */
      if (d.state === this.state && d.t > 0.08 && d.t < 0.4) {
        this.set('lock', 0.3);
        d.set('lock', 0.3);
        emit('clash', {
          f: this,
          d,
          p,
        });
        return;
      }
      if (jab && d.state === 'block' && abs(wrap(bearing(d, this) - d.yaw)) < d.W.arc) {
        d.rip = RIPOSTE_WINDOW;
        this.set('flinch', 0.55);
        emit('parry', {
          f: d,
          d: this,
          p,
        });
        return;
      }
      d.calm = 0;
      if (!jab && d.state === 'block') {
        /* guard broken: stunned long enough for one normal attack */
        d.struck(this, 'body', 1.1, 'stab');
        d.vx = ux * 2.3;
        d.vz = uz * 2.3;
        d.spend(12);
        d.opened(1.38);
        this.dur = this.t + 0.16;
        emit('kicked', {
          f: this,
          d,
          p,
          broke: true,
        });
        if (d.st <= 0) d.st = 20;
        return;
      }
      d.struck(this, jab ? 'head' : 'body', jab ? 1.15 : 0.8, 'stab');
      d.vx = ux * (jab ? 2.5 : 4.2);
      d.vz = uz * (jab ? 2.5 : 4.2);
      const was = d.state,
        stop = jab && (was === 'windup' || was === 'draw' || was === 'block');
      d.hp -= (jab ? 10 : 5) * T.dmg;
      if (jab ? was !== 'release' : !['windup', 'release', 'flinch'].includes(was)) {
        const g = d.gb;
        d.set('flinch', jab ? 0.5 : 0.3);
        d.gb = g && !jab;
        d.queue = null;
      }
      emit('kicked', {
        f: this,
        d,
        p,
        jab,
        stop: stop && was !== 'block',
      });
      if (d.hp <= 0) d.die(this);
    }
  }
  opened(t) {
    this.set('flinch', t);
    this.gb = true;
    this.rip = 0;
    this.queue = null;
    this.atk = null;
  }
  guardBreak() {
    this.opened(1.2);
    this.st = min(45, this.maxSt);
    emit('break', {
      f: this,
    });
  }
  die(by) {
    if (FOES[T.foe].practice) {
      this.hp = this.maxHp;
      this.set('flinch', 0.6);
      return;
    }
    this.hp = 0;
    this.bleed = null;
    this.deaths++;
    this.back = state.now + 4;
    if (by.team !== this.team) {
      state.score[by.team]++;
      by.kills++;
      by.dealt(WIND);
    }
    this.set('dead');
    this.atk = null;
    const dx = this.x - by.x,
      dz = this.z - by.z,
      l = hypot(dx, dz) || 1;
    this.vx = (dx / l) * 2.4;
    this.vz = (dz / l) * 2.4;
    emit('death', {
      f: this,
      by,
    });
  }
}
