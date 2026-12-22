import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../core/state.js';
import { FOES } from '../combat/foes.js';
import { BLEED, WEAPONS } from '../combat/weapons.js';
import { blend } from '../combat/poses.js';
import { T } from '../core/settings.js';
import { PI, abs, clamp, cos, ease, fxRnd, hypot, lerp, max, min, sin, sqrt } from '../core/util.js';
import { V, mat, tex } from './scene.js';
import { ARROW, XNUT, XTIP, arrowGeo, bowLimb, buildArms, quiverGeo } from './arms.js';
import { CLOTH, buildHead, buildLimbs, buildSkirt, buildTorso, paintCoat, paintMat, wound } from './body.js';
import { clearGore, spout, throwPiece } from './gore.js';

const RED = new THREE.Color('#7c0d16');
/* A body drawn from points: limbs stretch between joints solved from the sword and the feet */
const BOX = () => new THREE.BoxGeometry(1, 1, 1),
  YUP = new THREE.Vector3(0, 1, 0);
/* Draw calls are the biggest part of each frame, so the parts of a rigid group (torso, weapon,
   shield) that share a material are merged into one mesh: the tabard and its skirt, the shoulder
   guards and gorget, a weapon's metal fittings. Limbs move on their own and stay separate. */
export function mergeRigid(group) {
  const byMat = new Map();
  for (const o of group.children) {
    if (!o.isMesh) continue;
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(o);
  }
  for (const [m, list] of byMat) {
    if (list.length < 2) continue;
    const parts = list.map((o) => {
      o.updateMatrix();
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const k of Object.keys(g.attributes))
        if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
      g.clearGroups();
      return g.applyMatrix4(o.matrix);
    });
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    if (!merged) continue;
    const one = new THREE.Mesh(merged, m);
    one.castShadow = list[0].castShadow;
    one.receiveShadow = list[0].receiveShadow;
    for (const o of list) {
      group.remove(o);
      o.geometry.dispose();
    }
    group.add(one);
  }
}

