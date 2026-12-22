import * as THREE from 'three';
import { state } from '../core/state.js';
import { PI, clamp, fxRnd, lerp, max, sin } from '../core/util.js';
import { RIVER } from '../game/maps/village.js';
import {
  block,
  box,
  circle,
  country,
  fence,
  ground,
  leaves,
  onlookers,
  piece,
  prop,
  swing,
} from './build.js';
import { mergeRigid } from './model.js';
import { paintStone, paintVillage, paintWater } from './paint.js';
import { mat } from './scene.js';

/* Draws the village raid (game/maps/village.js) into the group G: fields and barns, the river and its
   bridge, the green and the church. What stands still is merged by material. Returns what moves:
   tick(t) places the wagon and the gate, and burns the barns. */

export function buildVillage(G, inst, put) {
  const map = state.map,
    st = paintStone();
  st.wrapS = st.wrapT = THREE.RepeatWrapping;
  const stone = mat('#fff', { map: st }),
    lime = mat('#e6d9bd'),
    wood = mat('#7b5532'),
    dark = mat('#4f3622'),
    iron = mat('#4b4f55'),
    straw = mat('#d3ab52'),
    thatch = mat('#a98d4c', { side: THREE.DoubleSide }),
    roof = mat('#6f4a44', { side: THREE.DoubleSide }),
    red = mat('#a3182a'),
    cream = mat('#f2ead6'),
    gold = mat('#e2b13c', { emissive: '#5a3c06' }),
    glass = mat('#3d5a78'),
    kit = { stone, wood, dark, straw, roof, red, cream },
    village = mat(map.attack ? '#a3182a' : '#2b6cb0'),
    still = new THREE.Group(),
    add = (...a) => piece(still, ...a);
  G.add(still);
  ground(G, paintVillage());
  /* the river, a little brighter than its painted bed, drifting */
  const wet = paintWater(),
    water = new THREE.Mesh(new THREE.PlaneGeometry(44, RIVER.z1 - RIVER.z0 - 0.5), mat('#fff', { map: wet }));
  wet.wrapS = wet.wrapT = THREE.RepeatWrapping;
  wet.repeat.set(5, 1);
  water.rotation.x = -PI / 2;
  water.position.set(0, 0.012, (RIVER.z0 + RIVER.z1) / 2);
  water.receiveShadow = true;
  G.add(water);

  /* a pitched roof over a box, its ridge along x (or along z), and the walls' gable ends */
  const pitched = (x, z, W, D, h, rise, m, wall, along, to = still) => {
    const [L, S] = along ? [D, W] : [W, D],
      half = S / 2 + 0.45,
      len = Math.hypot(half, rise) + 0.1,
      tilt = Math.atan2(rise, half);
    for (const s of [-1, 1]) {
      const g = box(L + 0.7, 0.22, len);
      g.rotateX(s * tilt);
      g.translate(0, h + rise / 2, (s * half) / 2);
      piece(to, g, m, x, 0, z, along ? PI / 2 : 0);
    }
    /* the gables, filled up to the slopes */
    const eave = h + (rise * 0.45) / half - 0.1,
      end = new THREE.Shape([
        new THREE.Vector2(-S / 2, h - 0.05),
        new THREE.Vector2(S / 2, h - 0.05),
        new THREE.Vector2(S / 2, eave),
        new THREE.Vector2(0, h + rise - 0.12),
        new THREE.Vector2(-S / 2, eave),
      ]),
      fill = new THREE.ExtrudeGeometry(end, { depth: L, bevelEnabled: false });
    fill.translate(0, 0, -L / 2);
    fill.rotateY(PI / 2);
    piece(to, fill, wall, x, 0, z, along ? PI / 2 : 0);
  };
  const barns = [];
  for (const w of map.walls) {
    const x = (w.x0 + w.x1) / 2,
      z = (w.z0 + w.z1) / 2,
      W = w.x1 - w.x0,
      D = w.z1 - w.z0,
      /* the side toward the road */
      s = x < 0 ? 1 : -1,
      face = x + s * (W / 2);
    if (w.kind === 'barn') {
      /* its own materials, to be charred */
      const g = new THREE.Group(),
        planks = mat('#8a5b38'),
        top = mat('#b8984f', { side: THREE.DoubleSide }),
        beam = mat('#4f3622');
      piece(g, box(W, 2.8, D), planks, x, 1.4, z);
      pitched(x, z, W, D, 2.8, 2.3, top, planks, false, g);
      for (const e of [-1, 1]) {
        piece(g, box(0.24, 2.8, 0.24), beam, face, 1.4, z + e * (D / 2 - 0.1));
        /* the doors stand open against the wall, hay behind them */
        piece(g, box(0.12, 2.3, 1.2), beam, face + s * 0.08, 1.15, z + e * 1.8);
      }
      piece(g, box(0.26, 0.26, D), beam, face, 2.75, z);
      piece(g, box(0.1, 2.3, 2.3), mat('#2a1c12'), face + s * 0.01, 1.15, z);
      piece(g, box(1, 0.7, 1.5), top, face + s * 0.45, 0.35, z, 0.2);
      mergeRigid(g);
      G.add(g);
      barns.push({ mats: [planks, top, beam].map((m) => [m, m.color.clone()]), x, z, W, D, face, s });
    } else if (w.kind === 'house') {
      add(box(W, w.h - 0.4, D), lime, x, (w.h - 0.4) / 2, z);
      pitched(x, z, W, D, w.h - 0.4, 2.1, thatch, lime, true);
      for (const e of [-1, 0, 1])
        add(box(0.16, w.h - 0.4, 0.16), dark, face, (w.h - 0.4) / 2, z + e * (D / 2 - 0.05));
      add(box(0.14, 0.16, D), dark, face + s * 0.02, 1.5, z);
      add(box(0.1, 1.9, 0.9), wood, face + s * 0.04, 0.95, z - D / 4);
      add(box(0.1, 0.6, 0.7), dark, face + s * 0.03, 1.95, z + D / 4);
      for (const e of [-1, 1])
        for (const q of [-1, 1])
          add(box(0.16, w.h - 0.4, 0.16), dark, x + q * (W / 2 - 0.1), (w.h - 0.4) / 2, z + (e * D) / 2);
      add(block(0.7, 5.4, 0.7), stone, x - s * 1.2, 2.7, z - D / 4);
    } else if (w.kind === 'rail') {
      add(block(W, w.h, D + 1.2), stone, x, w.h / 2, z);
      for (const e of [-1, 1]) add(block(0.8, 1.25, 0.8), stone, x, 0.62, z + e * (D / 2 + 0.5));
    } else if (w.kind === 'grave') {
      add(box(0.7, 0.9, 0.16), stone, x, 0.45, z);
      add(new THREE.CylinderGeometry(0.35, 0.35, 0.16, 12), stone, x, 0.9, z, 0, PI / 2);
    } else if (w.kind === 'church') {
      const f = w.z1;
      add(block(W, 6, 1.6), stone, x, 3, z);
      pitched(x, f - 7.8, W, 14, 6, 4.4, roof, stone, true);
      add(block(W, 6, 12), stone, x, 3, f - 7.5);
      /* the door, the round window and the tower */
      add(box(2.4, 3, 0.2), dark, x, 1.5, f + 0.02);
      add(new THREE.CylinderGeometry(1.2, 1.2, 0.2, 16), dark, x, 3, f + 0.02, 0, PI / 2);
      add(new THREE.CylinderGeometry(1.15, 1.15, 0.16, 16), stone, x, 6.4, f - 0.02, 0, PI / 2);
      add(new THREE.CylinderGeometry(0.95, 0.95, 0.2, 16), glass, x, 6.4, f, 0, PI / 2);
      for (const e of [-1, 1]) {
        add(block(0.9, 5, 0.9), stone, x + e * (W / 2 - 0.2), 2.5, f - 0.1);
        add(box(0.9, 2.2, 0.12), glass, x + e * 4.6, 3.2, f + 0.02);
      }
      add(block(5, 15, 5), stone, x - 11, 7.5, f - 5);
      add(new THREE.ConeGeometry(4.1, 7, 4), roof, x - 11, 18.5, f - 5, PI / 4);
      for (const y of [11.6, 5]) add(box(1.1, 2, 0.12), dark, x - 11, y, f - 2.48);
    } else prop(w, add, kit);
  }
  /* houses beyond the fence, so that the village goes on */
  for (const [x, z, W, D] of [
    [-20, 40, 6, 5],
    [20, 13, 5, 7],
    [-20.5, 0, 5, 6],
    [20.5, -18, 6, 5],
    [-20, -31, 5, 7],
    [20, -36, 5, 6],
    [21, -48, 6, 5],
  ]) {
    add(box(W, 2.6, D), lime, x, 1.3, z);
    pitched(x, z, W, D, 2.6, 2.2, thatch, lime, D > W);
  }
  /* gateposts at the bridge, in the village's colours */
  for (const s of [-1, 1]) {
    add(block(0.8, 3.6, 0.8), stone, s * (RIVER.w + 0.35), 1.8, RIVER.z1 - 0.1);
    add(box(0.6, 1.6, 0.06), village, s * (RIVER.w + 0.35), 2.5, RIVER.z1 + 0.33);
  }
  mergeRigid(still);
  const gate = leaves(G, RIVER.z1 - 0.1, RIVER.w, 3, wood, iron);

  const posts = [];
  for (let z = -54; z < 56.6; z += 0.62)
    if (z < RIVER.z0 - 0.3 || z > RIVER.z1 + 0.3) posts.push([-14.7, z], [14.7, z]);
  for (let x = -14.4; x < 14.6; x += 0.62) {
    posts.push([x, 56.7]);
    if (Math.abs(x) > 8.4) posts.push([x, -55.4]);
  }
  fence(inst, put, wood, posts);
  country(G, inst, put);
  /* villagers look on over the fence */
  const men = Array.from({ length: 36 }, (_, i) => [
      (i % 2 ? 1 : -1) * (15.6 + fxRnd() * 1.2),
      0,
      lerp(-52, 44, fxRnd()),
      fxRnd() * 7,
    ]).filter((m) => Math.abs(m[2] - (RIVER.z0 + RIVER.z1) / 2) > 4.5),
    bob = onlookers(inst, put, men, ['#8a5a3c', '#4b6b3a', '#f2ead6', map.attack ? '#a3182a' : '#2b6cb0']);

  /* the wagon: chests and a heap of gold */
  const wagon = new THREE.Group(),
    bed = new THREE.Group(),
    wheels = [];
  piece(bed, box(1.7, 0.18, 3.9), wood, 0, 0.85, 0);
  for (const s of [-1, 1]) {
    piece(bed, box(0.1, 0.55, 3.9), dark, s * 0.85, 1.15, 0);
    piece(bed, box(1.7, 0.55, 0.1), dark, 0, 1.15, s * 1.92);
    piece(bed, box(0.1, 0.1, 1.5), wood, s * 0.45, 0.8, 2.6);
    for (const z of [-1.25, 1.25]) {
      const w = new THREE.Group();
      piece(w, new THREE.CylinderGeometry(0.58, 0.58, 0.12, 14), dark, 0, 0, 0, 0, 0, PI / 2);
      piece(w, box(0.14, 1, 0.12), wood, 0, 0, 0);
      piece(w, box(0.14, 0.12, 1), wood, 0, 0, 0);
      w.position.set(s * 1.02, 0.58, z);
      wagon.add(w);
      wheels.push(w);
    }
  }
  for (const [x, z, r] of [
    [-0.35, -1.2, 0.1],
    [0.4, 1.1, -0.2],
  ]) {
    piece(bed, box(0.8, 0.5, 1.1), wood, x, 1.2, z, r);
    piece(bed, box(0.84, 0.1, 1.14), iron, x, 1.46, z, r);
    piece(bed, box(0.7, 0.14, 1), gold, x, 1.52, z, r);
  }
  const heap = new THREE.IcosahedronGeometry(0.75, 1);
  heap.scale(1, 0.7, 1);
  piece(bed, heap, gold, 0, 1.12, 0);
  mergeRigid(bed);
  wagon.add(bed);
  G.add(wagon);

  /* fire: tongues that lick up and shrink, and smoke above them. All drawn from the first frame on, at
     no size, so that the first fire starts without a hitch */
  const TONGUES = 26,
    PUFFS = 14,
    B = barns.length,
    flames = inst(
      new THREE.ConeGeometry(0.42, 1.5, 5),
      new THREE.MeshBasicMaterial({ color: '#fff', toneMapped: false }),
      B * TONGUES,
      (i, I) => {
        put(I, i, 0, -9, 0, 0, [0, 0, 0]);
        I.setColorAt(i, new THREE.Color(['#ff8a1e', '#ffc637', '#f2571a'][i % 3]));
      },
    ),
    smoke = inst(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: '#6e655c', transparent: true, opacity: 0.3, depthWrite: false }),
      B * PUFFS,
      (i, I) => put(I, i, 0, -9, 0, 0, [0, 0, 0]),
    ),
    spots = Array.from({ length: B * TONGUES }, () => [fxRnd(), fxRnd(), fxRnd() * 7, 0.7 + fxRnd() * 0.7]),
    char = new THREE.Color('#2b211b'),
    rings = map.fires.map((q) => circle(G, q)),
    bridge = circle(G, map.ring),
    M = new THREE.Color();
  flames.receiveShadow = smoke.receiveShadow = false;
  let burning = true;
  return {
    tick(t) {
      const m = state.map;
      if (!m?.fires) return;
      const R = m.walls.find((w) => w.ram),
        g = m.walls.find((w) => w.kind === 'gate'),
        z = (R.z0 + R.z1) / 2;
      wagon.position.z = z;
      for (const w of wheels) w.rotation.x = (z - m.cart.from) / 0.58;
      swing(gate, g.open ? clamp((state.now - g.open) / 0.7, 0, 1) : 0);
      wet.offset.x = (t * 0.035) % 1;
      bridge.opacity = m.stage === 1 ? 1 : 0;
      bridge.color.copy(M.set(m.tint || '#f2ead6'));
      const any = m.fires.some((q) => q.f > 0);
      m.fires.forEach((q, b) => {
        const o = barns[b],
          /* kindling at the door first; the whole barn when it is lost, down to embers after a while */
          lost = q.f >= 1,
          grow = lost ? clamp((state.now - q.lit) / 4, 0, 1) : 0,
          fade = lost ? lerp(1, 0.45, clamp((state.now - q.lit - 45) / 40, 0, 1)) : 1;
        rings[b].opacity = m.stage === 0 && !lost ? 1 : 0;
        rings[b].color.copy(
          M.set(
            q.on > 0
              ? m.attack
                ? '#5fa8ff'
                : '#ff6a5a'
              : q.on < 0
                ? m.attack
                  ? '#ff6a5a'
                  : '#5fa8ff'
                : '#f2ead6',
          ),
        );
        if (!any && !burning) return;
        for (const [mt, c] of o.mats) mt.color.copy(c).lerp(char, max(q.f * 0.25, grow * 0.85));
        for (let i = 0; i < TONGUES; i++) {
          const [u, v, p, s] = spots[b * TONGUES + i],
            door = i < 8,
            k = (door ? clamp(q.f * 10 - i, 0, 1) * (0.5 + q.f * 0.5) : grow) * fade * s,
            lick = 0.75 + 0.35 * sin(t * (7 + p) + p * 9);
          /* on the hay at the door, or along the roof */
          const x = door ? o.face + o.s * (0.1 + u * 0.8) : o.x + (u - 0.5) * o.W * 0.95,
            c = door ? o.z + (v - 0.5) * 2 : o.z + (v - 0.5) * o.D,
            y = door ? 0.5 : 2.9 + 2.2 * (1 - Math.abs(v - 0.5) * 2);
          put(flames, b * TONGUES + i, x, y + 0.6 * k * lick, c, p, [
            k * 1.25,
            k * lick * (door ? 0.9 : 1.6),
            k * 1.25,
          ]);
        }
        for (let i = 0; i < PUFFS; i++) {
          const a = (t * 0.16 + i / PUFFS + b * 0.31) % 1,
            k = lost ? grow * fade : q.f * 0.45,
            r = k * (0.7 + a * 2.6) * (1 - a * a);
          put(
            smoke,
            b * PUFFS + i,
            lost ? o.x + sin(i * 2.4) * 1.6 + a * 2 : o.face + o.s * 0.4,
            (lost ? 5 : 1.8) + a * 9,
            o.z + sin(i * 4.1) * 1.4,
            i,
            [r, r, r],
          );
        }
      });
      if (any || burning) flames.instanceMatrix.needsUpdate = smoke.instanceMatrix.needsUpdate = true;
      burning = any;
      state.cheer = max(0, state.cheer - 0.006);
      bob(t, state.cheer);
    },
  };
}
