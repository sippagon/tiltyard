import { prng } from '../core/util.js';
import { tex } from './scene.js';

/* Painted textures for the world: sky, ground, pavilion cloth and castle stone, made from brush
   strokes on a canvas when the game starts. Each painting uses its own seeded random numbers, so
   the world looks the same on every visit and painting never touches the game's random numbers. */

const pickOf = (r, list) => list[(r() * list.length) | 0];
const range = (r, [a, b]) => a + r() * (b - a);

/* one curved stroke of a round brush from (x, y), heading a, length L, width W */
function stroke(g, r, x, y, a, L, W) {
  const bend = (r() - 0.5) * L * 0.45,
    c = Math.cos(a),
    s = Math.sin(a);
  g.lineWidth = W;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + (c * L) / 2 - s * bend, y + (s * L) / 2 + c * bend, x + c * L, y + s * L);
  g.stroke();
}

/* n strokes; where(r) gives [x, y, heading] for each */
function strokes(g, r, n, colors, where, len, wid, alpha) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const [x, y, a] = where(r);
    g.strokeStyle = pickOf(r, colors);
    g.globalAlpha = range(r, alpha);
    stroke(g, r, x, y, a, range(r, len), range(r, wid));
  }
  g.globalAlpha = 1;
}

/* sky: a warm late-afternoon gradient with soft brushed clouds. The canvas wraps once around the
   sky dome; its middle row is the horizon */
export const paintSky = () =>
  tex(1024, 512, (g) => {
    const r = prng(11),
      q = g.createLinearGradient(0, 0, 0, 270);
    q.addColorStop(0, '#3f72ad');
    q.addColorStop(0.45, '#6f9cc6');
    q.addColorStop(0.8, '#b7cbc8');
    q.addColorStop(1, '#f2d7a6');
    g.fillStyle = q;
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#f2d7a6';
    g.fillRect(0, 270, 1024, 242);
    /* broad brush texture over the whole sky so the gradient is not machine-smooth */
    strokes(
      g,
      r,
      900,
      ['#5f8cbf', '#82a8cc', '#a7c0cc', '#e6d6b0'],
      (r) => {
        const y = r() * 270;
        return [r() * 1024, y, (r() - 0.5) * 0.2];
      },
      [30, 90],
      [6, 14],
      [0.06, 0.14],
    );
    for (let i = 0; i < 24; i++) {
      const cx = r() * 1024,
        cy = 70 + r() * 150,
        w = 50 + r() * 130,
        h = 10 + r() * 18;
      for (const dx of [-1024, 0, 1024]) {
        const at = (dy) => (r) => [cx + dx + (r() - 0.5) * w, cy + dy + (r() - 0.5) * h, (r() - 0.5) * 0.25];
        strokes(g, r, 26, ['#b9a9c2', '#c8b9c6', '#a99fbf'], at(h * 0.5), [18, 46], [5, 11], [0.2, 0.35]);
        strokes(g, r, 40, ['#fff5df', '#fbe9cc', '#ffffff'], at(0), [18, 52], [6, 13], [0.3, 0.6]);
      }
    }
  });

/* ground: meadow grass, with the packed dirt of the lists in the middle (the canvas spans the
   whole ground disc; the dirt fills the arena) */
