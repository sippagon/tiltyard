import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* Weapon models, built from simple parts. A weapon lies along its local y axis: the sword hand
   holds it at y = 0 and the striking end is at y = len (the reach the fight uses); hafts and
   pommels run below the hand. Each weapon's `look` (combat/weapons.js) picks a builder and its
   proportions, so forty-odd weapons need no hand-made models. M holds the shared materials. */

/* an arrow with its point at the origin, flying along +y, coloured by vertex */
export const ARROW = 0.8;
const part = (g, c) => {
  const o = g.index ? g.toNonIndexed() : g,
    k = new THREE.Color(c),
    n = o.attributes.position.count;
  o.setAttribute(
    'color',
    new THREE.BufferAttribute(
      new Float32Array(n * 3).map((_, i) => [k.r, k.g, k.b][i % 3]),
      3,
    ),
  );
  return o;
};
/* slung across the back, with the fletchings of a few arrows showing */
export function quiverGeo() {
  const g = [
    part(new THREE.CylinderGeometry(0.062, 0.048, 0.5, 9), '#6b432c'),
    part(new THREE.CylinderGeometry(0.066, 0.066, 0.03, 9).translate(0, 0.25, 0), '#c79a3b'),
  ];
  for (let i = 0; i < 5; i++) {
    const x = 0.03 * Math.cos(i * 1.3),
      z = 0.03 * Math.sin(i * 1.3);
    g.push(part(new THREE.CylinderGeometry(0.005, 0.005, 0.2, 4).translate(x, 0.32, z), '#a9824f'));
    g.push(part(new THREE.BoxGeometry(0.04, 0.09, 0.004).rotateY(i).translate(x, 0.38, z), '#f2ead6'));
  }
  return mergeGeometries(g).rotateZ(-0.5).translate(0.03, 0.34, 0.19);
}
/* a supply crate, 1.2 by 0.8 and 0.8 high, with bundles of arrows standing in it */
export function crateGeo() {
  const box = (w, h, d, x, y, z, c) => part(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c),
    g = [box(1.12, 0.62, 0.72, 0, 0.34, 0, '#8a6238'), box(1.0, 0.02, 0.6, 0, 0.66, 0, '#3d2a1b')];
  for (const y of [0.12, 0.6]) g.push(box(1.2, 0.09, 0.8, 0, y, 0, '#5f4026'));
  for (const s of [-1, 1])
    for (const t of [-1, 1]) g.push(box(0.09, 0.7, 0.09, s * 0.56, 0.35, t * 0.36, '#5f4026'));
  for (const s of [-1, 0, 1])
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + s,
        x = s * 0.33 + 0.07 * Math.cos(a),
        z = 0.07 * Math.sin(a) + s * 0.05;
      g.push(part(new THREE.CylinderGeometry(0.008, 0.008, 0.42, 4).translate(x, 0.84, z), '#c9a36a'));
      g.push(box(0.05, 0.13, 0.006, x, 0.99, z, i % 2 ? '#f2ead6' : '#a3182a'));
    }
  return mergeGeometries(g);
}
export function arrowGeo() {
  const vane = (a) =>
    part(new THREE.BoxGeometry(0.042, 0.11, 0.003).translate(0, 0.08 - ARROW, 0).rotateY(a), '#f2ead6');
  return mergeGeometries([
    part(
      new THREE.CylinderGeometry(0.006, 0.006, ARROW - 0.05, 5).translate(0, -ARROW / 2 - 0.025, 0),
      '#a9824f',
    ),
    part(new THREE.ConeGeometry(0.013, 0.06, 4).translate(0, -0.03, 0), '#4d5258'),
    vane(0),
    vane(Math.PI / 2),
  ]);
}
const BOX = () => new THREE.BoxGeometry(1, 1, 1);

/* a crossbow's string: from the tips of the prod, [x, y, z], to the nut that holds it, or straight across */
export const XTIP = [0.35, 0.41, 0.02],
  XNUT = 0.17;
/* a bow's upper limb from the grip to the nock, as [y, z]; the string is on the +z side. The short
   bow's tips curl forward, the war bow is one long bend */
export const bowLimb = ({ h, long }) =>
  long
    ? [
        [0, 0],
        [h * 0.35, -0.002],
        [h * 0.7, 0.05],
        [h, 0.15],
      ]
    : [
        [0, 0],
        [h * 0.3, -0.035],
        [h * 0.65, 0.05],
        [h * 0.88, 0.15],
        [h, 0.14],
      ];
