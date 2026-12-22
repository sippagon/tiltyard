import * as THREE from 'three';
import { FOES } from '../combat/foes.js';
import { PI, cos, sin } from '../core/util.js';
import { mat } from './scene.js';

/* The bodies the fighters are drawn with: one set of parts per class. A Knight wears a great helm
   and plate; a Footman a kettle hat, mail and a padded coat; a Vanguard a nasal helm, a jerkin and a
   fur mantle; an Archer a hood and leathers.

   Colours are baked into the vertices, so a whole head or a whole limb is one mesh with one shared
   material however many pieces it is made of: more detail, fewer draw calls. Only the surcoat has a
   texture. Nothing here moves a hitbox. */

const STEEL = '#9ba6b2',
  STEEL2 = '#78838f',
  MAIL = '#666e77',
  LEATHER = '#6a452d',
  LEATHER2 = '#3b2b22',
  GOLD = '#d9b44a',
  PAD = '#c4b08a',
  HOOD = '#6e5637',
  INK = '#201a1a',
  FLESH = '#8e1520',
  BONE = '#eadfc8',
  SKIN = ['#e0ad86', '#c98e68', '#a56d49', '#7a4d35'],
  HAIR = ['#3a261b', '#6b4326', '#a87436', '#1f1a1a'];