export const paintGround = () => {
  const t = tex(1024, 1024, (g) => {
    const r = prng(23),
      C = 512;
    g.fillStyle = '#76813f';
    g.fillRect(0, 0, 1024, 1024);
    strokes(
      g,
      r,
      7000,
      ['#6a7639', '#818b46', '#5d6933', '#949a52', '#a5a35c'],
      (r) => [r() * 1024, r() * 1024, -Math.PI / 2 + (r() - 0.5) * 0.9],
      [5, 14],
      [2, 4],
      [0.35, 0.8],
    );
    /* the dirt: a soft-edged disc, then strokes raked around the centre */
    const q = g.createRadialGradient(C, C, 40, C, C, 172);
    q.addColorStop(0, '#b78b56');
    q.addColorStop(0.85, '#ab8150');
    q.addColorStop(1, 'rgba(171,129,80,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 1024, 1024);
    const ring = (rmax) => (r) => {
      const a = r() * Math.PI * 2,
        d = Math.sqrt(r()) * rmax;
      return [C + Math.cos(a) * d, C + Math.sin(a) * d, a + Math.PI / 2 + (r() - 0.5) * 0.5];
    };
    strokes(
      g,
      r,
      3200,
      ['#c09460', '#a77c4a', '#cfa56d', '#94703f', '#b5895a'],
      ring(165),
      [8, 26],
      [3, 7],
      [0.25, 0.55],
    );
    /* worn track where fighters circle, and scattered pebbles */
    strokes(
      g,
      r,
      700,
      ['#8c6a40', '#9b774a'],
      (r) => {
        const a = r() * Math.PI * 2,
          d = 95 + (r() - 0.5) * 30;
        return [C + Math.cos(a) * d, C + Math.sin(a) * d, a + Math.PI / 2];
      },
      [10, 24],
      [3, 6],
      [0.15, 0.3],
    );
    strokes(g, r, 500, ['#d9c3a0', '#7a5b38'], ring(160), [1, 2], [2, 3], [0.4, 0.8]);
    /* grass tufts creeping over the dirt's edge */
    strokes(
      g,
      r,
      900,
      ['#6f7b3c', '#86904a', '#5f6b34'],
      (r) => {
        const a = r() * Math.PI * 2,
          d = 150 + r() * 40;
        return [C + Math.cos(a) * d, C + Math.sin(a) * d, -Math.PI / 2 + (r() - 0.5) * 1.2];
      },
      [5, 12],
      [2, 4],
      [0.4, 0.8],
    );
  });
  t.anisotropy = 8;
  return t;
};

/* pavilion cloth: two-colour stripes with hand-painted edges and soft fold shadows */
export const paintStripes = (a, b, seed) =>
  tex(512, 64, (g) => {
    const r = prng(seed);
    g.fillStyle = a;
    g.fillRect(0, 0, 512, 64);
    g.fillStyle = b;
    for (let i = 1; i < 16; i += 2) {
      const x0 = i * 32,
        x1 = x0 + 32;
      g.beginPath();
      g.moveTo(x0 + (r() - 0.5) * 3, 0);
      for (let y = 8; y <= 64; y += 8) g.lineTo(x0 + (r() - 0.5) * 3, y);
      for (let y = 64; y >= 0; y -= 8) g.lineTo(x1 + (r() - 0.5) * 3, y);
      g.fill();
    }
    strokes(
      g,
      r,
      60,
      ['#000', '#3a2418'],
      (r) => [r() * 512, 0, Math.PI / 2 + (r() - 0.5) * 0.1],
      [40, 64],
      [3, 9],
      [0.04, 0.09],
    );
    strokes(
      g,
      r,
      40,
      ['#fff'],
      (r) => [r() * 512, 0, Math.PI / 2 + (r() - 0.5) * 0.1],
      [40, 64],
      [2, 5],
      [0.04, 0.08],
    );
  });

/* castle stone: courses of blocks, each a few strokes of a slightly different tone */
export const paintStone = () =>
  tex(256, 256, (g) => {
    const r = prng(5);
    g.fillStyle = '#a59a86';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      let x = (y / 16) % 2 ? -16 : 0;
      while (x < 256) {
        const w = 26 + r() * 16;
        strokes(
          g,
          r,
          5,
          ['#b3a893', '#9b907c', '#aa9f8b', '#bdb29c'],
          (r) => [x + 3 + r() * 4, y + 3 + r() * 10, (r() - 0.5) * 0.2],
          [w - 10, w - 4],
          [4, 7],
          [0.5, 0.8],
        );
        g.globalAlpha = 0.35;
        g.fillStyle = '#6f6555';
        g.fillRect(x, y, 2, 16);
        g.globalAlpha = 1;
        x += w;
      }
      g.globalAlpha = 0.3;
      g.fillStyle = '#6f6555';
      g.fillRect(0, y, 256, 2);
      g.globalAlpha = 1;
    }
  });

