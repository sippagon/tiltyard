import * as THREE from 'three';
import { state } from '../core/state.js';
import { $, PI, abs, cos, max, min, fxRnd, sin, sqrt } from '../core/util.js';

/* ---------- Scene ---------- */
let yardG,
  groundM,
  sunL,
  arrowM = [],
  kickback = 0,
  crowdH;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  UP = [0, 1, 0];
/* Cel shading: every surface is lit in a few flat bands instead of a smooth falloff. The ramp is
   shared by all materials; its values are the brightness of each band, darkest first. */
let ramp;
const toonRamp = () =>
  (ramp ??= (() => {
    const t = new THREE.DataTexture(new Uint8Array([92, 150, 208, 255]), 4, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  })());
/* metalness and roughness are accepted (callers describe the surface) but toon shading ignores them */
// eslint-disable-next-line no-unused-vars
export const mat = (c, { metalness, roughness, ...o } = {}) =>
  new THREE.MeshToonMaterial({
    color: c,
    gradientMap: toonRamp(),
    flatShading: true,
    ...o,
  });
export function tex(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function init3D() {
  state.R = new THREE.WebGLRenderer({
    canvas: $('view'),
    antialias: true,
  });
  state.R.setPixelRatio(min(devicePixelRatio || 1, 1.5));
  state.R.shadowMap.enabled = true;
  /* crisp shadow edges suit the cel look better than soft ones */
  state.R.shadowMap.type = THREE.PCFShadowMap;
  state.R.toneMapping = THREE.ACESFilmicToneMapping;
  state.R.toneMappingExposure = 0.98;
  state.scene = new THREE.Scene();
  state.scene.fog = new THREE.Fog('#e6c99b', 22, 120);
  state.cam = new THREE.PerspectiveCamera(70, 1, 0.04, 260);
  state.cam.rotation.order = 'YXZ';
  state.scene.add(new THREE.HemisphereLight('#ffe9c9', '#5b5a35', 1.15));
  const sun = new THREE.DirectionalLight('#ffd08a', 3.1);
  sun.position.set(-13, 15, 10);
  sun.castShadow = true;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -14;
  sc.right = sc.top = 14;
  sc.far = 50;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  state.scene.add(sun);
  sunL = sun;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 24, 16),
    new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      fog: false,
      toneMapped: false,
      map: tex(512, 256, (g) => {
        const q = g.createLinearGradient(0, 0, 0, 135);
        q.addColorStop(0, '#5d93b8');
        q.addColorStop(0.6, '#b9cbbf');
        q.addColorStop(1, '#f3d5a0');
        g.fillStyle = q;
        g.fillRect(0, 0, 512, 256);
        for (let i = 0; i < 46; i++) {
          g.fillStyle = `rgba(255,244,222,${0.06 + fxRnd() * 0.12})`;
          const x = fxRnd() * 512,
            y = 50 + fxRnd() * 60;
          for (let j = 0; j < 6; j++) {
            g.beginPath();
            g.ellipse(x + j * 9 - 25, y + fxRnd() * 5, 16, 3 + fxRnd() * 4, 0, 0, 7);
            g.fill();
          }
        }
      }),
    }),
  );
  state.scene.add(sky);
  const gt = tex(1024, 1024, (g) => {
    g.fillStyle = '#75803f';
    g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = ['#69753a', '#828a48', '#5f6b34', '#8f9350'][(fxRnd() * 4) | 0];
      g.fillRect(fxRnd() * 1024, fxRnd() * 1024, 2, 5);
    }
    for (let i = 0; i < 2600; i++) {
      const a = fxRnd() * 7,
        r = sqrt(fxRnd()) * 165;
      g.fillStyle = `rgba(${
        [
          [141, 108, 66],
          [122, 90, 54],
          [158, 126, 80],
        ][(fxRnd() * 3) | 0]
      },.32)`;
      g.beginPath();
      g.ellipse(512 + cos(a) * r, 512 + sin(a) * r, 4 + fxRnd() * 15, 3 + fxRnd() * 9, fxRnd() * 3, 0, 7);
      g.fill();
    }
  });
  gt.anisotropy = 8;
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(40, 48),
    mat('#fff', {
      map: gt,
      roughness: 1,
    }),
  );
  ground.rotation.x = -PI / 2;
  ground.receiveShadow = true;
  state.scene.add(ground);
  groundM = ground;
  const far = new THREE.Mesh(
    new THREE.CircleGeometry(200, 32),
    mat('#75803f', {
      roughness: 1,
    }),
  );
  far.rotation.x = -PI / 2;
  far.position.y = -0.05;
  state.scene.add(far);
  /* sparks and blood */
  const g = new THREE.TetrahedronGeometry(0.028);
  for (let i = 0; i < 110; i++) {
    const o = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        toneMapped: false,
      }),
    );
    o.visible = false;
    o.v = V();
    o.life = 0;
    state.scene.add(o);
    state.sparks.push(o);
  }
}
/* fence, crowd, tents and castle, sized to the arena */
export function yard() {
  if (yardG) {
    state.scene.remove(yardG);
    yardG.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
  }
  yardG = new THREE.Group();
  state.scene.add(yardG);
  const Z = state.ARENA,
    N = Math.round(Z * 4.15);
  groundM.scale.setScalar(Z / 10.6);
  const c = sunL.shadow.camera;
  c.left = c.bottom = -Z - 3;
  c.right = c.top = Z + 3;
  c.updateProjectionMatrix();
  const M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    inst = (geo, m, n, fn, sh) => {
      const I = new THREE.InstancedMesh(geo, m, n);
      for (let i = 0; i < n; i++) fn(i, I);
      I.castShadow = !!sh;
      I.receiveShadow = true;
      I.frustumCulled = false;
      yardG.add(I);
      return I;
    };
  const put = (I, i, x, y, z, ry = 0, s = [1, 1, 1], rx = 0, rz = 0) =>
    I.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), V(...s)));
  const wood = mat('#7b5532');
  inst(
    new THREE.CylinderGeometry(0.07, 0.09, 1.25, 6),
    wood,
    N,
    (i, I) => {
      const a = (i / N) * PI * 2;
      put(I, i, cos(a) * (Z + 0.8), 0.62, sin(a) * (Z + 0.8), a);
    },
    1,
  );
  for (const h of [0.55, 1.05])
    inst(
      new THREE.BoxGeometry(1.7, 0.11, 0.07),
      wood,
      N,
      (i, I) => {
        const a = ((i + 0.5) / N) * PI * 2;
        put(I, i, cos(a) * (Z + 0.77), h, sin(a) * (Z + 0.77), PI / 2 - a);
      },
      1,
    );
  /* crowd */
  const cs = [];
  for (let i = 0; i < 150; i++) {
    const a = fxRnd() * PI * 2,
      r = Z + 1.6 + (i % 3) * 0.85 + fxRnd() * 0.3;
    cs.push([cos(a) * r, sin(a) * r, -a - PI / 2, 0.9 + fxRnd() * 0.2, fxRnd() * 7]);
  }
  const cc = ['#a3182a', '#2b6cb0', '#d9a521', '#4b6b3a', '#7a5a3a', '#e6dcc3', '#6b3a5b'];
  state.crowd = inst(new THREE.CylinderGeometry(0.16, 0.27, 1.35, 7), mat('#fff'), 150, (i, I) => {
    put(I, i, cs[i][0], 0.68, cs[i][1]);
    I.setColorAt(i, new THREE.Color(cc[(fxRnd() * 7) | 0]));
  });
  crowdH = inst(new THREE.IcosahedronGeometry(0.16, 1), mat('#fff'), 150, (i, I) => {
    put(I, i, cs[i][0], 1.5, cs[i][1]);
    I.setColorAt(i, new THREE.Color(['#c98e68', '#e0ad86', '#8a5a3c', '#5d3b28'][(fxRnd() * 4) | 0]));
  });
  state.crowd.tick = (t) => {
    state.cheer = max(0, state.cheer - 0.006);
    for (let i = 0; i < 150; i++) {
      const c = cs[i],
        b = abs(sin(t * (2 + state.cheer * 7) + c[4])) * (0.02 + state.cheer * 0.22);
      put(state.crowd, i, c[0], 0.68 * c[3] + b, c[1], 0, [1, c[3], 1]);
      put(crowdH, i, c[0], 1.5 * c[3] + b, c[1]);
    }
    state.crowd.instanceMatrix.needsUpdate = crowdH.instanceMatrix.needsUpdate = true;
  };
  /* pavilions, banners, castle, trees */
  const stripe = (a, b) => {
    const t = tex(256, 8, (g) => {
      for (let i = 0; i < 16; i++) {
        g.fillStyle = i % 2 ? a : b;
        g.fillRect(i * 16, 0, 16, 8);
      }
    });
    return mat('#fff', {
      map: t,
      side: THREE.DoubleSide,
    });
  };
  const add = (g, m, x, y, z, ry = 0, sh) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.rotation.y = ry;
    o.castShadow = !!sh;
    yardG.add(o);
    return o;
  };
  [
    ['#a3182a', '#f2ead6', -0.4],
    ['#2b6cb0', '#f2ead6', 0.55],
    ['#d9a521', '#7c0f1f', 1.5],
    ['#4b6b3a', '#f2ead6', 2.6],
    ['#a3182a', '#d9a521', 3.7],
    ['#2b6cb0', '#d9a521', 4.8],
  ].forEach(([a, b, g]) => {
    const x = sin(g) * (Z + 10.4),
      z = -cos(g) * (Z + 10.4),
      m = stripe(a, b);
    add(new THREE.CylinderGeometry(2.7, 3, 2.6, 16, 1, true), m, x, 1.3, z);
    add(new THREE.ConeGeometry(3.4, 2.9, 16, 1, true), m, x, 4.0, z);
    add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5), wood, x, 6, z);
    add(new THREE.BoxGeometry(0.9, 0.45, 0.03), mat(a), x + 0.45, 6.5, z);
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2 + 0.2,
      x = cos(a) * (Z + 1),
      z = sin(a) * (Z + 1);
    add(new THREE.CylinderGeometry(0.05, 0.07, 5, 6), wood, x, 2.5, z, 0, 1);
    add(new THREE.BoxGeometry(0.85, 2, 0.04), mat(cc[i % 3]), x * 0.995, 3.7, z * 0.995, PI / 2 - a, 1);
    add(new THREE.BoxGeometry(0.28, 1.2, 0.06), mat('#f2ead6'), x * 0.993, 3.8, z * 0.993, PI / 2 - a);
  }
  const stone = mat('#a59a86'),
    roof = mat('#6f4a44');
  [
    [-30, -70, 5, 17],
    [-18, -74, 4, 12],
    [-6, -70, 5, 15],
    [-22, -64, 3.4, 10],
    [-40, -66, 3.4, 11],
  ].forEach(([x, z, r, h]) => {
    add(new THREE.CylinderGeometry(r, r * 1.1, h, 10), stone, x, h / 2, z);
    add(new THREE.CylinderGeometry(r * 1.16, r * 1.16, 1.2, 10), stone, x, h, z);
    add(new THREE.ConeGeometry(r * 1.2, r * 1.7, 10), roof, x, h + 1 + r * 0.8, z);
  });
  add(new THREE.BoxGeometry(34, 8, 3), stone, -22, 4, -70);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2 + 0.3;
    const o = add(new THREE.IcosahedronGeometry(28, 1), mat('#7f8a55'), cos(a) * 125, -11, sin(a) * 125);
    o.scale.y = 0.7;
  }
  inst(new THREE.ConeGeometry(1.7, 6, 7), mat('#4f6136'), 70, (i, I) => {
    const a = fxRnd() * PI * 2,
      r = Z + 21 + fxRnd() * 38,
      s = 0.7 + fxRnd() * 0.8;
    put(I, i, cos(a) * r, 3 * s, sin(a) * r, a, [s, s, s]);
  });
}
let si = 0;
export function burst(p, n, col, sp, size = 1, dir) {
  for (let i = 0; i < n; i++) {
    const o = state.sparks[si++ % state.sparks.length];
    o.visible = true;
    o.position.set(...p);
    o.material.color.set(col);
    o.v.set((fxRnd() - 0.5) * sp, fxRnd() * sp * 0.6, (fxRnd() - 0.5) * sp);
    if (dir) {
      o.v.x += dir[0] * 2.4 * fxRnd();
      o.v.z += dir[1] * 2.4 * fxRnd();
    }
    o.life = 0.35 + fxRnd() * 0.35;
    o.scale.setScalar(size * (0.6 + fxRnd()));
  }
}
