import * as THREE from 'three';
import { state } from '../core/state.js';
import { PI, clamp, lerp, sin } from '../core/util.js';
import { WEAPONS } from '../combat/weapons.js';
import { buildArms } from './arms.js';
import { mergeRigid } from './model.js';
import { mat } from './scene.js';

/* Weapons knocked from someone's hands: they spin through the air, then lie flat on the ground until
   their owner picks them up. The fight decides where they land; this only draws them. */

const FLIGHT = 0.5;
const shown = new Map();
let M, marker;

function build(d) {
  M ??= {
    steel: mat('#95a0ad'),
    dark: mat('#3a3230'),
    gold: mat('#c79a3b'),
    edge: mat('#dfe5ea', { emissive: '#4a5258' }),
    wood: mat('#7b5532'),
    hs: mat('#6d7277'),
    lth: mat('#4a2f22'),
  };
  const g = new THREE.Group(),
    arm = new THREE.Group(),
    w = WEAPONS[d.w];
  buildArms(
    w,
    arm,
    (geo, m, p) => {
      const o = new THREE.Mesh(geo, m);
      o.castShadow = o.receiveShadow = true;
      p.add(o);
      return o;
    },
    M,
  );
  mergeRigid(arm);
  /* turn it about its middle, not its grip */
  arm.position.y = -w.len / 2;
  g.add(arm);
  g.rotation.order = 'YXZ';
  if (w.shield) {
    const s = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.27, 0.035, 14),
      d.f.team ? (M.blue ??= mat('#2b6cb0')) : (M.red ??= mat('#a3182a')),
    );
    s.castShadow = s.receiveShadow = true;
    s.rotation.x = PI / 2;
    s.position.set(0.36, 0, 0);
    g.add(s);
  }
  if (d.f === state.me) {
    /* a gold marker over your own */
    marker ??= new THREE.MeshBasicMaterial({ color: '#ffcb45', toneMapped: false });
    g.userData.mk = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.15, 4), marker);
    g.userData.mk.rotation.x = PI;
    state.scene.add(g.userData.mk);
  }
  state.scene.add(g);
  return g;
}
function remove(g) {
  for (const o of [g, g.userData.mk]) {
    if (!o) continue;
    state.scene.remove(o);
    o.traverse((x) => x.geometry?.dispose());
  }
}
export function drawDrops() {
  for (const [d, g] of shown)
    if (!state.drops.includes(d)) {
      remove(g);
      shown.delete(d);
    }
  for (const d of state.drops) {
    let g = shown.get(d);
    if (!g) shown.set(d, (g = build(d)));
    const t = state.now - d.at,
      u = clamp(t / FLIGHT, 0, 1);
    g.position.set(lerp(d.x0, d.x, u), lerp(1.25, 0.04, u * u) + 0.9 * sin(u * PI), lerp(d.z0, d.z, u));
    g.rotation.set(-PI / 2 - (1 - u) * PI * 3, d.yaw, 0);
    const k = g.userData.mk;
    if (k) {
      k.visible = u === 1;
      k.position.set(d.x, 0.75 + 0.06 * sin(state.now * 4), d.z);
    }
  }
}