export function buildArms(w, S, add, M) {
  const L = w.len ?? 0.4,
    lk = w.look || { k: 'sword' };
  /* parts: place a mesh in the weapon group */
  const at = (o, x, y, z) => (o.position.set(x, y, z), o);
  const cyl = (rBottom, rTop, h, m, y0, seg = 8) =>
    at(add(new THREE.CylinderGeometry(rTop, rBottom, h, seg), m, S), 0, y0 + h / 2, 0);
  const box = (sx, sy, sz, m, x, y, z) => {
    const o = at(add(BOX(), m, S), x, y, z);
    o.scale.set(sx, sy, sz);
    return o;
  };
  const cone = (r, h, m, x, y, z, rz = 0, seg = 6) => {
    const o = at(add(new THREE.ConeGeometry(r, h, seg), m, S), x, y, z);
    o.rotation.z = rz;
    return o;
  };
  const ball = (r, m, x, y, z, detail = 1) =>
    at(add(new THREE.IcosahedronGeometry(r, detail), m, S), x, y, z);
  const sphere = (r, m, x, y, z) => at(add(new THREE.SphereGeometry(r, 8, 6), m, S), x, y, z);
  /* a flat plate from an outline in the weapon's x (out from the haft) and y (along it) plane */
  const plate = (pts, depth, m, y = 0, x = 0) => {
    const sh = new THREE.Shape();
    sh.moveTo(...pts[0]);
    for (const p of pts.slice(1)) p.length === 4 ? sh.quadraticCurveTo(...p) : sh.lineTo(...p);
    sh.closePath();
    return at(
      add(new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 8 }), m, S),
      x,
      y,
      -depth / 2,
    );
  };
  /* a haft from the butt below the hand up to y1, with a leather grip */
  const haft = (below, y1, r, m = M.wood) => {
    cyl(r * 1.15, r, y1 + below, m, -below);
    cyl(r + 0.009, r + 0.009, 0.22, M.lth, -0.14);
    ball(r + 0.008, M.hs, 0, -below, 0, 0);
  };
  /* scale an outline; mirror one across the haft */
  const sc = (pts, s) => pts.map((p) => p.map((v) => v * s));
  const mir = (pts) => pts.map((p) => p.map((v, i) => (i % 2 ? v : -v)));
  /* an axe or cleaver head from its outline: a bright cutting rim (the whole outline, thin) round a
     thicker dark body pulled back from the edge */
  const axeHead = (pts, s, y, thick = 0.024) => {
    plate(sc(pts, s), 0.008, M.edge, y);
    plate(
      sc(pts, s).map((p) => p.map((v, i) => (i % 2 ? v : v * 0.84))),
      thick,
      M.hs,
      y,
    );
  };
  /* a wooden haft for axes and hammers: butt knob, leather grip at the hands, socket at the top */
  const axeHaft = (below, top, r, sock = 0.1) => {
    cyl(r * 1.3, r, top + below + 0.04, M.wood, -below);
    cyl(r + 0.008, r + 0.008, 0.24, M.lth, -0.2);
    sphere(r + 0.01, M.hs, 0, -below, 0).scale.y = 0.8;
    cyl(r + 0.011, r + 0.009, sock, M.hs, top - sock / 2);
  };
  /* a straight double-edged blade with guard, grip and pommel (the original sword). Options:
     curve (quillons bent toward the blade), pommel ('wheel' disc or 'pear'), ricasso (a leather-
     bound base and parrying lugs, for the greatsword), bow (a knuckle bow, for the cavalry sword) */
  const blade = (bw, g, gl, base = 0.14, o = {}) => {
    const b = cyl(bw, 0.008, L - base, M.edge, base, 4);
    b.scale.z = 0.35;
    box(g, 0.035, 0.045, M.gold, 0, base - 0.02, 0);
    if (o.curve)
      for (const s of [-1, 1])
        box(0.05, 0.026, 0.04, M.gold, s * (g / 2 + 0.012), base - 0.006, 0).rotation.z = s * 0.75;
    cyl(0.022, 0.02, gl, M.dark, base - 0.03 - gl, 6);
    const py = base - 0.06 - gl;
    if (o.pommel === 'wheel') {
      const d = at(add(new THREE.CylinderGeometry(0.048, 0.048, 0.026, 12), M.gold, S), 0, py, 0);
      d.rotation.x = Math.PI / 2;
    } else if (o.pommel === 'pear') ball(0.045, M.gold, 0, py - 0.01, 0).scale.y = 1.5;
    else ball(0.042, M.gold, 0, py, 0);
    if (o.ricasso) {
      cyl(bw * 1.15, bw * 1.15, 0.17, M.lth, base, 6).scale.z = 0.5;
      for (const s of [-1, 1])
        cone(0.014, 0.06, M.gold, s * (bw + 0.035), base + 0.2, 0, (-s * Math.PI) / 2, 4);
    }
    if (o.bow) {
      /* a knuckle bow from the guard to the pommel, and a side ring */
      const r = (base - 0.02 - py) / 2,
        k = at(add(new THREE.TorusGeometry(r, 0.006, 4, 12, Math.PI), M.gold, S), g / 2 - 0.01, py + r, 0);
      k.rotation.z = -Math.PI / 2;
      k.scale.y = 0.55;
      const ring = at(add(new THREE.TorusGeometry(0.04, 0.005, 4, 12), M.gold, S), -0.03, base - 0.02, 0);
      ring.rotation.y = Math.PI / 2;
    }
  };

  switch (lk.k) {
    case 'none':
      break;
    case 'crossbow': {
      /* the stock lies along y with the trigger at the hand; +z is up. A steel prod across the front,
         and a stirrup for the foot. The string and bolt are drawn by render/model.js */
      box(0.036, 0.78, 0.05, M.wood, 0, 0.17, 0);
      box(0.05, 0.2, 0.075, M.wood, 0, -0.2, -0.012);
      box(0.012, 0.44, 0.012, M.lth, 0, 0.32, 0.028);
      box(0.012, 0.13, 0.012, M.hs, 0, 0.02, -0.05).rotation.x = 0.3;
      box(0.03, 0.04, 0.03, M.gold, 0, XNUT, 0.02);
      for (const s of [-1, 1]) {
        box(0.2, 0.03, 0.022, M.hs, s * 0.095, 0.5, 0.012).rotation.z = -s * 0.2;
        box(0.18, 0.022, 0.018, M.hs, s * 0.27, 0.448, 0.012).rotation.z = -s * 0.42;
      }
      box(0.06, 0.05, 0.06, M.lth, 0, 0.5, 0.005);
      const st = at(add(new THREE.TorusGeometry(0.045, 0.007, 5, 12), M.hs, S), 0, 0.6, 0);
      st.scale.y = 1.2;
      break;
    }
    case 'bow': {
      /* two limbs that thin toward the nocks, bent back to the string, round a bound grip. The string
         and arrow move, so render/model.js draws them */
      for (const s of [-1, 1]) {
        const c = new THREE.CatmullRomCurve3(bowLimb(lk).map(([y, z]) => new THREE.Vector3(0, y * s, z))),
          n = 14,
          g = new THREE.TubeGeometry(c, n, lk.r, 6),
          p = g.attributes.position,
          v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          const u = Math.floor(i / 7) / n,
            o = c.getPointAt(u);
          v.fromBufferAttribute(p, i)
            .sub(o)
            .multiplyScalar(1 - 0.55 * u)
            .add(o);
          p.setXYZ(i, v.x, v.y, v.z);
        }
        g.computeVertexNormals();
        add(g, M.wood, S);
        const [y, z] = bowLimb(lk).at(-1);
        sphere(lk.r * 0.75, lk.long ? M.edge : M.hs, 0, y * s, z);
        cyl(lk.r + 0.003, lk.r + 0.002, 0.03, M.lth, s * lk.h * 0.42 - 0.015, 6).position.z = lk.long
          ? -0.035
          : -0.04;
      }
      cyl(lk.r + 0.007, lk.r + 0.007, 0.15, M.lth, -0.075, 8).position.z = -0.005;
      break;
    }
    case 'sword': {
      blade(lk.w ?? 0.036, lk.g ?? 0.24, lk.gl ?? 0.25, 0.14, lk);
      if (lk.quill)
        for (const s of [-1, 1]) {
          box(0.09, 0.03, 0.04, M.gold, s * (lk.g / 2 + 0.03), 0.09, 0).rotation.z = s * 0.6;
          /* the claymore's quatrefoil ends */
          at(add(new THREE.TorusGeometry(0.022, 0.006, 4, 8), M.gold, S), s * (lk.g / 2 + 0.07), 0.13, 0);
        }
      break;
    }
    case 'leaf': {
      /* the short sword: a broad leaf-shaped blade, a short oval guard, a ribbed grip and a ball pommel */
      const bw = lk.w,
        b = 0.12;
      plate(
        [
          [-bw * 0.7, b],
          [-bw * 1.1, b + (L - b) * 0.62],
          [-bw * 0.5, L - 0.06, 0, L],
          [bw * 0.5, L - 0.06, bw * 1.1, b + (L - b) * 0.62],
          [bw * 0.7, b],
        ],
        0.012,
        M.edge,
      );
      cyl(0.05, 0.05, 0.03, M.gold, b - 0.03, 12).scale.z = 0.55;
      cyl(0.022, 0.022, lk.gl, M.wood, b - 0.03 - lk.gl, 8);
      for (let i = 1; i < 4; i++) cyl(0.024, 0.024, 0.008, M.gold, b - 0.03 - (lk.gl * i) / 4, 8);
      ball(0.04, M.gold, 0, b - 0.06 - lk.gl, 0).scale.y = 0.75;
      break;
    }
    case 'knife': {
      /* single-edged, no guard, a wooden handle with a steel bolster */
      const bw = lk.w,
        b = 0.05;
      plate(
        [
          [-bw * 0.4, b],
          [-bw * 0.4, L - 0.01],
          [bw * 0.4, L - 0.01, bw * 0.65, L - 0.12],
          [bw * 0.6, b],
        ],
        0.008,
        M.edge,
      );
      cyl(0.022, 0.022, 0.025, M.hs, b - 0.025, 8);
      const h = cyl(0.02, 0.024, lk.gl, M.wood, b - 0.025 - lk.gl, 8);
      h.scale.z = 0.75;
      break;
    }
    case 'rondel': {
      /* the rondel dagger: a stiff three-sided spike between two steel discs */
      cyl(0.017, 0.003, L - 0.07, M.edge, 0.07, 3);
      cyl(0.045, 0.045, 0.014, M.steel, 0.055, 12);
      cyl(0.019, 0.017, lk.gl, M.wood, 0.055 - lk.gl, 8);
      cyl(0.042, 0.042, 0.016, M.steel, 0.04 - lk.gl, 12);
      break;
    }
    case 'curved': {
      /* single-edged and widening toward a clipped point: falchion, messer */
      const bw = lk.w;
      if (lk.mes) {
        /* the messer: a long knife blade, its back sweeping down to the point; a nail standing out
           from the guard, and a flat grip of wooden scales riveted to the tang */
        plate(
          [
            [-bw * 0.35, 0.14],
            [-bw * 0.35, L - 0.22],
            [-bw * 0.35, L - 0.03, bw * 0.3, L],
            [bw * 0.75, L - 0.28],
            [bw * 0.6, 0.14],
          ],
          0.011,
          M.edge,
        );
        box(lk.g, 0.03, 0.04, M.gold, 0, 0.12, 0);
        box(0.014, 0.014, 0.07, M.gold, 0.015, 0.12, 0.04);
        box(0.034, lk.gl, 0.026, M.wood, 0, 0.105 - lk.gl / 2, 0);
        for (const f of [0.25, 0.75]) box(0.012, 0.012, 0.03, M.gold, 0, 0.105 - lk.gl * f, 0);
        box(0.05, 0.03, 0.03, M.gold, 0.008, 0.09 - lk.gl, 0).rotation.z = -0.4;
        break;
      }
      plate(
        [
          [-bw * 0.4, 0.14],
          [-bw * 0.4, L - 0.08],
          [-bw * 0.4, L, bw * 0.25, L],
          [bw * 1.05, L - 0.2],
          [bw * 0.55, 0.14],
        ],
        0.012,
        M.edge,
      );
      box(lk.g, 0.035, 0.045, M.gold, 0, 0.12, 0);
      cyl(0.022, 0.02, lk.gl, M.dark, 0.11 - lk.gl, 6);
      cyl(0.03, 0.03, 0.025, M.gold, 0.08 - lk.gl, 8);
      break;
    }
    case 'rapier': {
      const b = cyl(lk.w, 0.004, L - 0.12, M.edge, 0.12, 4);
      b.scale.z = 0.6;
      const cup = at(
        add(new THREE.SphereGeometry(0.055, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.gold, S),
        0,
        0.06,
        0,
      );
      cup.scale.y = 0.6;
      const ring = at(add(new THREE.TorusGeometry(0.06, 0.005, 5, 14), M.gold, S), 0, 0.1, 0);
      ring.rotation.x = Math.PI / 2;
      const bow = at(add(new THREE.TorusGeometry(0.1, 0.005, 4, 10, Math.PI), M.gold, S), 0.04, 0.0, 0);
      bow.rotation.z = Math.PI / 2;
      cyl(0.019, 0.017, lk.gl, M.dark, 0.06 - lk.gl, 6);
      ball(0.03, M.gold, 0, 0.04 - lk.gl, 0);
      break;
    }
    case 'katar': {
      const b = cyl(lk.w, 0.006, L - 0.06, M.edge, 0.06, 4);
      b.scale.z = 0.4;
      for (const s of [-1, 1]) box(0.012, 0.2, 0.03, M.hs, s * 0.05, -0.02, 0);
      box(0.1, 0.02, 0.025, M.dark, 0, -0.04, 0);
      box(0.1, 0.03, 0.04, M.hs, 0, 0.06, 0);
      break;
    }
    case 'axe': {
      /* bearded axe head on an ash haft, langets down the haft, back spike (the original war axe at s = 1) */
      const s = lk.s ?? 1,
        top = L - 0.13 * s,
        below = lk.haft ?? 0.42,
        r = 0.017 * Math.min(1.25, Math.max(0.85, s));
      const h = add(new THREE.CylinderGeometry(r, r * 1.41, L + below, 8), M.wood, S);
      h.position.y = (L - below) / 2;
      cyl(0.027, 0.027, 0.34, M.lth, -0.33);
      for (const y of [-0.32, -0.21, -0.1, 0.01]) cyl(0.029, 0.029, 0.018, M.dark, y - 0.009);
      sphere(0.03, M.hs, 0, -below - 0.01, 0).scale.y = 0.8;
      cyl(0.032 * s, 0.03 * s, 0.15 * s, M.hs, top - 0.075 * s);
      for (const z of [-0.024, 0.024]) box(0.016, 0.26 * s, 0.006, M.hs, 0, top - 0.18 * s, z);
      const head = lk.broad
        ? [
            [0.02, 0.09],
            [0.06, 0.08],
            [0.12, 0.12, 0.2, 0.2],
            [0.31, 0.0, 0.2, -0.25],
            [0.11, -0.12, 0.06, -0.06],
            [0.02, -0.05],
          ]
        : [
            [0.02, 0.06],
            [0.08, 0.055],
            [0.13, 0.07, 0.2, 0.15],
            [0.285, 0.0, 0.215, -0.25],
            [0.12, -0.15, 0.075, -0.07],
            [0.02, -0.05],
          ];
      const edge = lk.broad
        ? [
            [0.195, 0.2],
            [0.315, 0, 0.2, -0.245],
            [0.265, 0, 0.18, 0.17],
          ]
        : [
            [0.198, 0.152],
            [0.297, 0, 0.214, -0.262],
            [0.255, 0, 0.185, 0.125],
          ];
      const hd = plate(head, 0.026, M.hs, top);
      hd.scale.set(s, s, 1);
      const ed = plate(edge, 0.008, M.edge, top);
      ed.scale.set(s, s, 1);
      cone(0.024 * s, 0.12 * s, M.hs, -0.085 * s, top + 0.005, 0, Math.PI / 2, 4);
      cone(0.026 * s, 0.05 * s, M.hs, 0, top + 0.1 * s, 0, 0, 8);
      break;
    }
    case 'hatchet': {
      /* small and plain: a straight-topped bit with a little beard and a hammer poll */
      const top = L - 0.06;
      axeHaft(0.3, top, 0.015, 0.09);
      axeHead(
        [
          [0.015, 0.035],
          [0.15, 0.04],
          [0.175, -0.03, 0.145, -0.105],
          [0.07, -0.06, 0.015, -0.035],
        ],
        1,
        top,
        0.02,
      );
      box(0.05, 0.04, 0.04, M.hs, -0.04, top, 0);
      box(0.012, 0.048, 0.048, M.steel, -0.068, top, 0);
      break;
    }
    case 'wedge': {
      /* a woodsman's axe: a symmetric flaring wedge and a flat poll */
      const top = L - 0.11;
      axeHaft(0.32, top, 0.016);
      axeHead(
        [
          [0.015, 0.04],
          [0.1, 0.05],
          [0.18, 0.1],
          [0.205, 0, 0.18, -0.1],
          [0.1, -0.05],
          [0.015, -0.04],
        ],
        1,
        top,
        0.03,
      );
      box(0.04, 0.075, 0.045, M.hs, -0.03, top, 0);
      break;
    }
    case 'double': {
      /* the battle axe: two mirrored crescents, a top spike and langets down the haft */
      const s = lk.s ?? 1.15,
        top = L - 0.17;
      axeHaft(0.5, top, 0.019, 0.17);
      const c = [
        [0.02, 0.05],
        [0.07, 0.05],
        [0.17, 0.15],
        [0.235, 0, 0.17, -0.15],
        [0.07, -0.05],
        [0.02, -0.05],
      ];
      axeHead(c, s, top);
      axeHead(mir(c), s, top);
      cone(0.022, 0.12, M.hs, 0, top + 0.13, 0, 0, 4);
      for (const z of [-0.023, 0.023]) box(0.016, 0.3, 0.006, M.hs, 0, top - 0.2, z);
      break;
    }
    case 'dane': {
      /* the Dane axe: a thin, very broad crescent with tall horns on a long slim haft; no spike */
      const s = lk.s ?? 1.25,
        top = L - 0.24;
      axeHaft(0.6, top, 0.016, 0.17);
      axeHead(
        [
          [0.015, 0.035],
          [0.08, 0.05],
          [0.13, 0.15],
          [0.19, 0.2],
          [0.255, 0, 0.18, -0.22],
          [0.12, -0.13],
          [0.075, -0.05],
          [0.015, -0.035],
        ],
        s,
        top,
        0.014,
      );
      ball(0.022, M.hs, 0, top + 0.1, 0, 0);
      break;
    }
    case 'cleaver': {
      /* the executioner's axe: a huge squared blade hanging below a flat top, a heavy poll, rivets */
      const top = L - 0.1;
      axeHaft(0.55, top, 0.021, 0.2);
      axeHead(
        [
          [0.02, 0.09],
          [0.32, 0.11],
          [0.345, -0.06, 0.3, -0.34],
          [0.16, -0.28],
          [0.07, -0.13],
          [0.02, -0.09],
        ],
        1,
        top,
        0.03,
      );
      box(0.09, 0.12, 0.07, M.hs, -0.055, top, 0);
      for (const [x, y] of [
        [0.08, 0.04],
        [0.14, -0.05],
        [0.08, -0.06],
      ])
        for (const z of [-0.017, 0.017]) sphere(0.011, M.gold, x, top + y, z);
      cyl(0.03, 0.03, 0.26, M.lth, top - 0.5);
      break;
    }
    case 'francisca': {
      /* the throwing axe: a short haft and a head that sweeps up and forward */
      const top = L - 0.17;
      axeHaft(0.26, top, 0.014, 0.08);
      axeHead(
        [
          [0.012, 0.03],
          [0.06, 0.05],
          [0.13, 0.14],
          [0.175, 0.17],
          [0.195, 0.07, 0.14, -0.04],
          [0.07, -0.02],
          [0.012, -0.03],
        ],
        1,
        top,
        0.02,
      );
      break;
    }
    case 'pick': {
      const top = L - 0.08;
      haft(0.38, top, 0.018);
      cyl(0.03, 0.03, 0.09, M.hs, top - 0.045);
      cone(0.024, 0.26, M.hs, 0.13, top, 0, -Math.PI / 2, 4);
      box(0.12, 0.03, 0.05, M.hs, -0.06, top, 0);
      break;
    }
    case 'mace':
    case 'star': {
      const two = !w.one,
        r = lk.r,
        top = L - r;
      haft(lk.haft ?? (two ? 0.45 : 0.3), top - r, two ? 0.02 : 0.018, two ? M.wood : M.hs);
      if (lk.k === 'mace') {
        cyl(r * 0.4, r * 0.4, r * 2.2, M.hs, top - r * 1.1);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2,
            f = box(r * 0.75, r * 2, 0.014, M.steel, Math.cos(a) * r * 0.55, top, Math.sin(a) * r * 0.55);
          f.rotation.y = -a;
        }
        ball(r * 0.35, M.hs, 0, top + r * 1.15, 0, 0);
      } else {
        ball(r, M.hs, 0, top, 0, 1);
        for (let i = 0; i < 12; i++) {
          const yy = 1 - (2 * (i + 0.5)) / 12,
            rr = Math.sqrt(1 - yy * yy),
            a = i * 2.4,
            d = new THREE.Vector3(Math.cos(a) * rr, yy, Math.sin(a) * rr),
            c = at(
              add(new THREE.ConeGeometry(r * 0.22, r * 0.7, 4), M.steel, S),
              d.x * r * 1.2,
              top + d.y * r * 1.2,
              d.z * r * 1.2,
            );
          c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        }
      }
      break;
    }
    case 'club': {
      /* tapered wooden club, iron bands on the big one */
      const below = lk.haft ?? 0.2;
      cyl(lk.r0, lk.r1, L + below, M.wood, -below, 9);
      cyl(lk.r0 + 0.008, lk.r0 + 0.008, 0.18, M.lth, -0.12);
      const rad = (f) => lk.r0 + (lk.r1 - lk.r0) * ((f * L + below) / (L + below));
      if (lk.bands)
        for (const f of [0.55, 0.75, 0.93]) cyl(rad(f) + 0.006, rad(f) + 0.006, 0.03, M.hs, L * f - 0.015, 9);
      if (lk.studs) {
        /* the war club: rows of iron studs on the striking end and an iron cap */
        for (let row = 0; row < 4; row++) {
          const f = 0.6 + row * 0.11;
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + row * 0.6,
              d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)),
              c = at(
                add(new THREE.ConeGeometry(0.014, 0.04, 4), M.steel, S),
                d.x * (rad(f) + 0.012),
                L * f,
                d.z * (rad(f) + 0.012),
              );
            c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
          }
        }
        cyl(lk.r1 + 0.004, lk.r1 * 0.7, 0.04, M.hs, L - 0.005, 9);
      }
      break;
    }
    case 'spikedmace': {
      /* the heavy mace: a long egg of iron set with rows of spikes, on a long wooden haft */
      const r = lk.r,
        top = L - r * 1.3;
      haft(lk.haft ?? 0.45, top - r, 0.021);
      cyl(0.03, 0.026, 0.08, M.hs, top - r * 1.25 - 0.05);
      ball(r, M.hs, 0, top, 0, 1).scale.y = 1.45;
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2 + row * 0.52,
            yy = (row - 1) * 0.55,
            d = new THREE.Vector3(Math.cos(a), yy * 0.6, Math.sin(a)).normalize(),
            c = at(
              add(new THREE.ConeGeometry(r * 0.22, r * 0.75, 4), M.steel, S),
              d.x * r * 1.1,
              top + yy * r * 1.15,
              d.z * r * 1.05,
            );
          c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        }
      cone(r * 0.25, r * 0.9, M.steel, 0, top + r * 1.6, 0, 0, 4);
      break;
    }
    case 'hammer': {
      /* beak: the war hammer's long curved crow's beak and a small checkered face. prongs: the two-
         handed hammer's face of four points, a long top spike and a short back spike */
      const s = lk.s ?? 1,
        two = !w.one,
        top = L - 0.05 * s;
      haft(lk.haft ?? (two ? 0.45 : 0.3), top - 0.04 * s, two ? 0.02 : 0.018, two ? M.wood : M.hs);
      if (two) for (const z of [-0.023, 0.023]) box(0.014, 0.2 * s, 0.005, M.hs, 0, top - 0.14 * s, z);
      box(0.1 * s, 0.07 * s, 0.07 * s, M.hs, 0.05 * s, top, 0);
      if (lk.prongs) {
        box(0.02 * s, 0.085 * s, 0.085 * s, M.steel, 0.105 * s, top, 0);
        for (const y of [-0.024, 0.024])
          for (const z of [-0.024, 0.024])
            cone(0.014 * s, 0.04 * s, M.steel, 0.125 * s, top + y * s, z * s, -Math.PI / 2, 4);
        cone(0.02 * s, 0.1 * s, M.hs, -0.05 * s, top, 0, Math.PI / 2, 4);
        cone(0.018 * s, 0.24 * s, M.hs, 0, top + 0.14 * s, 0, 0, 4);
      } else if (lk.beak) {
        box(0.016 * s, 0.06 * s, 0.06 * s, M.steel, 0.1 * s, top, 0);
        /* the beak: one long point bending down from a collar */
        box(0.05 * s, 0.05 * s, 0.05 * s, M.hs, -0.03 * s, top, 0);
        cone(0.024 * s, 0.22 * s, M.hs, -0.15 * s, top - 0.025 * s, 0, Math.PI / 2 + 0.28, 4);
        cone(0.014 * s, 0.08 * s, M.hs, 0, top + 0.06 * s, 0, 0, 4);
      } else {
        box(0.02 * s, 0.08 * s, 0.08 * s, M.steel, 0.11 * s, top, 0);
        cone(0.02 * s, 0.14 * s, M.hs, -0.07 * s, top, 0, Math.PI / 2, 4);
        cone(0.016 * s, 0.12 * s, M.hs, 0, top + 0.08 * s, 0, 0, 4);
      }
      break;
    }
    case 'maul': {
      /* big head across the haft: a steel block (sledgehammer), or with drum a round barrel: iron
         for the maul, plain wood for the mallet */
      const s = lk.s ?? 1,
        top = L - 0.07 * s,
        wood = lk.wood && w.one;
      haft(w.one ? 0.28 : 0.5, top - 0.06 * s, w.one ? 0.017 : 0.022);
      if (lk.drum) {
        const d = at(
          add(new THREE.CylinderGeometry(0.075 * s, 0.075 * s, 0.3 * s, 12), wood ? M.wood : M.hs, S),
          0,
          top,
          0,
        );
        d.rotation.z = Math.PI / 2;
        for (const x of wood ? [-0.1, 0.1] : [-0.14, -0.05, 0.05, 0.14]) {
          const b = at(
            add(new THREE.CylinderGeometry(0.081 * s, 0.081 * s, 0.022 * s, 12), wood ? M.dark : M.steel, S),
            x * s,
            top,
            0,
          );
          b.rotation.z = Math.PI / 2;
        }
        break;
      }
      box(0.3 * s, 0.13 * s, 0.13 * s, wood ? M.wood : M.hs, 0, top, 0);
      for (const x of [-0.15, 0.15]) box(0.012 * s, 0.14 * s, 0.14 * s, M.steel, x * s, top, 0);
      break;
    }
    case 'shovel': {
      haft(0.5, L - 0.26, 0.018);
      plate(
        [
          [-0.1, 0],
          [0.1, 0],
          [0.11, 0.2],
          [0, 0.29],
          [-0.11, 0.2],
        ],
        0.01,
        M.hs,
        L - 0.29,
      );
      cyl(0.03, 0.022, 0.08, M.hs, L - 0.32);
      break;
    }
    case 'goedendag': {
      const below = 0.45;
      cyl(0.028, 0.06, L + below - 0.14, M.wood, -below, 9);
      cyl(0.036, 0.036, 0.2, M.lth, -0.14);
      for (const y of [0.55, 0.72]) cyl(0.05, 0.05, 0.03, M.hs, L * y, 9);
      cyl(0.062, 0.03, 0.05, M.hs, L - 0.15, 9);
      cone(0.03, 0.16, M.steel, 0, L - 0.02, 0, 0, 4);
      break;
    }
    case 'pole': {
      /* a shaft running back past the hands, and a head at the striking end */
      const kind = lk.head,
        staff = kind === 'staff',
        thin = kind === 'javelin',
        butt = staff ? 0.9 : lk.one ? 0.2 : 0.35,
        head =
          {
            spear: 0.3,
            javelin: 0.4,
            halberd: 0.42,
            glaive: 0.6,
            poleaxe: 0.36,
            polehammer: 0.36,
            staff: 0,
          }[kind] ?? 0.3,
        r = thin ? 0.012 : lk.one ? 0.015 : 0.018,
        y1 = L - head;
      cyl(r * 1.1, r, y1 + butt, M.wood, -butt);
      cyl(r + 0.004, r + 0.004, 0.05, M.hs, -butt);
      if (staff) {
        cyl(r + 0.004, r + 0.004, 0.06, M.hs, L - 0.06);
        cyl(r + 0.003, r + 0.003, 0.3, M.lth, -0.1);
        break;
      }
      cyl(r + 0.006, r + 0.004, 0.08, M.hs, y1 - 0.04);
      if (kind === 'javelin') {
        /* a pilum: a long thin iron shank and a small pyramid point */
        cyl(0.007, 0.006, head - 0.07, M.hs, y1 + 0.02, 6);
        cone(0.017, 0.07, M.edge, 0, L - 0.035, 0, 0, 4);
      } else if (kind === 'spear' && !lk.one) {
        /* a winged spear: a broad leaf blade with a raised spine, and two lugs below it */
        const b = y1 + 0.03,
          hl = head - 0.03;
        plate(
          [
            [-0.016, 0],
            [-0.046, hl * 0.32],
            [-0.02, hl * 0.8, 0, hl],
            [0.02, hl * 0.8, 0.046, hl * 0.32],
            [0.016, 0],
          ],
          0.008,
          M.edge,
          b,
        );
        cyl(0.012, 0.003, hl, M.hs, b, 4).scale.x = 0.5;
        for (const sd of [-1, 1])
          box(0.06, 0.016, 0.016, M.hs, sd * 0.04, y1 - 0.01, 0).rotation.z = sd * 0.35;
      } else if (kind === 'spear') {
        const p = cyl(0.034, 0.004, head - 0.02, M.edge, y1 + 0.02, 4);
        p.scale.z = 0.35;
      } else if (kind === 'glaive') {
        plate(
          [
            [-0.012, 0],
            [-0.012, head - 0.06],
            [-0.012, head, 0.03, head],
            [0.07, head - 0.25],
            [0.05, 0],
          ],
          0.012,
          M.edge,
          y1,
        );
      } else {
        /* halberd, pole axe and polehammer share a top spike and a socket */
        const sp = cyl(
          0.02,
          0.004,
          kind === 'halberd' ? 0.26 : 0.18,
          M.edge,
          L - (kind === 'halberd' ? 0.26 : 0.18),
          4,
        );
        sp.scale.z = 0.5;
        const mid = y1 + 0.12;
        if (kind === 'halberd') {
          plate(
            [
              [0.015, 0.1],
              [0.12, 0.13],
              [0.2, 0.06, 0.22, -0.06],
              [0.12, -0.04],
              [0.015, -0.06],
            ],
            0.012,
            M.hs,
            mid,
          );
          cone(0.02, 0.13, M.hs, -0.07, mid + 0.02, 0, Math.PI / 2 + 0.4, 4);
        } else if (kind === 'poleaxe') {
          plate(
            [
              [0.015, 0.06],
              [0.13, 0.09],
              [0.17, 0, 0.13, -0.08],
              [0.015, -0.04],
            ],
            0.012,
            M.hs,
            mid,
          );
          box(0.07, 0.05, 0.05, M.hs, -0.05, mid, 0);
        } else {
          box(0.09, 0.06, 0.06, M.hs, 0.06, mid, 0);
          for (const z of [-0.02, 0.02]) box(0.02, 0.02, 0.02, M.steel, 0.115, mid, z);
          cone(0.018, 0.12, M.hs, -0.07, mid, 0, Math.PI / 2, 4);
        }
        for (const z of [-0.02, 0.02]) box(0.012, 0.22, 0.004, M.hs, 0, y1 - 0.06, z);
      }
      break;
    }
    default:
      blade(0.036, 0.24, 0.25);
  }
}
