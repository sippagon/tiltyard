import * as THREE from 'three';
import { state } from '../core/state.js';
import { PI, clamp, cos, ease, fxRnd, lerp, max, min, sin } from '../core/util.js';
import { RAM } from '../game/maps/siege.js';
import { mergeRigid } from './model.js';
import { paintLane, paintStone, paintStripes } from './paint.js';
import { mat } from './scene.js';

/* Draws the castle siege (game/maps/siege.js) into the group G: road and camp, curtain wall and gate,
   courtyard, great hall. What stands still is merged by material, so the whole castle costs a few
   dozen draw calls. Returns what moves: tick(t) places the ram, the doors and the ring. */

const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/* a stone block whose courses keep their size however big it is */
function block(w, h, d) {
  const g = box(w, h, d),
    uv = g.attributes.uv,
    S = 4.5;
  [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ].forEach(([a, b], f) => {
    for (let i = f * 4; i < f * 4 + 4; i++) uv.setXY(i, (uv.getX(i) * a) / S, (uv.getY(i) * b) / S);
  });
  return g;
}

export function buildCastle(G, inst, put) {
  const map = state.map,
    B = map.bounds,
    st = paintStone();
  st.wrapS = st.wrapT = THREE.RepeatWrapping;
  const stone = mat('#fff', { map: st }),
    wood = mat('#7b5532'),
    dark = mat('#4f3622'),
    iron = mat('#4b4f55'),
    straw = mat('#d3ab52'),
    roof = mat('#6f4a44'),
    red = mat('#a3182a'),
    /* the garrison's colour and the besiegers' */
    ours = mat(map.attack ? '#a3182a' : '#2b6cb0'),
    theirs = mat(map.attack ? '#2b6cb0' : '#a3182a'),
    cream = mat('#f2ead6'),
    gold = mat('#c79a3b');
  const still = new THREE.Group(),
    add = (g, m, x, y, z, ry = 0, rx = 0, rz = 0, to = still) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
      return o;
    };
  G.add(still);
  /* the ground */
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(44, 120), mat('#fff', { map: paintLane() }));
  lane.rotation.x = -PI / 2;
  lane.position.set(0, 0, 0.5);
  lane.receiveShadow = true;
  G.add(lane);

  const merlons = [],
    crest = (x0, x1, z0, z1, y) => {
      const l = max(x1 - x0, z1 - z0),
        n = Math.round(l / 1.3);
      for (let i = 0; i < n; i++) {
        const q = (i + 0.5) / n;
        merlons.push([
          x1 - x0 > z1 - z0 ? lerp(x0, x1, q) : (x0 + x1) / 2,
          y + 0.35,
          x1 - x0 > z1 - z0 ? (z0 + z1) / 2 : lerp(z0, z1, q),
          x1 - x0 > z1 - z0 ? 0 : PI / 2,
        ]);
      }
    };
  const wall = (x0, x1, z0, z1, h, y = 0) =>
    add(block(x1 - x0, h, z1 - z0), stone, (x0 + x1) / 2, y + h / 2, (z0 + z1) / 2);
  for (const w of map.walls) {
    const x = (w.x0 + w.x1) / 2,
      z = (w.z0 + w.z1) / 2,
      W = w.x1 - w.x0,
      D = w.z1 - w.z0;
    if (w.kind === 'curtain') {
      wall(w.x0, w.x1, w.z0, w.z1, w.h);
      crest(w.x0, w.x1, w.z1 - 0.5, w.z1, w.h);
      /* the sally port */
      const s = x > 0 ? 1 : -1;
      add(box(1.8, 2.5, 0.12), dark, s * 11, 1.25, w.z1 + 0.05);
      add(box(2.2, 0.3, 0.3), wood, s * 11, 2.6, w.z1 + 0.08);
      add(box(1.3, 3, 0.06), ours, s * 8.4, 4.6, w.z1 + 0.05);
      add(box(0.4, 1.9, 0.08), cream, s * 8.4, 4.7, w.z1 + 0.06);
    } else if (w.kind === 'tower') {
      wall(w.x0, w.x1, w.z0, w.z1, w.h);
      crest(w.x0, w.x1, w.z1 - 0.5, w.z1, w.h);
      crest(w.x0, w.x0 + 0.5, w.z0, w.z1 - 0.6, w.h);
      crest(w.x1 - 0.5, w.x1, w.z0, w.z1 - 0.6, w.h);
      for (const y of [3.2, 5.8]) add(box(0.22, 1.1, 0.08), dark, x, y, w.z1 + 0.01);
    } else if (w.kind === 'hall') {
      wall(w.x0, w.x1, w.z0, w.z1, w.h);
      add(box(1.2, 2.8, 0.06), ours, x, 3.4, w.z1 + 0.05);
      add(box(0.36, 1.8, 0.08), cream, x, 3.5, w.z1 + 0.06);
    } else if (w.kind === 'column') {
      add(new THREE.CylinderGeometry(0.38, 0.42, w.h, 10), stone, x, w.h / 2, z);
      add(box(1.1, 0.35, 1.1), stone, x, 0.17, z);
      add(box(1.1, 0.35, 1.1), stone, x, w.h - 0.2, z);
    } else if (w.kind === 'throne') {
      add(box(W, 0.55, D), wood, x, 0.27, z);
      add(box(W, 2.3, 0.2), wood, x, 1.15, w.z0 + 0.1);
      add(box(W - 0.3, 1.5, 0.1), red, x, 1.25, w.z0 + 0.22);
      for (const s of [-1, 1]) {
        add(box(0.16, 0.95, D), wood, x + s * (W / 2 - 0.08), 0.47, z);
        add(new THREE.IcosahedronGeometry(0.13, 1), gold, x + s * (W / 2 - 0.1), 2.4, w.z0 + 0.1);
      }
    } else if (w.kind === 'cart') {
      add(box(W, 0.35, D * 0.8), wood, x, 0.72, z);
      add(box(W, 0.3, 0.08), dark, x, 1, z - D * 0.38);
      add(box(W, 0.3, 0.08), dark, x, 1, z + D * 0.38);
      for (const s of [-1, 1])
        add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 12), dark, x + 0.3, 0.5, z + s * D * 0.45, 0, PI / 2);
      add(box(1, 0.4, 0.8), straw, x - 0.3, 1.05, z, 0.2);
    } else if (w.kind === 'hay') {
      add(box(W, 0.6, D), straw, x, 0.3, z);
      add(box(W * 0.7, 0.6, D * 0.8), straw, x + 0.1, 0.88, z, 0.25);
    } else if (w.kind === 'well') {
      add(new THREE.CylinderGeometry(0.85, 0.9, 1, 12), stone, x, 0.5, z);
      add(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 12), dark, x, 1, z);
      for (const s of [-1, 1]) add(box(0.12, 2.3, 0.12), wood, x + s * 0.72, 1.15, z);
      add(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 7), wood, x, 1.9, z, 0, 0, PI / 2);
      add(new THREE.ConeGeometry(1.25, 0.8, 4), roof, x, 2.6, z, PI / 4);
    } else if (w.kind === 'stall') {
      add(box(W * 0.8, 0.9, D * 0.8), wood, x, 0.45, z);
      for (const a of [-1, 1])
        for (const b of [-1, 1])
          add(box(0.1, 2.3, 0.1), dark, x + a * (W / 2 - 0.1), 1.15, z + b * (D / 2 - 0.1));
      add(box(W + 0.3, 0.08, D + 0.3), x < 0 ? red : cream, x, 2.35, z, 0, 0, x < 0 ? 0.12 : -0.12);
    }
  }
  /* over the gate and the hall door */
  wall(-2.7, 2.7, -9.5, -6.5, 1.9, 4.6);
  crest(-2.7, 2.7, -7, -6.5, 6.5);
  wall(-2.1, 2.1, -36.6, -35.4, 1.5, 4);
  /* side and back walls of the castle, just outside the ground a fighter can use */
  for (const s of [-1, 1]) {
    wall(min(s * 14, s * 15.4), max(s * 14, s * 15.4), -56.4, -9.5, 5.5);
    crest(min(s * 14, s * 14.5), max(s * 14, s * 14.5), -56, -9.6, 5.5);
    /* a tower at each corner of the front */
    add(new THREE.CylinderGeometry(3, 3.4, 11, 12), stone, s * 17.4, 5.5, -7.5);
    add(new THREE.CylinderGeometry(3.5, 3.5, 1.1, 12), stone, s * 17.4, 11, -7.5);
    add(new THREE.ConeGeometry(3.8, 5, 12), roof, s * 17.4, 14, -7.5);
  }
  wall(-15.4, 15.4, -56.4, -55, 7.5);
  crest(-15.4, 15.4, -55.5, -55, 7.5);
  /* the keep behind the hall */
  for (const [x, z, r, h] of [
    [-9, -64, 4.4, 19],
    [9, -66, 5, 24],
    [0, -72, 5.6, 29],
  ]) {
    add(new THREE.CylinderGeometry(r, r * 1.08, h, 12), stone, x, h / 2, z);
    add(new THREE.CylinderGeometry(r * 1.14, r * 1.14, 1.3, 12), stone, x, h, z);
    add(new THREE.ConeGeometry(r * 1.2, r * 1.6, 12), roof, x, h + r * 0.8 + 0.6, z);
  }
  /* the hall's roof beams; the thatch is gone, so the sun comes in */
  for (const z of [-39, -42, -45, -48, -51]) {
    add(box(28.4, 0.35, 0.35), dark, 0, 5.3, z);
    for (const s of [-1, 1]) add(box(0.18, 2.6, 1.1), s > 0 ? ours : gold, s * 13.85, 3.6, z);
  }
  /* the camp */
  const stripe = [
    mat('#fff', {
      map: paintStripes(map.attack ? '#2b6cb0' : '#a3182a', '#f2ead6', 100),
      side: THREE.DoubleSide,
    }),
    mat('#fff', { map: paintStripes('#d9a521', '#7c0f1f', 101), side: THREE.DoubleSide }),
  ];
  for (const [x, z, i] of [
    [-19, 50, 0],
    [19, 47, 1],
    [-19.5, 38, 1],
    [19.5, 36, 0],
    [-7, 62, 0],
    [6, 63, 1],
  ]) {
    add(new THREE.CylinderGeometry(2.5, 2.8, 2.5, 14, 1, true), stripe[i], x, 1.25, z);
    add(new THREE.ConeGeometry(3.2, 2.7, 14, 1, true), stripe[i], x, 3.8, z);
  }
  for (const [x, z] of [
    [-14.6, 46],
    [14.6, 42],
    [-14.6, 24],
    [14.6, 16],
    [-14.6, 4],
  ]) {
    add(new THREE.CylinderGeometry(0.05, 0.07, 5, 6), wood, x, 2.5, z);
    add(box(0.05, 2, 0.85), z > 10 ? theirs : ours, x, 3.7, z + 0.5);
  }
  mergeRigid(still);

  inst(
    box(0.75, 0.75, 0.5),
    stone,
    merlons.length,
    (i, I) => put(I, i, merlons[i][0], merlons[i][1], merlons[i][2], merlons[i][3]),
    1,
  );
  /* a stake fence along the road, and at the back of the camp */
  const posts = [];
  for (let z = -4; z < 56.6; z += 0.62) posts.push([-14.7, z], [14.7, z]);
  for (let x = -14.4; x < 14.6; x += 0.62) posts.push([x, 56.7]);
  inst(
    new THREE.CylinderGeometry(0.02, 0.12, 1.5, 5),
    wood,
    posts.length,
    (i, I) =>
      put(I, i, posts[i][0], 0.7, posts[i][1], 0, [1, 0.85 + fxRnd() * 0.3, 1], 0, (fxRnd() - 0.5) * 0.2),
    1,
  );
  inst(new THREE.ConeGeometry(1.7, 6, 7), mat('#4f6136'), 90, (i, I) => {
    const s = 0.8 + fxRnd() * 0.9,
      e = i % 2 ? 1 : -1;
    put(I, i, e * (24 + fxRnd() * 34), 3 * s, lerp(-60, 80, fxRnd()), fxRnd() * 6, [s, s, s]);
  });
  const hills = new THREE.Group();
  G.add(hills);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.3,
      o = add(
        new THREE.IcosahedronGeometry(28, 1),
        (hills.m ??= mat('#7f8a55')),
        cos(a) * 135,
        -11,
        sin(a) * 135,
        0,
        0,
        0,
        hills,
      );
    o.scale.y = 0.7;
    o.castShadow = false;
  }
  /* the garrison looks on from the walls */
  const N = 44,
    men = [];
  for (let i = 0; i < N; i++) {
    const s = i % 2 ? 1 : -1;
    men.push(
      i < 16
        ? [s * (8 + fxRnd() * 5.5), 6.5, -8, fxRnd() * 7]
        : [s * (14.8 + fxRnd() * 0.3), 5.5, lerp(-54, -11, fxRnd()), fxRnd() * 7],
    );
  }
  const coats = [...(map.attack ? ['#a3182a', '#86192a'] : ['#2b6cb0', '#24598f']), '#f2ead6', '#4b6b3a'],
    skin = ['#c98e68', '#e0ad86', '#8a5a3c', '#5d3b28'],
    bodies = inst(new THREE.CylinderGeometry(0.16, 0.27, 1.35, 7), mat('#fff'), N, (i, I) => {
      put(I, i, men[i][0], men[i][1] + 0.68, men[i][2]);
      I.setColorAt(i, new THREE.Color(coats[(fxRnd() * 4) | 0]));
    }),
    heads = inst(new THREE.IcosahedronGeometry(0.16, 1), mat('#fff'), N, (i, I) => {
      put(I, i, men[i][0], men[i][1] + 1.5, men[i][2]);
      I.setColorAt(i, new THREE.Color(skin[(fxRnd() * 4) | 0]));
    });

  /* the ram: a roofed cart with a great log slung under it */
  const ram = new THREE.Group(),
    frame = new THREE.Group(),
    log = new THREE.Group(),
    wheels = [];
  for (const s of [-1, 1]) {
    add(box(0.16, 0.2, 4.4), dark, s * 0.85, 0.5, 0, 0, 0, 0, frame);
    for (const z of [-1.9, 0, 1.9]) add(box(0.14, 1.6, 0.14), dark, s * 0.85, 1.2, z, 0, 0, 0, frame);
    add(box(1.25, 0.08, 4.7), roof, s * 0.52, 2.28, 0, 0, 0, s * -0.62, frame);
    for (const z of [-1.5, 1.5]) {
      const w = add(
        new THREE.CylinderGeometry(0.46, 0.46, 0.13, 12),
        wood,
        s * 1.02,
        0.46,
        z,
        0,
        0,
        PI / 2,
        G,
      );
      G.remove(w);
      ram.add(w);
      wheels.push(w);
    }
  }
  for (const z of [-1.9, 0, 1.9]) add(box(1.8, 0.14, 0.14), dark, 0, 1.95, z, 0, 0, 0, frame);
  mergeRigid(frame);
  add(new THREE.CylinderGeometry(0.24, 0.27, 4.6, 9), wood, 0, 1.15, -0.6, 0, PI / 2, 0, log);
  add(new THREE.ConeGeometry(0.33, 0.6, 8), iron, 0, 1.15, -3.1, 0, -PI / 2, 0, log);
  add(new THREE.CylinderGeometry(0.33, 0.33, 0.35, 8), iron, 0, 1.15, -2.65, 0, PI / 2, 0, log);
  for (const z of [-1.9, 1.2]) add(box(0.05, 0.8, 0.05), iron, 0, 1.6, z, 0, 0, 0, log);
  mergeRigid(log);
  ram.add(frame, log);
  G.add(ram);

  /* doors: two leaves each. The gate is beaten flat, the hall's swing open */
  const leaves = (z, w, h) =>
    [-1, 1].map((s) => {
      const p = new THREE.Group(),
        inn = new THREE.Group();
      p.position.set(s * w, 0, z);
      add(box(w, h, 0.26), wood, (-s * w) / 2, h / 2, 0, 0, 0, 0, inn);
      for (const y of [0.25, 0.5, 0.78])
        add(box(w - 0.05, 0.2, 0.32), iron, (-s * w) / 2, h * y, 0, 0, 0, 0, inn);
      mergeRigid(inn);
      p.add(inn);
      G.add(p);
      return p;
    });
  const gate = leaves(-8, 2.6, 4.6),
    hall = leaves(-36, 2, 4),
    ringM = new THREE.MeshBasicMaterial({ color: '#f2ead6', toneMapped: false, transparent: true }),
    ring = new THREE.Mesh(new THREE.RingGeometry(map.ring.r - 0.16, map.ring.r, 64), ringM);
  ring.rotation.x = -PI / 2;
  ring.position.set(map.ring.x, 0.025, map.ring.z);
  /* drawn from the first frame on, unseen: its shader is then ready, with no hitch when it appears */
  ring.frustumCulled = false;
  ringM.depthWrite = false;
  G.add(ring);

  const M = new THREE.Color();
  return {
    tick(t) {
      const m = state.map;
      if (!m) return;
      const R = m.walls.find((w) => w.ram),
        z = (R.z0 + R.z1) / 2,
        g = m.walls.find((w) => w.kind === 'gate'),
        h = m.walls.find((w) => w.kind === 'halldoor'),
        since = (w) => (w.open ? clamp((state.now - w.open) / 0.7, 0, 1) : 0);
      ram.position.z = z;
      for (const w of wheels) w.rotation.x = -(RAM.from - z) / 0.46;
      /* drawn back slowly, then forward into the gate */
      const k = m.blow === undefined ? -1 : state.now - m.blow;
      log.position.z =
        k < 0 || k > 1.4 ? 0 : k < 1 ? 0.9 * ease(k) : lerp(0.9, -1, sin(min(1, (k - 1) / 0.2) * PI * 0.72));
      const gk = since(g);
      gate.forEach((p, i) => {
        p.rotation.x = -gk * gk * 1.53;
        p.rotation.y = (i ? -1 : 1) * gk * 0.12;
        p.position.y = gk * 0.12;
      });
      hall.forEach((p, i) => (p.rotation.y = (i ? -1 : 1) * ease(since(h)) * 1.75));
      ringM.opacity = m.stage === 1 ? 1 : 0;
      ringM.color.copy(M.set(m.tint || '#f2ead6'));
      state.cheer = max(0, state.cheer - 0.006);
      for (let i = 0; i < N; i++) {
        const [x, y, q, p] = men[i],
          b = Math.abs(sin(t * (2 + state.cheer * 7) + p)) * (0.02 + state.cheer * 0.22);
        put(bodies, i, x, y + 0.68 + b, q);
        put(heads, i, x, y + 1.5 + b, q);
      }
      bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
    },
  };
}