/* bake one colour into a geometry */
export function tint(g, c) {
  const k = new THREE.Color(c),
    n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export const paintMat = () => mat('#fff', { vertexColors: true, side: THREE.DoubleSide });

/* a tube through oval rings [y, half width, front depth, back depth, folds]. It starts and ends at
   the back; v0..v1 is the strip of the texture it uses */
function loft(rings, v0 = 0, v1 = 1, n = 24) {
  const pos = [],
    uv = [],
    ix = [],
    y0 = rings[0][0],
    y1 = rings.at(-1)[0];
  for (const [y, w, f, b, wave = 0] of rings)
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * PI * 2,
        k = 1 + wave * cos(a * 8);
      pos.push(sin(a) * w * k, y, cos(a) * (cos(a) > 0 ? b : f) * k);
      uv.push(i / n, v0 + ((v1 - v0) * (y - y0)) / (y1 - y0));
    }
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < n; i++) {
      const a = r * (n + 1) + i,
        c = a + n + 1;
      ix.push(a, a + 1, c, a + 1, c + 1, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  /* close the shading over the seam */
  const N = g.attributes.normal;
  for (let r = 0; r < rings.length; r++) {
    const a = r * (n + 1),
      b = a + n,
      x = N.getX(a) + N.getX(b),
      y = N.getY(a) + N.getY(b),
      z = N.getZ(a) + N.getZ(b),
      l = Math.hypot(x, y, z) || 1;
    N.setXYZ(a, x / l, y / l, z / l);
    N.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}
const lathe = (pts, n = 14) =>
  new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    n,
  );
const ball = (r, x = 1, y = 1, z = 1, w = 12, h = 8) => new THREE.SphereGeometry(r, w, h).scale(x, y, z);
/* a hood or coif: a ball open at the front by `gap` radians each way */
const shell = (r, gap, x, y, z) =>
  new THREE.SphereGeometry(r, 16, 10, (PI * 3) / 2 + gap, PI * 2 - 2 * gap).scale(x, y, z);

/* the wound where a part came off: a red disc with the bone showing. Lies across the y axis */
export function wound(r) {
  const g = new THREE.Group(),
    m = paintMat();
  g.add(new THREE.Mesh(tint(new THREE.CylinderGeometry(r, r * 1.04, 0.03, 12), FLESH), m));
  g.add(new THREE.Mesh(tint(new THREE.CylinderGeometry(r * 0.36, r * 0.36, 0.05, 8), BONE), m));
  return g;
}

/* ---------- the surcoat's cloth ---------- */
export const CLOTH = { w: 256, h: 256, waist: 141 };
export function paintCoat(g, cls, c1, c2) {
  const { w, h, waist } = CLOTH;
  g.globalAlpha = 1;
  g.fillStyle = c1;
  g.fillRect(0, 0, w, h);
  g.fillStyle = c2;
  /* u .5 is the chest, u 0 and 1 the back */
  if (cls === 'footman') g.fillRect(w / 2, 0, w / 2, h);
  for (const x of [0, w / 2, w]) {
    if (cls === 'knight') {
      g.fillRect(x - 9, 0, 18, h);
      g.fillRect(x - 36, 46, 72, 18);
    } else if (cls === 'vanguard') {
      for (const y of [40, 74]) {
        g.beginPath();
        g.moveTo(x - 50, y + 34);
        g.lineTo(x, y);
        g.lineTo(x + 50, y + 34);
        g.lineTo(x + 50, y + 50);
        g.lineTo(x, y + 16);
        g.lineTo(x - 50, y + 50);
        g.fill();
      }
    } else if (cls === 'archer') g.fillRect(x - 4, 0, 8, h);
  }
  if (cls === 'footman') {
    /* quartered: the skirt takes the other half's colour */
    g.fillRect(0, waist, w / 2, h - waist);
    g.fillStyle = c1;
    g.fillRect(w / 2, waist, w / 2, h - waist);
  }
  /* folds hanging from the belt, a hem, and shade under the arms */
  g.fillStyle = '#000';
  for (let i = 0; i < 16; i++) {
    g.globalAlpha = i % 2 ? 0.2 : 0.1;
    g.beginPath();
    g.moveTo(i * 16 + 8, waist);
    g.lineTo(i * 16 + 13, h);
    g.lineTo(i * 16 + 3, h);
    g.fill();
  }
  g.globalAlpha = 0.16;
  for (const x of [w / 4, (w * 3) / 4]) g.fillRect(x - 9, 30, 18, waist - 30);
  g.globalAlpha = 1;
  g.fillStyle = cls === 'archer' || cls === 'vanguard' ? LEATHER2 : GOLD;
  g.fillRect(0, h - 9, w, 9);
}

/* ---------- parts ---------- */
const TORSO = [
    [0, 0.148, 0.1, 0.102],
    [0.1, 0.14, 0.102, 0.094],
    [0.22, 0.158, 0.12, 0.108],
    [0.34, 0.18, 0.136, 0.124],
    [0.44, 0.184, 0.126, 0.124],
    [0.52, 0.16, 0.098, 0.106],
    [0.58, 0.104, 0.074, 0.082],
    [0.63, 0.068, 0.062, 0.066],
  ],
  HEM = { knight: 0.44, footman: 0.36, vanguard: 0.27, archer: 0.31 };

export function buildTorso(cls, add, torso, m, coat, colour) {
  const put = (g, c) => add(tint(g, c), m, torso);
  add(loft(TORSO, 1 - CLOTH.waist / CLOTH.h, 1), coat, torso);
  put(
    loft([
      [-0.01, 0.156, 0.108, 0.11],
      [0.05, 0.154, 0.112, 0.108],
    ]),
    LEATHER2,
  );
  put(new THREE.BoxGeometry(0.052, 0.05, 0.02).translate(0, 0.02, -0.113), GOLD);
  put(ball(0.045, 0.7, 1.1, 1).translate(0.14, -0.05, -0.05), LEATHER);
  put(lathe([[0.084, 0.56], [0.074, 0.62], [0.07, 0.72]]), cls === 'knight' ? STEEL2 : cls === 'archer' ? LEATHER2 : MAIL); // prettier-ignore
  for (const s of [-1, 1]) {
    if (cls === 'knight') {
      /* a pauldron of two plates with a gilt rim, and a round besagew before the armpit */
      put(ball(0.09, 1.05, 0.78, 1.02).translate(0.198 * s, 0.52, 0), STEEL);
      put(ball(0.082, 1, 0.75, 1).translate(0.226 * s, 0.476, 0), STEEL2);
      put(new THREE.TorusGeometry(0.083, 0.008, 6, 16).rotateX(PI / 2).translate(0.206 * s, 0.497, 0), GOLD);
      put(
        new THREE.CylinderGeometry(0.036, 0.036, 0.014, 12)
          .rotateX(PI / 2)
          .translate(0.142 * s, 0.44, -0.116),
        STEEL,
      );
    } else if (cls === 'footman') {
      put(ball(0.086, 1, 0.86, 1).translate(0.196 * s, 0.505, 0), MAIL);
      put(ball(0.076, 0.9, 0.5, 0.95).translate(0.206 * s, 0.548, 0), STEEL);
    } else if (cls === 'archer') put(ball(0.074, 1, 0.8, 1).translate(0.19 * s, 0.505, 0), colour);
    else put(ball(0.082, 1, 0.8, 1).translate(0.192 * s, 0.51, 0), LEATHER);
  }
  if (cls === 'knight') {
    put(lathe([[0.135, 0.545], [0.108, 0.575], [0.09, 0.625]], 18), STEEL); // prettier-ignore
  } else if (cls === 'footman') {
    /* a mail collar */
    put(loft([[0.47, 0.2, 0.135, 0.14, 0.02], [0.55, 0.15, 0.108, 0.115], [0.62, 0.086, 0.078, 0.084]]), MAIL); // prettier-ignore
  } else if (cls === 'vanguard') {
    /* a brigandine's straps and rivets, and a fur mantle in tufts */
    for (const s of [-1, 1])
      put(new THREE.BoxGeometry(0.034, 0.3, 0.014).rotateX(0.05).translate(0.075 * s, 0.3, -0.13), LEATHER2);
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * PI * 2;
      put(
        new THREE.ConeGeometry(0.058, 0.17, 5)
          .rotateX(PI)
          .rotateZ(-sin(a) * 0.55)
          .rotateX(cos(a) * -0.45)
          .translate(sin(a) * 0.168, 0.515 + 0.012 * (i % 2), cos(a) * 0.108),
        i % 2 ? '#7a5b41' : '#5d4431',
      );
    }
  } else {
    /* the hood's cowl, and a strap across the chest */
    put(loft([[0.45, 0.222, 0.146, 0.15, 0.03], [0.54, 0.17, 0.116, 0.124, 0.02], [0.64, 0.088, 0.082, 0.09]]), HOOD); // prettier-ignore
    put(new THREE.BoxGeometry(0.036, 0.42, 0.016).rotateZ(0.62).translate(0, 0.24, -0.13), LEATHER);
  }
}
/* the skirt hangs from the belt on its own, so it can sway */
export function buildSkirt(cls, add, group, m, coat) {
  const h = HEM[cls];
  add(
    loft(
      [
        [-h, 0.214, 0.182, 0.178, 0.05],
        [-h * 0.66, 0.198, 0.158, 0.154, 0.035],
        [-h * 0.3, 0.176, 0.13, 0.13, 0.015],
        [0.02, 0.152, 0.106, 0.108],
      ],
      0,
      1 - CLOTH.waist / CLOTH.h,
    ),
    coat,
    group,
  );
  /* what shows under it: a mail hem for a footman */
  if (cls === 'footman')
    add(tint(loft([[-0.46, 0.198, 0.164, 0.16, 0.03], [-0.3, 0.182, 0.144, 0.14]]), MAIL), m, group); // prettier-ignore
}

