import * as THREE from 'three';

/* Weapon models, built from simple parts. A weapon lies along its local y axis: the sword hand
   holds it at y = 0 and the striking end is at y = len (the reach the fight uses); hafts and
   pommels run below the hand. Each weapon's `look` (combat/weapons.js) picks a builder and its
   proportions, so forty-odd weapons need no hand-made models. M holds the shared materials. */

const BOX = () => new THREE.BoxGeometry(1, 1, 1);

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
  /* a straight double-edged blade with guard, grip and pommel (the original sword) */
  const blade = (bw, g, gl, base = 0.14) => {
    const b = cyl(bw, 0.008, L - base, M.edge, base, 4);
    b.scale.z = 0.35;
    box(g, 0.035, 0.045, M.gold, 0, base - 0.02, 0);
    cyl(0.022, 0.02, gl, M.dark, base - 0.03 - gl, 6);
    ball(0.042, M.gold, 0, base - 0.06 - gl, 0);
  };

  switch (lk.k) {
    case 'sword': {
      blade(lk.w ?? 0.036, lk.g ?? 0.24, lk.gl ?? 0.25);
      if (lk.quill)
        for (const s of [-1, 1])
          box(0.09, 0.03, 0.04, M.gold, s * (lk.g / 2 + 0.03), 0.09, 0).rotation.z = s * 0.6;
      break;
    }
    case 'curved': {
      /* single-edged and widening toward a clipped point: falchion, messer */
      const bw = lk.w;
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
      if (lk.bands)
        for (const f of [0.55, 0.75, 0.93])
          cyl(lk.r1 * (0.6 + 0.4 * f) + 0.006, lk.r1 * (0.6 + 0.4 * f) + 0.006, 0.03, M.hs, L * f - 0.015, 9);
      break;
    }
    case 'hammer': {
      const s = lk.s ?? 1,
        two = !w.one,
        top = L - 0.05 * s;
      haft(lk.haft ?? (two ? 0.45 : 0.3), top - 0.04 * s, two ? 0.02 : 0.018, two ? M.wood : M.hs);
      box(0.1 * s, 0.07 * s, 0.07 * s, M.hs, 0.05 * s, top, 0);
      box(0.02 * s, 0.08 * s, 0.08 * s, M.steel, 0.11 * s, top, 0);
      cone(0.02 * s, 0.14 * s, M.hs, -0.07 * s, top, 0, Math.PI / 2, 4);
      cone(0.016 * s, 0.12 * s, M.hs, 0, top + 0.08 * s, 0, 0, 4);
      break;
    }
    case 'maul': {
      /* big block head across the haft; wooden for the mallet and the sledgehammer's haft */
      const s = lk.s ?? 1,
        top = L - 0.07 * s;
      haft(w.one ? 0.28 : 0.5, top - 0.06 * s, w.one ? 0.017 : 0.022);
      box(0.3 * s, 0.13 * s, 0.13 * s, lk.wood && w.one ? M.wood : M.hs, 0, top, 0);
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
            javelin: 0.22,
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
      if (kind === 'spear' || kind === 'javelin') {
        const p = cyl(thin ? 0.022 : 0.034, 0.004, head - 0.02, M.edge, y1 + 0.02, 4);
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