/* the siege's ground, 44 by 120 metres: grass, a rutted road down the middle, the camp's trodden earth,
   the courtyard's cobbles and the hall's flagstones with a carpet up to the throne. x and z are the
   map's (game/maps/castle.js); the middle of the painting is z = 0.5 */
export const paintLane = () => {
  const W = 704,
    H = 1920,
    U = 16,
    X = (x) => (x + 22) * U,
    Y = (z) => (z + 59.5) * U;
  const t = tex(W, H, (g) => {
    const r = prng(31),
      zone = (x0, x1, z0, z1, a, da) => (r) => [
        X(x0 + r() * (x1 - x0)),
        Y(z0 + r() * (z1 - z0)),
        a + (r() - 0.5) * da,
      ];
    g.fillStyle = '#76813f';
    g.fillRect(0, 0, W, H);
    strokes(
      g,
      r,
      6500,
      ['#6a7639', '#818b46', '#5d6933', '#949a52', '#a5a35c'],
      zone(-22, 22, -8, 60.5, -Math.PI / 2, 0.9),
      [5, 14],
      [2, 4],
      [0.35, 0.8],
    );
    /* road and camp: the edge wanders */
    const dirt = ['#c09460', '#a77c4a', '#cfa56d', '#94703f', '#b5895a'];
    strokes(
      g,
      r,
      5200,
      dirt,
      (r) => {
        const z = -7 + r() * 66,
          w = 5.2 + 1.2 * Math.sin(z * 0.23) + (z > 40 ? 4.5 : z < 0 ? 6 : 0);
        return [X((r() + r() - 1) * w * 1.15), Y(z), Math.PI / 2 + (r() - 0.5) * 0.5];
      },
      [14, 40],
      [5, 11],
      [0.35, 0.7],
    );
    /* wheel ruts */
    for (const x of [-1, 1])
      strokes(
        g,
        r,
        420,
        ['#7d5d36', '#8c6a40'],
        zone(x - 0.18, x + 0.18, -5, 58, Math.PI / 2, 0.12),
        [16, 40],
        [2, 5],
        [0.2, 0.45],
      );
    /* courtyard cobbles */
    g.fillStyle = '#9c8c70';
    g.fillRect(0, Y(-36), W, Y(-6.5) - Y(-36));
    strokes(
      g,
      r,
      5200,
      ['#a99a7d', '#8f8066', '#b7a98b', '#9d8f74', '#857658'],
      zone(-16, 16, -36, -7, 0, 0.5),
      [3, 8],
      [6, 9],
      [0.5, 0.85],
    );
    /* hall flagstones */
    g.fillStyle = '#6f6558';
    g.fillRect(0, 0, W, Y(-36));
    for (let z = -57; z < -36; z += 1.5)
      for (let x = -16; x < 16; x += 1.5) {
        g.fillStyle = pickOf(r, ['#a49a89', '#978c7a', '#aea493', '#8d8372']);
        g.fillRect(X(x) + 1, Y(z) + 1, 1.5 * U - 2, 1.5 * U - 2);
      }
    g.fillStyle = '#7c0f1f';
    g.fillRect(X(-1.4), Y(-53), 2.8 * U, 17 * U);
    g.fillStyle = '#c79a3b';
    for (const x of [-1.3, 1.15]) g.fillRect(X(x), Y(-53), 0.15 * U, 17 * U);
    strokes(
      g,
      r,
      260,
      ['#5e0a17', '#96202f'],
      zone(-1, 0.9, -53, -37, Math.PI / 2, 0.3),
      [10, 24],
      [3, 6],
      [0.15, 0.35],
    );
  });
  t.anisotropy = 8;
  return t;
};
/* the village's ground, the same size and scale as the castle's: fields either side of a rutted road,
   the river's bed and banks, planks on the bridge, the trodden green and the churchyard's grass */
