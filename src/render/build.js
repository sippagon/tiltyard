import * as THREE from 'three';
import { PI, cos, ease, fxRnd, lerp, sin } from '../core/util.js';
import { mergeRigid } from './model.js';
import { mat } from './scene.js';

/* What the maps with walls (castle.js, village.js) are both built from. */

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/* a mesh into a group */
export function piece(to, g, m, x, y, z, ry = 0, rx = 0, rz = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  to.add(o);
  return o;
}
/* a stone block whose courses keep their size however big it is */
export function block(w, h, d) {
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
export const ground = (G, map) => {
  const o = piece(G, new THREE.PlaneGeometry(44, 120), mat('#fff', { map }), 0, 0, 0.5, 0, -PI / 2);
  o.castShadow = false;
};
/* farm things to hide behind: w is the wall, add() puts a piece among what stands still */
export function prop(w, add, { wood, dark, straw, stone, roof, red, cream }) {
  const x = (w.x0 + w.x1) / 2,
    z = (w.z0 + w.z1) / 2,
    W = w.x1 - w.x0,
    D = w.z1 - w.z0;
  if (w.kind === 'cart') {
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
/* a stake fence through the points [x, z] */
export function fence(inst, put, wood, posts) {
  inst(
    new THREE.CylinderGeometry(0.02, 0.12, 1.5, 5),
    wood,
    posts.length,
    (i, I) =>
      put(I, i, posts[i][0], 0.7, posts[i][1], 0, [1, 0.85 + fxRnd() * 0.3, 1], 0, (fxRnd() - 0.5) * 0.2),
    1,
  );
}
/* woods to either side, hills all round */
export function country(G, inst, put) {
  inst(new THREE.ConeGeometry(1.7, 6, 7), mat('#4f6136'), 90, (i, I) => {
    const s = 0.8 + fxRnd() * 0.9,
      e = i % 2 ? 1 : -1;
    put(I, i, e * (24 + fxRnd() * 34), 3 * s, lerp(-60, 80, fxRnd()), fxRnd() * 6, [s, s, s]);
  });
  const hills = new THREE.Group(),
    m = mat('#7f8a55');
  G.add(hills);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.3,
      o = piece(hills, new THREE.IcosahedronGeometry(28, 1), m, cos(a) * 135, -11, sin(a) * 135);
    o.scale.y = 0.7;
    o.castShadow = false;
  }
}
/* people looking on: men are [x, y, z, phase]. Returns bob(t), which has them cheer */
export function onlookers(inst, put, men, coats) {
  const N = men.length,
    skin = ['#c98e68', '#e0ad86', '#8a5a3c', '#5d3b28'],
    M = new THREE.Color(),
    crew = (geo, up, col) => [
      inst(geo, mat('#fff'), N, (i, I) => {
        put(I, i, men[i][0], men[i][1] + up, men[i][2]);
        I.setColorAt(i, M.set(col[(fxRnd() * 4) | 0]));
      }),
      up,
    ],
    parts = [
      crew(new THREE.CylinderGeometry(0.16, 0.27, 1.35, 7), 0.68, coats),
      crew(new THREE.IcosahedronGeometry(0.16, 1), 1.5, skin),
    ];
  return (t, cheer) => {
    for (const [I, up] of parts) {
      men.forEach(([x, y, z, p], i) =>
        put(I, i, x, y + up + Math.abs(sin(t * (2 + cheer * 7) + p)) * (0.02 + cheer * 0.22), z),
      );
      I.instanceMatrix.needsUpdate = true;
    }
  };
}
/* a door of two leaves at z, w wide each and h high; returns them to be turned about their hinges */
export const leaves = (G, z, w, h, wood, iron) =>
  [-1, 1].map((s) => {
    const p = new THREE.Group(),
      inn = new THREE.Group();
    p.position.set(s * w, 0, z);
    piece(inn, box(w, h, 0.26), wood, (-s * w) / 2, h / 2, 0);
    for (const y of [0.25, 0.5, 0.78]) piece(inn, box(w - 0.05, 0.2, 0.32), iron, (-s * w) / 2, h * y, 0);
    mergeRigid(inn);
    p.add(inn);
    G.add(p);
    return p;
  });
export const swing = (pair, k) => pair.forEach((p, i) => (p.rotation.y = (i ? -1 : 1) * ease(k) * 1.75));
/* a ring on the ground. Drawn from the first frame on, unseen: its shader is then ready, with no hitch
   when it appears */
export function circle(G, o) {
  const m = new THREE.MeshBasicMaterial({ color: '#f2ead6', toneMapped: false, transparent: true }),
    ring = new THREE.Mesh(new THREE.RingGeometry(o.r - 0.16, o.r, 64), m);
  ring.rotation.x = -PI / 2;
  ring.position.set(o.x, 0.025, o.z);
  ring.frustumCulled = false;
  m.depthWrite = false;
  G.add(ring);
  return m;
}