export function buildHead(f, add, head, m, colour) {
  const cls = f.cls,
    put = (g, c) => add(tint(g, c), m, head),
    seed = Math.floor(f.seed * 97),
    skin = SKIN[seed % 4],
    hair = HAIR[(seed >> 2) % 4],
    neck = (c) => put(lathe([[0.15, -0.23], [0.118, -0.16], [0.108, -0.08]]), c); // prettier-ignore
  const face = (beard) => {
    put(ball(0.1, 0.9, 1.18, 0.98, 14, 10).translate(0, -0.01, -0.012), skin);
    put(new THREE.ConeGeometry(0.016, 0.05, 4).rotateX(-0.25).translate(0, 0.0, -0.112), skin);
    for (const s of [-1, 1]) {
      put(ball(0.013, 1, 0.8, 0.6, 6, 4).translate(0.034 * s, 0.022, -0.099), INK);
      put(
        new THREE.BoxGeometry(0.036, 0.009, 0.014).rotateZ(-0.14 * s).translate(0.035 * s, 0.044, -0.1),
        hair,
      );
    }
    if (beard) {
      put(ball(0.078, 0.95, 0.92, 0.8).translate(0, -0.082, -0.036), hair);
      put(new THREE.BoxGeometry(0.056, 0.014, 0.02).translate(0, -0.036, -0.105), hair);
    } else put(new THREE.BoxGeometry(0.036, 0.007, 0.01).translate(0, -0.056, -0.098), '#7d4437');
  };
  if (cls === 'knight') {
    /* great helm: a flat front coming to a ridge, a slit for the eyes, gilt cross, breathing holes */
    put(
      loft([
        [-0.15, 0.112, 0.142, 0.116],
        [-0.05, 0.12, 0.146, 0.124],
        [0.05, 0.121, 0.138, 0.126],
        [0.12, 0.112, 0.12, 0.116],
        [0.175, 0.086, 0.088, 0.088],
        [0.205, 0.044, 0.045, 0.045],
        [0.212, 0.001, 0.001, 0.001],
      ]),
      STEEL,
    );
    put(loft([[0.052, 0.1235, 0.1405, 0.128], [0.072, 0.1225, 0.138, 0.127]]), STEEL2); // prettier-ignore
    for (const s of [-1, 1]) {
      put(
        new THREE.BoxGeometry(0.092, 0.017, 0.03).rotateY(-0.42 * s).translate(0.054 * s, 0.03, -0.122),
        INK,
      );
      for (let i = 0; i < 6; i++)
        put(
          new THREE.BoxGeometry(0.01, 0.01, 0.012).translate(
            (0.034 + 0.022 * (i % 3)) * s,
            -0.055 - 0.028 * ((i / 3) | 0),
            -0.137 + 0.008 * (i % 3),
          ),
          INK,
        );
    }
    put(new THREE.BoxGeometry(0.022, 0.23, 0.02).translate(0, -0.03, -0.142), GOLD);
    put(new THREE.BoxGeometry(0.1, 0.016, 0.02).translate(0, 0.006, -0.136), GOLD);
    neck(MAIL);
  } else if (cls === 'footman') {
    face(seed % 3 === 0);
    put(shell(0.122, 0.72, 0.98, 1.16, 1.04).translate(0, -0.008, 0.004), MAIL);
    neck(MAIL);
    put(lathe([[0.206, 0.03], [0.2, 0.046], [0.128, 0.074], [0.122, 0.12], [0.092, 0.17], [0.045, 0.198], [0.001, 0.206]], 20), STEEL); // prettier-ignore
    put(new THREE.BoxGeometry(0.016, 0.02, 0.25).translate(0, 0.172, 0), STEEL2);
  } else if (cls === 'vanguard') {
    face(true);
    put(shell(0.114, 1.05, 1, 1.12, 1.04).translate(0, -0.012, 0.006), hair);
    put(lathe([[0.126, 0.05], [0.124, 0.1], [0.098, 0.17], [0.05, 0.226], [0.001, 0.25]], 16), STEEL); // prettier-ignore
    put(lathe([[0.129, 0.046], [0.131, 0.076]], 16), GOLD); // prettier-ignore
    put(new THREE.BoxGeometry(0.024, 0.1, 0.016).rotateX(0.08).translate(0, 0.016, -0.126), STEEL2);
    put(new THREE.BoxGeometry(0.014, 0.15, 0.02).rotateX(-0.62).translate(0, 0.155, -0.082), STEEL2);
  } else {
    face(seed % 2 === 0);
    put(shell(0.126, 0.78, 1, 1.16, 1.12).translate(0, 0.01, 0.012), HOOD);
    put(new THREE.ConeGeometry(0.075, 0.16, 8).rotateX(2.1).translate(0, 0.055, 0.15), HOOD);
    put(lathe([[0.15, -0.2], [0.112, -0.1]]), HOOD); // prettier-ignore
  }
  /* the better duellists wear a crest */
  if (f.L && (f.L === FOES.champion || f.L === FOES.knight))
    put(
      new THREE.TorusGeometry(0.15, 0.034, 6, 12, PI * 0.86).rotateY(PI / 2).scale(0.62, 1, 1).rotateX(0.3).translate(0, 0.1, 0.03),
      colour,
    ); // prettier-ignore
}

