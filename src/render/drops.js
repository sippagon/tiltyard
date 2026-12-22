import * as THREE from 'three';
import { state } from '../core/state.js';
import { PI, clamp, lerp, sin } from '../core/util.js';
import { flies } from '../combat/throw.js';
import { WEAPONS } from '../combat/weapons.js';
import { STEP } from './interp.js';
import { buildArms } from './arms.js';
import { mergeRigid } from './model.js';
import { mat } from './scene.js';

/* Weapons out of someone's hands. Thrown ones fly where the fight says; ones knocked away spin to the
   ground. They then lie there, or stand stuck in it, until their owner picks them up. */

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
const up = new THREE.Vector3(0, 1, 0),
  dir = new THREE.Vector3(),
  tumble = new THREE.Quaternion(),
  side = new THREE.Vector3(1, 0, 0);
function mark(g, d, on) {
  const k = g.userData.mk;
  if (!k) return;
  k.visible = on;
  k.position.set(d.x, (d.stick ? 0.5 + WEAPONS[d.w].len : 0.75) + 0.06 * sin(state.now * 4), d.z);
}
/* in the air: spears point the way they fly, everything else turns end over end */
function drawThrown() {
  const a = state.mode === 'play' ? clamp(state.acc / STEP, 0, 1) : 1;
  for (const d of state.thrown) {
    let g = shown.get(d);
    if (!g) shown.set(d, (g = build(d)));
    g.position.set(lerp(d.px, d.x, a), lerp(d.py, d.y, a), lerp(d.pz, d.z, a));
    dir.set(d.vx, d.vy, d.vz).normalize();
    if (flies(d.w)) {
      g.quaternion.setFromUnitVectors(up, dir);
      /* the tip is what hits */
      g.position.addScaledVector(dir, -WEAPONS[d.w].len / 2);
    } else
      g.quaternion
        .setFromAxisAngle(up, Math.atan2(-d.vx, -d.vz))
        .multiply(tumble.setFromAxisAngle(side, -(d.t + a * STEP) * (WEAPONS[d.w].one ? 15 : 10)));
    mark(g, d, false);
  }
}
export function drawDrops() {
  drawThrown();
  for (const [d, g] of shown)
    if (!state.drops.includes(d) && !state.thrown.includes(d)) {
      remove(g);
      shown.delete(d);
    }
  for (const d of state.drops) {
    let g = shown.get(d);
    if (!g) shown.set(d, (g = build(d)));
    if (d.stick) {
      /* standing in the ground, leaning the way it came in. Steeper than it flew, or the thrower would
         look straight along the shaft and hardly see it */
      dir.set(d.stick[0], 0, d.stick[2]).normalize().multiplyScalar(0.5).setY(-0.87);
      const l = WEAPONS[d.w].len;
      g.quaternion.setFromUnitVectors(up, dir);
      g.position.set(d.x, -0.12, d.z).addScaledVector(dir, -l / 2);
      mark(g, d, true);
      continue;
    }
    const t = state.now - d.at,
      u = clamp(t / FLIGHT, 0, 1);
    g.position.set(
      lerp(d.x0, d.x, u),
      lerp(d.y0 ?? 1.25, 0.04, u * u) + (d.y0 === undefined ? 0.9 : 0.25) * sin(u * PI),
      lerp(d.z0, d.z, u),
    );
    g.rotation.set(-PI / 2 - (1 - u) * PI * 3, d.yaw, 0);
    mark(g, d, u === 1);
  }
}
