import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { state } from '../core/state.js';
import { FOES } from '../combat/foes.js';
import { blend } from '../combat/poses.js';
import { T } from '../core/settings.js';
import { PI, abs, clamp, cos, ease, hypot, lerp, max, min, sin, sqrt } from '../core/util.js';
import { V, mat, tex } from './scene.js';

/* A body drawn from points: limbs stretch between joints solved from the sword and the feet */
const BOX = () => new THREE.BoxGeometry(1, 1, 1);
/* Draw calls are the biggest part of each frame, so the parts of a rigid group (torso, weapon,
   shield) that share a material are merged into one mesh: the tabard and its skirt, the shoulder
   guards and gorget, a weapon's metal fittings. Limbs move on their own and stay separate. */
function mergeRigid(group) {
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
        if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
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
      cloth = mat(c1),
      add = (g, m, p = this.g) => {
        const o = new THREE.Mesh(g, m);
        o.castShadow = true;
        o.receiveShadow = !own;
        p.add(o);
        return o;
      };
    const tab = ghost(
        mat('#fff', {
          map: tex(256, 128, (g) => {
            g.fillStyle = c1;
            g.fillRect(0, 0, 256, 128);
            g.fillStyle = c2;
            for (const x of [0, 128, 256]) {
              g.fillRect(x - 9, 0, 18, 128);
              g.fillRect(x - 34, 36, 68, 18);
            }
          }),
        }),
      ),
      bs = ghost(steel.clone()),
      bd = ghost(dark.clone()),
      bc = ghost(cloth.clone());
    this.torso = new THREE.Group();
    this.g.add(this.torso);
    /* torso: a turned profile, narrow at the waist and filling out to the chest, then rounding into
       the shoulders. Points are [radius, height] from the hips up. */
    const lathe = (pts, n = 16) =>
      new THREE.LatheGeometry(
        pts.map(([r, y]) => new THREE.Vector2(r, y)),
        n,
      );
    const T1 = add(
      lathe([
        [0.15, 0.0],
        [0.148, 0.1],
        [0.168, 0.24],
        [0.19, 0.38],
        [0.185, 0.48],
        [0.155, 0.56],
        [0.09, 0.62],
      ]),
      tab,
      this.torso,
    );
    T1.scale.z = 0.7;
    const sk = add(new THREE.CylinderGeometry(0.155, 0.235, 0.4, 16, 1, true), tab, this.torso);
    sk.material.side = THREE.DoubleSide;
    sk.scale.z = 0.76;
    sk.position.y = -0.17;
    const belt = add(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 16), bd, this.torso);
    belt.scale.z = 0.74;
    belt.position.y = 0.03;
    for (const s of [-1, 1]) {
      const p = add(new THREE.SphereGeometry(0.088, 12, 8), bs, this.torso);
      p.position.set(0.195 * s, 0.52, 0);
      p.scale.set(1.05, 0.72, 1);
    }
    add(new THREE.CylinderGeometry(0.075, 0.11, 0.1, 12), bs, this.torso).position.y = 0.62;
    this.head = new THREE.Group();
    this.g.add(this.head);
    const bowman = f.w === 'bow',
      hm = bowman ? ghost(mat('#d3a07a')) : bs;
    if (bowman) {
      add(new THREE.CylinderGeometry(0.12, 0.11, 0.28, 9), hm, this.head);
      add(new THREE.ConeGeometry(0.17, 0.24, 9), bc, this.head).position.y = 0.19;
    } else {
      /* great helm: straight-sided, slightly waisted at the eyes, closing into a rounded crown */
      const helm = add(
        lathe([
          [0.118, -0.14],
          [0.124, -0.06],
          [0.121, 0.03],
          [0.124, 0.1],
          [0.112, 0.16],
          [0.08, 0.205],
          [0.0, 0.225],
        ]),
        hm,
        this.head,
      );
      helm.scale.z = 1.06;
    }
    const slit = add(BOX(), bd, this.head);
    slit.scale.set(0.19, 0.02, 0.05);
    slit.position.set(0, 0.035, -0.118);
    const nose = add(
      BOX(),
      ghost(
        mat('#d9b44a', {
          metalness: 0.4,
        }),
      ),
      this.head,
    );
    nose.scale.set(0.025, 0.24, 0.04);
    nose.position.set(0, 0, -0.128);
    if (f.L && (f.L === FOES.champion || f.L === FOES.knight)) {
      const pl = add(new THREE.ConeGeometry(0.07, 0.34, 6), bc, this.head);
      pl.position.set(0, 0.37, 0.04);
      pl.rotation.x = 0.3;
    }
    /* limbs: [top radius, bottom radius]; each is stretched between two joints every frame */
    const limb = (a, b, m) => add(new THREE.CylinderGeometry(a, b, 1, 12), m);
    this.arm = [0, 1].map(() => [
      limb(0.046, 0.056, cloth),
      limb(0.038, 0.047, steel),
      add(new THREE.IcosahedronGeometry(0.046, 2), steel),
    ]);
    this.leg = [0, 1].map((i) => {
      const m = own && !i ? [bc, bs, bd].map((x) => x.clone()) : [bc, bs, bd];
      if (own && !i) this.boot = m;
      return [limb(0.064, 0.088, m[0]), limb(0.048, 0.066, m[1]), add(BOX(), m[2])];
    });
    this.leg.forEach((l) => l[2].scale.set(0.088, 0.085, 0.24));
    mergeRigid(this.torso);
    mergeRigid(this.head);
    this.add = add;
    this.mt = {
      steel,
      dark,
      c1,
      c2,
    };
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
    if (w.bow) {
      const c = new THREE.QuadraticBezierCurve3(V(0, -0.66, 0.2), V(0, 0, -0.2), V(0, 0.66, 0.2));
      add(new THREE.TubeGeometry(c, 12, 0.017, 6), wood, S);
      const g = add(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 7), dark, S);
      this.str = [0, 1].map(() => add(new THREE.CylinderGeometry(0.0016, 0.0016, 1, 3), edge));
      this.str.push(add(new THREE.CylinderGeometry(0.009, 0.009, 1, 5), wood));
    } else if (w.head) {
      /* war axe: ash haft, bearded head with a ground edge, langets down the haft, leather grip, back spike */
      const hs = (this.hsteel ??= mat('#6d7277', {
          metalness: 0.6,
          roughness: 0.5,
        })),
        lth = (this.lth ??= mat('#4a2f22', {
          roughness: 0.9,
        })),
        top = L - 0.13;
      const h = add(new THREE.CylinderGeometry(0.017, 0.024, L + 0.42, 8), wood, S);
      h.position.y = (L - 0.42) / 2;
      const gp = add(new THREE.CylinderGeometry(0.027, 0.027, 0.34, 8), lth, S);
      gp.position.y = -0.16;
      for (const y of [-0.32, -0.21, -0.1, 0.01]) {
        const rg = add(new THREE.CylinderGeometry(0.029, 0.029, 0.018, 8), dark, S);
        rg.position.y = y;
      }
      const bt = add(new THREE.SphereGeometry(0.03, 8, 6), hs, S);
      bt.position.y = -0.43;
      bt.scale.y = 0.8;
      const sk = add(new THREE.CylinderGeometry(0.03, 0.032, 0.15, 8), hs, S);
      sk.position.y = top;
      for (const z of [-0.024, 0.024]) {
        const lg = add(BOX(), hs, S);
        lg.scale.set(0.016, 0.26, 0.006);
        lg.position.set(0, top - 0.18, z);
      }
      const sh = new THREE.Shape();
      sh.moveTo(0.02, 0.06);
      sh.lineTo(0.08, 0.055);
      sh.quadraticCurveTo(0.13, 0.07, 0.2, 0.15);
      sh.quadraticCurveTo(0.285, 0.0, 0.215, -0.25);
      sh.quadraticCurveTo(0.12, -0.15, 0.075, -0.07);
      sh.lineTo(0.02, -0.05);
      sh.closePath();
      const hd = add(
        new THREE.ExtrudeGeometry(sh, {
          depth: 0.016,
          bevelEnabled: true,
          bevelThickness: 0.005,
          bevelSize: 0.005,
          bevelSegments: 1,
          curveSegments: 10,
        }),
        hs,
        S,
      );
      hd.position.set(0, top, -0.008);
      const eg = new THREE.Shape();
      eg.moveTo(0.198, 0.152);
      eg.quadraticCurveTo(0.297, 0, 0.214, -0.262);
      eg.quadraticCurveTo(0.255, 0, 0.185, 0.125);
      eg.closePath();
      const ed = add(
        new THREE.ExtrudeGeometry(eg, {
          depth: 0.008,
          bevelEnabled: false,
          curveSegments: 10,
        }),
        edge,
        S,
      );
      ed.position.set(0, top, -0.004);
      const k = add(new THREE.ConeGeometry(0.024, 0.12, 4), hs, S);
      k.rotation.z = PI / 2;
      k.position.set(-0.085, top + 0.005, 0);
      const cap = add(new THREE.ConeGeometry(0.026, 0.05, 8), hs, S);
      cap.position.y = top + 0.1;
    } else {
      const bl = add(new THREE.CylinderGeometry(0.008, w.one ? 0.038 : 0.034, L - 0.14, 4), edge, S);
      bl.position.y = 0.14 + (L - 0.14) / 2;
      bl.scale.z = 0.35;
      const gd = add(BOX(), gold, S);
      gd.scale.set(w.one ? 0.19 : 0.27, 0.035, 0.045);
      gd.position.y = 0.12;
      const gl = w.one ? 0.18 : 0.34,
        gr = add(new THREE.CylinderGeometry(0.02, 0.022, gl, 6), dark, S);
      gr.position.y = 0.11 - gl / 2;
      add(new THREE.IcosahedronGeometry(0.042, 1), gold, S).position.y = 0.08 - gl;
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
  hand(s, a, d, c, fa, P) {
    const f = this.f,
      W = f.W,
      w = (x, y, z) => (fa ? P(x, y, z) : V(...f.world(x, y, z, c * 0.5))),
      j = f.state === 'jab' && f.t < 0.48;
    if (W.bow) {
      if (s < 0) return a.clone();
      const n = w(lerp(-0.1, 0.1, f.pull), 1.5, lerp(0.52, 0.06, f.pull));
      return f.state === 'draw' ? n : w(0.2, 1.14, 0.34);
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
        .lerp(
          W.one
            ? w(-0.27, 1.04, 0.24)
            : a.clone().addScaledVector(d, W.head ? (this.own ? lerp(-0.27, -0.12, f.an.vw) : 0.3) : -0.15),
          b1,
        );
    }
    return W.one
      ? w(-0.27 - 0.02 * f.an.run, 1.04 + 0.06 * f.an.run, 0.24 + 0.22 * sin(f.walk) * f.an.run)
      : a.clone().addScaledVector(d, W.head ? (this.own ? lerp(-0.27, -0.12, f.an.vw) : 0.3) : -0.15);
  }
  draw(dt) {
    const f = this.f;
    if (this.kit !== f.w) {
      this.gear();
      this.hist = [];
    }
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
    let a = V(...f.blade[0]),
      b = V(...f.blade[1]);
    if (A.vw <= 0.06) this.gv = null;
    if (this.own && !W.bow && !fa) {
      /* first person only. Windups and feints are held where the player can see them (the pose g,
         blended in by A.vw); the real blade takes over as the swing is released. Every adjustment
         here is continuous, applied all the time and eased rather than switched on and off, so the
         sword never jumps when an attack starts or ends */
      const K1 = f.atk?.k || f.fk?.[0] || 'slash',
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
    const slashing = (f.state === 'release' || f.state === 'windup') && f.atk.k === 'slash';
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
    if (W.bow && !fa) {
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
    if (this.str) {
      this.sword.updateMatrixWorld();
      const t = [-0.66, 0.66].map((y) => this.sword.localToWorld(V(0, y, 0.2))),
        dr = f.state === 'draw',
        n = dr ? this.hand(1, a, d, c, fa, P) : t[0].clone().lerp(t[1], 0.5);
      this.span(this.str[0], t[0], n);
      this.span(this.str[1], t[1], n);
      const ar = this.str[2];
      ar.visible = dr;
      if (dr) {
        const k = V(-sy * cos(f.pitch), sin(f.pitch), -cy * cos(f.pitch));
        this.span(ar, n, n.clone().addScaledVector(k, 0.78));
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
      this.span(A[0], e, sh);
      this.span(A[1], hand, e);
      A[2].position.copy(hand);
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
  state.models.forEach((m) => m.free());
  state.models = state.fighters.map((f) => new Model(f, f === state.me));
  const t = new Model(state.me, false);
  t.tp = true;
  state.models.push(t);
}