export class Model {
  constructor(f, own) {
    this.f = f;
    this.own = own;
    this.g = new THREE.Group();
    state.scene.add(this.g);
    const red = own || !f.L,
      c1 = red ? '#a3182a' : f.L.col,
      c2 = red ? '#f2ead6' : f.L.col2;
    const ghost = (m) => {
      if (own) {
        m.colorWrite = false;
        m.depthWrite = false;
      }
      return m;
    };
    const steel = mat('#95a0ad', {
        metalness: 0.55,
        roughness: 0.42,
      }),
      dark = mat('#3a3230'),
      add = (g, m, p = this.g) => {
        const o = new THREE.Mesh(g, m);
        o.castShadow = true;
        o.receiveShadow = !own;
        p.add(o);
        return o;
      };
    this.cls = f.cls;
    /* the surcoat's cloth is painted per fighter, so blood can be painted onto it */
    const coat = ghost(
        mat('#fff', {
          map: tex(CLOTH.w, CLOTH.h, (g) => {
            this.cloth = g;
            paintCoat(g, f.cls, c1, c2);
          }),
          side: THREE.DoubleSide,
        }),
      ),
      body = ghost(paintMat()),
      limbs = own ? paintMat() : body;
    this.coat = coat;
    this.repaint = () => paintCoat(this.cloth, f.cls, c1, c2);
    this.torso = new THREE.Group();
    this.skirt = new THREE.Group();
    this.head = new THREE.Group();
    this.g.add(this.torso, this.head);
    buildTorso(f.cls, add, this.torso, body, coat, c1);
    buildSkirt(f.cls, add, this.skirt, body, coat);
    buildHead(f, add, this.head, body, c1);
    mergeRigid(this.torso);
    mergeRigid(this.skirt);
    mergeRigid(this.head);
    this.torso.add(this.skirt);
    /* limbs: each is stretched between two joints every frame. In first person the arms are seen, and
       the right leg only while it kicks, so that leg has a material of its own */
    const part = buildLimbs(
      f.cls,
      () => {
        const g = new THREE.Group();
        return {
          part: (geo) => g.add(new THREE.Mesh(geo, body)),
          done: () => {
            mergeRigid(g);
            return g.children[0].geometry;
          },
        };
      },
      c1,
    );
    this.arm = [0, 1].map(() => [part.upper, part.fore, part.fist].map((g) => add(g, limbs)));
    this.leg = [0, 1].map((i) => {
      const m = own && !i ? ghost(paintMat()) : body;
      if (own && !i) this.boot = [m];
      return [part.thigh, part.shin, part.boot].map((g) => add(g, m));
    });
    /* what has been cut off: { kind, i, cap } each */
    this.cuts = [];
    this.add = add;
    this.mt = {
      steel,
      dark,
      c1,
      c2,
    };
    /* an archer's quiver, worn with a bow */
    if (f.cls === 'archer' && !own) this.quiver = add(quiverGeo(), body, this.torso);
    this.sword = new THREE.Group();
    this.shd = new THREE.Group();
    this.g.add(this.sword, this.shd);
    this.gear();
    if (FOES[T.foe].battle && !own && f !== state.me && f.team === state.me.team) {
      const k = new THREE.Mesh(
        new THREE.ConeGeometry(0.07, 0.14, 4),
        new THREE.MeshBasicMaterial({
          color: '#fff',
          toneMapped: false,
        }),
      );
      k.rotation.x = PI;
      this.g.add(k);
      this.mk = k;
    }
    this.n = 14;
    this.hist = [];
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 6), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.n * 8), 4));
    const ix = [];
    for (let i = 0; i < this.n - 1; i++)
      ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    tg.setIndex(ix);
    this.trail = new THREE.Mesh(
      tg,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.trail.frustumCulled = false;
    this.g.add(this.trail);
  }
  gear() {
    const { add, sword: S, shd: H } = this,
      { steel, dark, c1, c2 } = this.mt,
      w = this.f.W,
      L = w.len,
      kill = (g) => {
        g.traverse((o) => {
          o.geometry?.dispose();
        });
        g.clear();
      };
    kill(S);
    kill(H);
    this.kit = this.f.w;
    this.str?.forEach((o) => {
      this.g.remove(o);
      o.geometry.dispose();
    });
    this.str = null;
    const gold = (this.gold ??= mat('#c79a3b', {
        metalness: 0.5,
        roughness: 0.4,
      })),
      edge = (this.edge ??= mat('#dfe5ea', {
        metalness: 0.5,
        roughness: 0.25,
        emissive: '#4a5258',
      })),
      wood = (this.wood ??= mat('#7b5532'));
    this.bloodied(0);
    const hs = (this.hsteel ??= mat('#6d7277', { metalness: 0.6, roughness: 0.5 })),
      lth = (this.lth ??= mat('#4a2f22', { roughness: 0.9 }));
    buildArms(w, S, add, { steel, dark, gold, edge, wood, hs, lth });
    if (w.bow) {
      this.str = [0, 1].map(() =>
        add(new THREE.CylinderGeometry(...(this.own ? [0.0009, 0.0009] : [0.0025, 0.0025]), 1, 3), hs),
      );
      this.str.push(add(arrowGeo(), (this.shaft ??= paintMat())));
      this.nock = w.load ? null : bowLimb(w.look).at(-1);
    }
    if (w.shield) {
      const sh = new THREE.Shape();
      sh.moveTo(-0.25, 0.3);
      sh.quadraticCurveTo(0, 0.35, 0.25, 0.3);
      sh.lineTo(0.25, 0);
      sh.quadraticCurveTo(0.2, -0.26, 0, -0.38);
      sh.quadraticCurveTo(-0.2, -0.26, -0.25, 0);
      const a = add(
        new THREE.ExtrudeGeometry(sh, {
          depth: 0.035,
          bevelEnabled: false,
        }),
        (this.c1m ??= mat(c1)),
        H,
      );
      a.position.z = -0.05;
      const m = (this.c2m ??= mat(c2));
      for (const z of [-0.055, 0]) {
        const v = add(BOX(), m, H);
        v.scale.set(0.07, 0.62, 0.012);
        v.position.set(0, -0.02, z - 0.002);
        const h = add(BOX(), m, H);
        h.scale.set(0.48, 0.07, 0.012);
        h.position.set(0, 0.1, z - 0.002);
      }
      const b = add(new THREE.SphereGeometry(0.06, 8, 5), steel, H);
      b.position.set(0, 0.1, -0.06);
    }
    mergeRigid(S);
    mergeRigid(H);
  }
  /* blood on the weapon: k from 0, clean, to 1 */
  bloodied(k) {
    this.gory = k;
    this.edge.color.set('#dfe5ea').lerp(RED, 0.95 * k);
  }
  /* blood on the surcoat around a point in the world */
  stain(p, n) {
    const f = this.f,
      g = this.cloth,
      sy = sin(f.yaw),
      cy = cos(f.yaw),
      dx = p[0] - f.x,
      dz = p[2] - f.z,
      x = (((Math.atan2(dx * cy - dz * sy, dx * sy + dz * cy) / PI / 2 + 1) % 1) * CLOTH.w) | 0,
      h = (p[1] - (0.88 - 0.32 * f.crouch)) / 0.63,
      y = h > 0 ? CLOTH.waist * (1 - min(0.95, h)) : CLOTH.waist - h * 1.5 * (CLOTH.h - CLOTH.waist);
    g.fillStyle = '#6f0c14';
    for (let i = 0; i < n; i++) {
      const a = fxRnd() * PI * 2,
        r = fxRnd() * (6 + n),
        s = 2 + fxRnd() * (i ? 5 : 11),
        X = x + cos(a) * r,
        Y = y + sin(a) * r;
      /* the cloth joins at the back: paint across the join */
      for (const o of [-CLOTH.w, 0, CLOTH.w]) {
        g.beginPath();
        g.ellipse(X + o, Y, s, s * (1 + fxRnd()), 0, 0, PI * 2);
        g.fill();
        if (i % 3 === 0) g.fillRect(X + o - 1.5, Y, 3, 8 + fxRnd() * 26);
      }
    }
    this.coat.map.needsUpdate = true;
    this.marked = true;
  }
  gone(kind, i = 0) {
    return this.cuts.find((c) => c.kind === kind && c.i === i);
  }
  /* cut a part off: 'head', or an arm or leg as ['arm' | 'leg', 0 right, 1 left]. The part flies off
     and the stump bleeds; draw() leaves the rest of the limb out until the fighter is back */
  sever(kind, i = 0, dir = [0, 0]) {
    if (this.gone(kind, i)) return;
    /* a body that is not on screen (yours, in first person) has not been posed lately */
    this.draw(0);
    this.fell = this.f.dead;
    const cap = wound(kind === 'head' ? 0.066 : kind === 'arm' ? 0.05 : 0.066),
      cut = { kind, i, cap };
    this.cuts.push(cut);
    /* your own first-person body: the arm is gone, and the rest is drawn by the body others see */
    if (this.own) return;
    this.g.add(cap);
    const g = new THREE.Group(),
      copy = (o, y = 0, l = 1) => {
        const m = new THREE.Mesh(o.geometry, o.material);
        m.castShadow = m.receiveShadow = true;
        m.position.y = y;
        m.scale.y = l;
        g.add(m);
        return m;
      },
      end = wound(kind === 'arm' ? 0.048 : 0.064);
    let from;
    if (kind === 'head') {
      for (const o of this.head.children) copy(o);
      end.position.y = -0.17;
      from = this.head;
    } else {
      const [a, b, c] = this[kind][i],
        arm = kind === 'arm',
        l = arm ? 0.29 : 0.43;
      copy(a, 0.09, 0.2);
      copy(b, -l / 2, l);
      copy(c, -l - 0.02);
      end.position.y = 0.19;
      from = b;
    }
    g.add(end);
    g.position.copy(from.position);
    g.quaternion.copy(from.quaternion);
    const s = kind === 'head' ? 1 : 0.8;
    throwPiece(
      g,
      V(
        dir[0] * (1.4 + fxRnd() * 1.6) + (fxRnd() - 0.5),
        (2.2 + fxRnd() * 1.6) * s,
        dir[1] * (1.4 + fxRnd() * 1.6) + (fxRnd() - 0.5),
      ),
      kind === 'head' ? 0.12 : 0.055,
      kind !== 'head',
    );
    const at = (v) => (this.cuts.includes(cut) ? v.copy(cap.position) : false);
    spout(at, 2.4, kind === 'head' ? 1.3 : 0.9);
    /* still alive: it goes on bleeding until it is bound or you get your second wind */
    if (!this.f.dead) spout((v) => (this.f.bleed ? at(v) : false), BLEED + 4, 0.22);
  }
  /* back from the dead: whole and clean */
  mend() {
    if (this.cuts.length) {
      for (const c of this.cuts) this.g.remove(c.cap);
      this.cuts = [];
      this.head.visible = true;
      for (const l of [...this.arm, ...this.leg]) for (const o of l) o.visible = true;
    }
    if (this.marked) {
      this.repaint();
      this.coat.map.needsUpdate = true;
      this.marked = false;
    }
    this.bloodied(0);
  }
  span(o, a, b) {
    const d = b.clone().sub(a),
      l = d.length() || 0.01;
    o.position.copy(a).addScaledVector(d, 0.5);
    o.scale.y = l;
    o.quaternion.setFromUnitVectors(V(0, 1, 0), d.multiplyScalar(1 / l));
  }
  joint(a, b, L, h) {
    const d = a.distanceTo(b) / 2;
    return a
      .clone()
      .lerp(b, 0.5)
      .addScaledVector(h.normalize(), sqrt(max(0.0009, L * L - d * d)));
  }
  /* where each hand goes depends on the weapon */
  /* where the off hand holds a two-handed weapon, along the blade from the sword hand: a
     polearm's front hand far up the shaft, an axe's above the main hand, a sword's on the pommel */
  offGrip() {
    const W = this.f.W,
      g = W.grip ?? (W.head ? 0.3 : -0.15);
    return g === 0.3 && this.own ? lerp(-0.27, -0.12, this.f.an.vw) : g;
  }
  /* how far a crossbow's string is drawn back while reloading, 0 to 1 */
  span01() {
    const f = this.f;
    return f.state === 'reload' ? clamp(f.t / f.dur / 0.85, 0, 1) : f.loaded ? 1 : 0;
  }
  hand(s, a, d, c, fa, P) {
    const f = this.f,
      W = f.W,
      w = (x, y, z) => (fa ? P(x, y, z) : V(...f.world(x, y, z, c * 0.5))),
      j = f.state === 'jab' && f.t < 0.48;
    if (W.load) {
      /* the right hand at the trigger, the left under the stock; reloading, the right draws the string */
      if (s < 0)
        return a
          .clone()
          .addScaledVector(d, 0.3)
          .add(w(0, 0, 0).sub(w(0, 0.03, 0)));
      return a.clone().addScaledVector(d, f.state === 'reload' ? lerp(0.42, XNUT, ease(this.span01())) : 0);
    }
    if (W.bow) {
      if (s < 0) return a.clone();
      /* the string hand draws to the cheek; in first person a little lower, clear of the view */
      const n = this.own
        ? w(lerp(-0.1, 0.05, f.pull), lerp(1.46, 1.36, f.pull), lerp(0.52, 0.16, f.pull))
        : w(lerp(-0.1, 0.1, f.pull), 1.5, lerp(0.52, 0.06, f.pull));
      return f.state === 'draw' ? n : w(0.2, 1.14, 0.34);
    }
    /* one arm: the left takes over the grip if the right is gone. With severed parts turned off in the
       settings the useless arm is still there, and hangs */
    if (f.armless !== null && !fa) {
      if (f.armless === (s > 0 ? 0 : 1)) return w(0.27 * s, 0.82, 0.06 + 0.05 * sin(f.walk) * f.an.run);
      if (s < 0) return a.clone().addScaledVector(d, 0.04);
    }
    if (s > 0) return a.clone().addScaledVector(d, 0.04);
    if (f.state === 'bandage' && !W.shield) {
      const t = f.t * 9;
      return w(0.16 + 0.07 * sin(t), 1.16 + 0.05 * cos(t), 0.34);
    }
    if (f.gb && !W.shield && !fa) return w(-0.58, 1.42 + 0.05 * sin(f.t * 9), 0.08);
    if (W.shield) return this.shd.position.clone();
    if (j) {
      const t = f.t,
        c1 = ease(clamp(t / 0.1, 0, 1)),
        e1 = ease(clamp((t - 0.1) / 0.06, 0, 1)),
        b1 = ease(clamp((t - 0.27) / 0.2, 0, 1)),
        r = a.clone().addScaledVector(d, -0.15);
      return r
        .lerp(w(-0.26, 1.3, 0.12), c1)
        .lerp(w(-0.03, 1.5, 1.0), e1)
        .lerp(W.one ? w(-0.27, 1.04, 0.24) : a.clone().addScaledVector(d, this.offGrip()), b1);
    }
    return W.one
      ? w(-0.27 - 0.02 * f.an.run, 1.04 + 0.06 * f.an.run, 0.24 + 0.22 * sin(f.walk) * f.an.run)
      : a.clone().addScaledVector(d, this.offGrip());
  }
  draw(dt) {
    const f = this.f;
    if (this.kit !== f.w) {
      this.gear();
      this.hist = [];
    }
    if (this.quiver) this.quiver.visible = !!WEAPONS[f.slots[0]].bow;
    if (this.fell && !f.dead) this.mend();
    this.fell = f.dead;
    const W = f.W,
      c = f.crouch,
      sy = sin(f.yaw),
      cy = cos(f.yaw),
      fa = ease(f.fall) * 1.5,
      cf = cos(fa),
      sf = sin(fa);
    const yq = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), f.yaw),
      [Fx, Fz] = f.fallDir,
      base = new THREE.Quaternion().setFromAxisAngle(V(Fz, 0, -Fx), fa).multiply(yq),
      at = V(f.x, (fa ? 0.12 * sf : 0) + f.an.hop, f.z);
    const P = (x, y, z) => {
      const p = V(x, y, -z).applyQuaternion(base).add(at);
      p.y = max(0.04, p.y);
      return p;
    };
    /* a blow rises fast, then fades: H is its strength, along and across the body */
    const A = f.an,
      h = f.pose,
      ha = f.hitA,
      H = ha ? ha.amp * min(1, ha.t / 0.045) * Math.exp(-max(0, ha.t - 0.045) * 5.5) : 0,
      Hz = ha ? -(ha.x * sy + ha.z * cy) * H : 0,
      Hx = ha ? (ha.x * cy - ha.z * sy) * H : 0,
      zn = ha?.zone;
    /* parry recoil J: snaps in over 30 ms, then settles. Exhaustion E eases in as stamina drops
       below 25: a forward hunch, lower hips and visible panting (Chivalry 2's out-of-stamina cue).
       Both are drawn only, so they never move a hitbox */
    const jo = this.jolt,
      jt = jo ? state.now - jo.t : 9,
      J = jo && !fa ? jo.amp * min(1, jt / 0.03) * Math.exp(-max(0, jt - 0.03) * 9) : 0;
    this.tired = lerp(this.tired || 0, f.dead ? 0 : clamp((25 - f.st) / 20, 0, 1), 1 - Math.exp(-4 * dt));
    const E = this.tired,
      pant = sin(state.now * 7 + f.seed) * E;
    const tw = A.tw + sin(f.walk) * (0.07 + 0.2 * A.run) * min(1, hypot(f.vx, f.vz) / 2.6) * (f.dead ? 0 : 1),
      gait = min(1, hypot(f.vx, f.vz) / 2.6) * (f.dead || f.state === 'dodge' ? 0 : 1),
      sw = sin(f.walk),
      hipY =
        0.88 -
        0.32 * c -
        A.dip +
        (abs(cos(f.walk)) - 0.6) * (0.035 + 0.035 * A.run) * gait -
        (zn === 'legs' ? 0.2 * H : 0.04 * H) -
        0.05 * E -
        0.012 * pant,
      hz = A.hz + Hz * 0.1,
      hx = Hx * 0.1,
      lean =
        A.ln +
        0.22 * E +
        0.03 * pant -
        0.12 * J +
        c * 0.3 +
        Hz * (zn === 'head' ? 0.25 : 0.4) +
        (zn === 'body' && ha.k !== 'slash' ? 0.35 * H : 0) +
        (zn === 'legs' ? 0.3 * H : 0);
    const q = base
      .clone()
      .multiply(
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(-lean, -tw + Hx * 0.55, -Hx * 0.5 + A.rl + sw * 0.035 * gait, 'YXZ'),
        ),
      );
    this.torso.position.copy(P(hx, hipY, hz));
    this.torso.quaternion.copy(q);
    const loc = (x, y, z) => V(x, y, z).applyQuaternion(q).add(this.torso.position);
    this.head.position.copy(loc(0, 0.79, -0.03));
    this.head.quaternion
      .copy(base)
      .multiply(
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            f.pitch * 0.7 - lean * 0.12 - Hz * (zn === 'head' ? 0.9 : 0.25),
            -tw * 0.25 + (zn === 'head' ? Hx * 0.9 : 0),
            -Hx * (zn === 'head' ? 0.8 : 0.2),
            'YXZ',
          ),
        ),
      );
    const off = this.gone('head');
    if (off) {
      this.head.visible = false;
      off.cap.position.copy(loc(0, 0.69, 0));
      off.cap.quaternion.copy(q);
    }
    {
      /* the skirt hangs down whatever the body does, trails behind a run and swings with the stride */
      const go = -(f.vx * sy + f.vz * cy) / 4.9,
        side = (f.vx * cy - f.vz * sy) / 4.9,
        k = dt > 0 ? 1 - Math.exp(-9 * dt) : 0;
      this.sway ??= [0, 0];
      this.sway[0] = lerp(this.sway[0], clamp(-0.34 * go, -0.4, 0.3), k);
      this.sway[1] = lerp(this.sway[1], clamp(-0.26 * side, -0.3, 0.3), k);
      this.skirt.rotation.set(
        fa ? 0 : lean * 0.75 + this.sway[0],
        tw * 0.4,
        fa ? 0 : this.sway[1] + sw * 0.05 * gait,
      );
      this.skirt.scale.set(1 + 0.05 * gait, 1, 1 + (0.16 + 0.16 * A.run) * gait + 0.5 * c);
    }
    let a = V(...f.blade[0]),
      b = V(...f.blade[1]);
    if (A.vw <= 0.06) this.gv = null;
    if (this.own && !W.bow && !fa) {
      /* first person only. Windups and feints are held where the player can see them (the pose g,
         blended in by A.vw); the real blade takes over as the swing is released. Every adjustment
         here is continuous, applied all the time and eased rather than switched on and off, so the
         sword never jumps when an attack starts or ends */
      const K1 = f.lowStab ? 'stab' : f.atk?.k || f.fk?.[0] || 'slash',
        S1 = f.atk?.s || 1,
        pl = A.pl,
        cc = c * 0.5,
        e = 1 - Math.exp(-12 * dt);
      let m = h.slice();
      if (A.vw > 0.01) {
        let g;
        if (K1 === 'over') g = [h[0] * 0.7 + 0.05, lerp(1.8, 2.12, pl), lerp(0.5, 0.3, pl), h[3], h[4], h[5]];
        else if (K1 === 'stab')
          g = [clamp(h[0], -0.36, 0.36), lerp(1.46, 1.4, pl), lerp(0.5, 0.1, pl), h[3], h[4], h[5]];
        else
          g = [
            S1 * lerp(0.24, 0.46, pl),
            lerp(1.42, 1.6, pl),
            lerp(0.6, 0.46, pl),
            h[3] * 0.8,
            h[4] + 0.45 + 0.15 * pl,
            h[5] * 0.4,
          ];
        if (this.gv && A.vw > 0.06) g = this.gv.map((v, i) => lerp(v, g[i], 1 - Math.exp(-17 * dt)));
        this.gv = g.slice();
        const l = hypot(g[3], g[4], g[5]);
        g[3] /= l;
        g[4] /= l;
        g[5] /= l;
        m = blend(h, g, A.vw);
      }
      /* during a slash or overhead release, keep a raised hand at least 0.34 m out in front, fading
         in with hand height and easing in and out with the release */
      this.relW = lerp(this.relW ?? 0, f.state === 'release' && K1 !== 'stab' ? 1 : 0, e);
      m[2] += max(0, 0.34 - m[2]) * this.relW * clamp((m[1] - 1.3) / 0.2, 0, 1);
      /* keep the hand out of a sphere round the eye; it is larger while an overhead is raised */
      this.r0 = lerp(
        this.r0 ?? 0.6,
        K1 === 'over' && (f.state === 'windup' || f.state === 'release') ? 0.7 : 0.6,
        e,
      );
      {
        const ey = 1.66 - 0.28 * f.crouch,
          q = hypot(m[0], m[1] - ey),
          r0 = this.r0;
        if (hypot(q, m[2] - 0.07) < r0) m[2] = 0.07 + sqrt(max(0, r0 * r0 - q * q));
      }
      a = V(...f.world(m[0], m[1], m[2], cc));
      b = V(...f.world(m[0] + m[3] * W.len, m[1] + m[4] * W.len, m[2] + m[5] * W.len, cc));
    }
    if (fa) {
      a = P(0.45, 0.8, 0.2);
      b = P(1.2, 0.75, 1);
      a.y = max(0.1, a.y);
      b.y = 0.05;
    }
    if (J > 0.001) {
      /* the recoil pushes the hands back and up a little, the tip further */
      const k = V(jo.x * 0.09 * J, 0.03 * J, jo.z * 0.09 * J);
      a.add(k);
      b.add(k.multiplyScalar(1.6));
    }
    const d = b.clone().sub(a).normalize();
    /* the sword's orientation: blade along d, edge across it. The edge comes from a reference
       direction (up for slashes, so the edge leads the swing; the body's right otherwise). If the
       blade points along that reference the cross product vanishes, so fall back to another */
    const X = V(cy, 0, -sy);
    if (f.state === 'block') X.set(0, 1, 0);
    const slashing = (f.state === 'release' || f.state === 'windup') && f.atk.k === 'slash' && !f.lowStab;
    const edge = V().crossVectors(d, slashing ? V(0, 1, 0) : X);
    if (edge.lengthSq() < 1e-6) edge.crossVectors(d, slashing ? X : V(0, 0, 1));
    edge.normalize();
    const ed = V().crossVectors(edge, d);
    /* a slash's edge faces the way it swings: turn the blade half a turn about its own length for
       slashes from the right. Both cross axes must flip together; flipping only one mirrors the
       sword, which no rotation can show, and it was drawn pointing the wrong way */
    if (slashing && f.atk.s > 0) {
      edge.negate();
      ed.negate();
    }
    if (W.load) {
      /* held level, its arms out to the sides */
      edge
        .set(cy, 0, -sy)
        .addScaledVector(d, -(d.x * cy - d.z * sy))
        .normalize();
      ed.crossVectors(edge, d);
    } else if (W.bow && !fa) {
      const k = V(sy * cos(f.pitch), -sin(f.pitch), cy * cos(f.pitch));
      edge.crossVectors(d, k).normalize();
      ed.crossVectors(edge, d);
    }
    this.sword.position.copy(a);
    this.sword.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(edge, d, ed));
    if (W.shield) {
      const q = f.sp;
      this.shd.position.copy(fa ? P(-0.5, 0.7, 0.1) : V(...f.world(q[0], q[1], q[2], c * 0.5)));
      this.shd.quaternion
        .copy(base)
        .multiply(
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(f.pitch * 0.8, clamp(-q[0] - 0.07, 0, 0.4) * 2.4, 0),
          ),
        );
    }
    if (this.mk) {
      this.mk.visible = !f.dead;
      this.mk.position.set(f.x, 2.3, f.z);
    }
    if (this.str && W.load) {
      this.sword.updateMatrixWorld();
      const at = (x, y, z) => this.sword.localToWorld(V(x, y, z)),
        [tx, ty, tz] = XTIP,
        n = at(0, lerp(ty, XNUT, ease(this.span01())), 0.036),
        bolt = this.str[2];
      this.span(this.str[0], at(-tx, ty, tz), n);
      this.span(this.str[1], at(tx, ty, tz), n);
      bolt.visible = f.loaded;
      bolt.scale.setScalar(0.52);
      bolt.position.copy(at(0, XNUT + 0.42, 0.04));
      bolt.quaternion.copy(this.sword.quaternion);
    } else if (this.str) {
      this.sword.updateMatrixWorld();
      const [ny, nz] = this.nock,
        t = [-ny, ny].map((y) => this.sword.localToWorld(V(0, y, nz))),
        dr = f.state === 'draw',
        n = dr ? this.hand(1, a, d, c, fa, P) : t[0].clone().lerp(t[1], 0.5);
      this.span(this.str[0], t[0], n);
      this.span(this.str[1], t[1], n);
      const ar = this.str[2];
      ar.visible = dr;
      if (dr) {
        /* it lies on the hand that holds the bow */
        const k = a
          .clone()
          .add(V(cy * 0.03, 0.045, -sy * 0.03))
          .sub(n)
          .normalize();
        ar.position.copy(n).addScaledVector(k, ARROW);
        ar.quaternion.setFromUnitVectors(YUP, k);
      }
    }
    const ov =
      this.own && f.atk?.k === 'over' && (f.state === 'windup' || f.state === 'release')
        ? min(1, A.vw * 1.6)
        : 0;
    [1, -1].forEach((s, i) => {
      const A = this.arm[i];
      if (this.own) {
        /* first person shows forearms only, no upper arms. While an overhead is raised the
           sword-arm forearm would hang above the view as a cut-off tube, so it is left out then,
           as is the off hand of a two-handed weapon */
        A[0].visible = false;
        A[1].visible = !(ov && s < 0 && !W.one) && !(ov > 0.3 && s > 0);
      }
      const sh = this.own ? V(...f.world(0.2 * s, 1.33, -0.06, c * 0.5)) : loc(0.2 * s, 0.5, 0),
        hand = this.hand(s, a, d, c, fa, P),
        e =
          this.own && !fa
            ? hand.clone().add(V(cy * s * 0.1 + sy * 0.16, -0.22, -sy * s * 0.1 + cy * 0.16))
            : this.joint(sh, hand, 0.31, V(cy * s * (ov ? 2 : 0.6), -1, -sy * s * (ov ? 2 : 0.6)));
      const cut = this.gone('arm', i);
      if (cut) {
        /* a stump: the upper part of the arm, and the wound at its end */
        const m = sh.clone().lerp(e, 0.45);
        this.span(A[0], m, sh);
        cut.cap.position.copy(m);
        cut.cap.quaternion.setFromUnitVectors(YUP, m.sub(sh).normalize());
        A[1].visible = A[2].visible = false;
        return;
      }
      this.span(A[0], e, sh);
      this.span(A[1], hand, e);
      A[2].position.copy(hand);
      /* a hand on the weapon closes round it; a free one hangs from the forearm */
      if (s > 0 || f.armless === 0 || (!W.one && f.state !== 'jab' && f.state !== 'bandage' && !f.gb))
        A[2].quaternion.copy(this.sword.quaternion);
      else A[2].quaternion.copy(A[1].quaternion);
    });
    const shuffle = f.dead ? 0 : min(0.3, A.turn * 0.07),
      sp = f.state === 'dodge' ? 0 : max(shuffle, min(1, hypot(f.vx, f.vz) / 2.6) * (f.dead ? 0 : 1)),
      R = A.run,
      vl = hypot(f.vx, f.vz) || 1,
      vf = -(f.vx * sy + f.vz * cy) / vl,
      vr = (f.vx * cy - f.vz * sy) / vl;
    [1, -1].forEach((s, i) => {
      const L = this.leg[i],
        ph = f.walk + (i ? PI : 0),
        st = sin(ph) * (0.3 + 0.2 * R) * sp,
        up = max(0, cos(ph)) * (0.13 + 0.1 * R) * sp + max(0, cos(ph + 0.9)) * 0.26 * R;
      let x = (0.13 - 0.05 * R + 0.09 * c) * s + st * vr,
        y = 0.07 + up,
        z = (i ? 0.16 + 0.08 * c : -0.16 - 0.14 * c) * (1 - sp * 0.5) + st * vf - 0.06 * R;
      if (f.state === 'dodge') {
        const g = sin(clamp(f.t / f.dur, 0, 1) * PI),
          lead = f.dd[0] * s + f.dd[1] * (i ? 1 : -1) * 0.6 >= 0;
        x += f.dd[0] * (lead ? 0.34 : -0.3) * g;
        z += f.dd[1] * (lead ? 0.36 : -0.34) * g;
        y += (lead ? 0.1 : 0.03) * g - A.hop * 0.5;
      }
      const fw = i ? 1 : -1;
      if (A.sd * fw > 0) z += A.st;
      else z -= A.st * 0.45;
      x += Hx * 0.16 * (i ? 0.4 : 1);
      z += Hz * 0.2 * (i ? 1 : 0.3);
      let toe = 0;
      if (i === 0 && f.state === 'kick') {
        const t = f.t,
          c1 = ease(clamp(t / 0.15, 0, 1)),
          e1 = ease(clamp((t - 0.15) / 0.09, 0, 1)),
          b1 = ease(clamp((t - 0.42) / 0.34, 0, 1)),
          m = (a, b, c) => lerp(lerp(lerp(a, b, c1), c, e1), a, b1);
        x = m(x, 0.07, 0.03);
        y = m(y, 0.6, this.own ? 1.16 : 0.98);
        z = m(z, 0.2, 1.04);
        toe = 1.25 * c1 * (1 - b1);
      }
      const hip = P(0.085 * s + hx, hipY - 0.02, hz - 0.03 * s * tw),
        ft = P(x, y, z),
        kn = this.joint(
          hip,
          ft,
          0.45,
          V(-sy + cy * s * (0.2 + 0.5 * c), 0.1 + toe * 0.8, -cy - sy * s * (0.2 + 0.5 * c)),
        );
      const cut = this.gone('leg', i);
      if (cut) {
        const m = hip.clone().lerp(kn, 0.55);
        this.span(L[0], m, hip);
        cut.cap.position.copy(m);
        cut.cap.quaternion.setFromUnitVectors(YUP, m.sub(hip).normalize());
        L[1].visible = L[2].visible = false;
        return;
      }
      this.span(L[0], kn, hip);
      this.span(L[1], ft, kn);
      L[2].position.copy(ft).add(V(-sy * 0.06, -0.02, -cy * 0.06));
      L[2].rotation.set(toe - max(0, y - 0.14) * (toe ? 0 : 2.4), f.yaw, 0, 'YXZ');
    });
    if (this.boot) for (const m of this.boot) m.colorWrite = m.depthWrite = f.state === 'kick';
    if (this.edge) {
      const g = f.atk?.gt > state.now && !f.dead ? 1 : 0;
      this.glow = lerp(this.glow || 0, g, g ? 0.5 : 0.15);
      this.edge.emissive.setRGB(0.07 + 1.1 * this.glow, 0.085 + 0.62 * this.glow, 0.1 + 0.02 * this.glow);
    }
    /* trail */
    if (dt > 0) {
      const wu = f.state === 'windup' && f.atk.go;
      if (f.state === 'release' || wu) this.hist.unshift([a.clone().lerp(b, 0.45), b.clone()]);
      else this.hist.pop();
      if (this.hist.length > this.n) this.hist.length = this.n;
    }
    const pa = this.trail.geometry.attributes.position,
      ca = this.trail.geometry.attributes.color,
      hs = this.hist;
    this.trail.visible = hs.length > 1;
    if (hs.length > 1) {
      const hv = f.atk?.heavy || f.atk?.sp || f.atk?.gt > state.now;
      for (let i = 0; i < this.n; i++) {
        const k = hs[min(i, hs.length - 1)],
          al = i < hs.length ? (1 - i / hs.length) * (f.state === 'windup' ? 0.14 : 0.55) : 0;
        pa.setXYZ(i * 2, k[0].x, k[0].y, k[0].z);
        pa.setXYZ(i * 2 + 1, k[1].x, k[1].y, k[1].z);
        ca.setXYZW(i * 2, 1, hv ? 0.75 : 1, hv ? 0.5 : 1, 0);
        ca.setXYZW(i * 2 + 1, 1, hv ? 0.75 : 1, hv ? 0.5 : 1, al);
      }
      pa.needsUpdate = ca.needsUpdate = true;
    }
  }
  free() {
    state.scene.remove(this.g);
    this.g.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
  }
}
export function buildModels() {
  clearGore();
  state.models.forEach((m) => m.free());
  state.models = state.fighters.map((f) => new Model(f, f === state.me));
  const t = new Model(state.me, false);
  t.tp = true;
  state.models.push(t);
}
/* a fighter back in another class (you, after a change of loadout) needs another body */
export function refit(i) {
  const m = state.models[i],
    n = new Model(m.f, m.own);
  n.tp = m.tp;
  m.free();
  return (state.models[i] = n);
}