/* Limbs are turned about y, one unit long, and stretched between two joints every frame. Up is
   toward the body: the shoulder, elbow, hip or knee. */
const flat = (g, l) => g.scale(1, 1 / l, 1);
export function buildLimbs(cls, group, colour) {
  const own = (...parts) => {
      const g = group();
      for (const [geo, c] of parts) g.part(tint(geo, c));
      return g.done();
    },
    plate = cls === 'knight',
    sleeve = { knight: MAIL, footman: MAIL, vanguard: colour, archer: colour }[cls],
    hose = { knight: MAIL, footman: PAD, vanguard: LEATHER2, archer: '#5d5a3c' }[cls],
    greave = { knight: STEEL, footman: STEEL2, vanguard: LEATHER, archer: LEATHER }[cls],
    brace = { knight: STEEL, footman: STEEL2, vanguard: LEATHER, archer: LEATHER }[cls],
    glove = { knight: STEEL, footman: LEATHER2, vanguard: LEATHER2, archer: LEATHER }[cls];
  const upper = own(
      [lathe([[0.001, -0.5], [0.042, -0.5], [0.05, -0.2], [0.056, 0.15], [0.056, 0.4], [0.001, 0.52]]), sleeve], // prettier-ignore
      ...(plate ? [[lathe([[0.05, -0.34], [0.058, -0.1], [0.06, 0.25], [0.056, 0.3]]), STEEL]] : []), // prettier-ignore
    ),
    fore = own(
      [lathe([[0.001, -0.5], [0.034, -0.5], [0.04, -0.2], [0.045, 0.2], [0.043, 0.5], [0.001, 0.5]]), sleeve], // prettier-ignore
      [lathe([[0.052, -0.44], [0.04, -0.26], [0.047, 0.05], [0.049, 0.24], [0.045, 0.27]]), brace], // prettier-ignore
      ...(plate || cls === 'footman'
        ? [[flat(ball(0.05), 0.3).translate(0, 0.47, 0), STEEL]]
        : [
            [
              flat(new THREE.TorusGeometry(0.046, 0.006, 5, 12).rotateX(PI / 2), 0.3).translate(0, -0.1, 0),
              LEATHER2,
            ],
            [
              flat(new THREE.TorusGeometry(0.049, 0.006, 5, 12).rotateX(PI / 2), 0.3).translate(0, 0.12, 0),
              LEATHER2,
            ],
          ]),
    ),
    thigh = own(
      [lathe([[0.001, -0.5], [0.05, -0.5], [0.06, -0.25], [0.075, 0.12], [0.084, 0.42], [0.001, 0.5]]), hose], // prettier-ignore
      ...(plate ? [[lathe([[0.058, -0.42], [0.067, -0.2], [0.08, 0.1], [0.078, 0.14]]), STEEL]] : []), // prettier-ignore
    ),
    shin = own(
      [lathe([[0.001, -0.5], [0.04, -0.5], [0.046, -0.25], [0.056, 0.15], [0.052, 0.5], [0.001, 0.5]]), hose], // prettier-ignore
      [lathe([[0.049, -0.47], [0.049, -0.28], [0.062, 0.08], [0.063, 0.22], [0.055, 0.3]]), greave], // prettier-ignore
      ...(plate || cls === 'footman'
        ? [[flat(ball(0.063), 0.45).translate(0, 0.46, 0), STEEL]]
        : [
            [
              flat(new THREE.TorusGeometry(0.06, 0.009, 5, 12).rotateX(PI / 2), 0.45).translate(0, 0.27, 0),
              LEATHER2,
            ],
          ]),
    ),
    /* a closed hand round a grip that runs along y, knuckles forward */
    fist = own(
      [ball(0.045, 0.95, 1.08, 1), glove],
      ...[0, 1, 2, 3].map((i) => [
        new THREE.BoxGeometry(0.062, 0.019, 0.05).translate(0, 0.034 - i * 0.023, -0.03),
        plate ? STEEL2 : glove,
      ]),
    ),
    /* toe toward -z, sole at y -.045 */
    boot = own(
      [ball(0.05, 0.92, 0.86, 2.1).translate(0, -0.004, -0.045), plate ? STEEL : LEATHER2],
      [new THREE.CylinderGeometry(0.05, 0.047, 0.1, 10).translate(0, 0.012, 0.03), plate ? STEEL2 : LEATHER2],
      [new THREE.BoxGeometry(0.082, 0.014, 0.2).translate(0, -0.039, -0.03), INK],
    );
  return { upper, fore, thigh, shin, fist, boot };
}