export const paintVillage = () => {
  const W = 704,
    H = 1920,
    U = 16,
    X = (x) => (x + 22) * U,
    Y = (z) => (z + 59.5) * U;
  const t = tex(W, H, (g) => {
    const r = prng(47),
      zone = (x0, x1, z0, z1, a, da) => (r) => [
        X(x0 + r() * (x1 - x0)),
        Y(z0 + r() * (z1 - z0)),
        a + (r() - 0.5) * da,
      ];
    g.fillStyle = '#7d8841';
    g.fillRect(0, 0, W, H);
    strokes(
      g,
      r,
      8000,
      ['#70803a', '#88924a', '#647235', '#9ba251', '#aaa75c'],
      zone(-22, 22, -59.5, 60.5, -Math.PI / 2, 0.9),
      [5, 14],
      [2, 4],
      [0.35, 0.8],
    );
    /* road, wider at the camp and on the green, with a way to each barn */
    const dirt = ['#c09460', '#a77c4a', '#cfa56d', '#94703f', '#b5895a'];
    strokes(
      g,
      r,
      6500,
      dirt,
      (r) => {
        const z = -52 + r() * 111,
          w = 3.6 + 0.9 * Math.sin(z * 0.27) + (z > 43 ? 5 : z < -15 && z > -48 ? 4.5 : 0);
        return [X((r() + r() - 1) * w * 1.15), Y(z), Math.PI / 2 + (r() - 0.5) * 0.5];
      },
      [14, 40],
      [5, 11],
      [0.35, 0.7],
    );
    for (const [s, z] of [
      [-1, 31],
      [1, 20.5],
      [-1, 9.5],
    ])
      strokes(
        g,
        r,
        420,
        dirt,
        (r) => [X(s * (1 + r() * 7.5)), Y(z + (r() + r() - 1) * 3), (r() - 0.5) * 0.6],
        [14, 34],
        [5, 10],
        [0.3, 0.6],
      );
    for (const x of [-1, 1])
      strokes(
        g,
        r,
        760,
        ['#7d5d36', '#8c6a40'],
        zone(x - 0.18, x + 0.18, -44, 58, Math.PI / 2, 0.12),
        [16, 40],
        [2, 5],
        [0.2, 0.45],
      );
    /* the river: mud at the banks, then the bed */
    g.fillStyle = '#6d5a3c';
    g.fillRect(0, Y(-13.5), W, 8 * U);
    for (const z of [-13.4, -5.6])
      strokes(
        g,
        r,
        260,
        ['#6d5a3c', '#7d6a45', '#5f6a38'],
        zone(-22, 22, z - 0.3, z + 0.3, 0, 0.8),
        [6, 18],
        [4, 8],
        [0.5, 0.9],
      );
  });
  t.anisotropy = 8;
  return t;
};
/* running water, repeating both ways */
export const paintWater = () =>
  tex(256, 256, (g) => {
    const r = prng(53);
    g.fillStyle = '#4f7f95';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const x = r() * 256,
        y = r() * 256,
        l = 14 + r() * 40;
      g.strokeStyle = pickOf(r, ['#5f93a8', '#447187', '#7fb0bd', '#3d687d', '#a9cdd0']);
      g.globalAlpha = 0.25 + r() * 0.4;
      g.lineWidth = 2 + r() * 4;
      /* what runs off one edge comes in at the other */
      for (const a of [-256, 0, 256])
        for (const b of [-256, 0, 256]) {
          g.beginPath();
          g.moveTo(x + a, y + b);
          g.quadraticCurveTo(x + a + l / 2, y + b + 4, x + a + l, y + b);
          g.stroke();
        }
    }
    g.globalAlpha = 1;
  });
