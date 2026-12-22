import * as THREE from 'three';
import { state } from '../core/state.js';
import { T } from '../core/settings.js';
import { PI, cos, fxRnd, hypot, max, min, sin } from '../core/util.js';
import { mat } from './scene.js';

/* Blood and severed parts. All of it is drawing: the fight never reads any of this, and it draws its
   random numbers from fxRnd, so fights play out the same with it on or off (T.gore: 'full', 'blood'
   or 'off'). Drops and stains are two instanced meshes, one draw call each however much is spilt. */

const DROPS = 260,
  STAINS = 220,
  G = 11;
const drops = [],
  stains = [],
  spouts = [],
  pieces = [];
let dropM, stainM, nextStain;
const Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  M = new THREE.Matrix4(),
  P = new THREE.Vector3(),
  S = new THREE.Vector3(),
  D = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0);

/* one splash with a ragged edge and a few flecks, cut out hard to suit the flat shading */
function stainTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * PI * 2,
      r = 38 + 7 * sin(a * 3 + 1) + 6 * sin(a * 5) + 4 * sin(a * 11);
    g.lineTo(64 + cos(a) * r, 64 + sin(a) * r);
  }
  g.fill();
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      r = 50 + (i % 3) * 4;
    g.beginPath();
    g.arc(64 + cos(a) * r, 64 + sin(a) * r, 2 + (i % 4) * 1.3, 0, PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}
function setup() {
  dropM = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.02, 0),
    new THREE.MeshBasicMaterial({ color: '#8e0e18', toneMapped: false }),
    DROPS,
  );
  stainM = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2),
    mat('#7c0d16', {
      map: stainTex(),
      alphaTest: 0.5,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    STAINS,
  );
  stainM.receiveShadow = true;
  stainM.renderOrder = 1;
  for (const m of [dropM, stainM]) {
    m.frustumCulled = false;
    m.count = 0;
    state.scene.add(m);
  }
}
/* a mark on the ground; the oldest makes way when there are too many. `to` is a size to grow to */
function stain(x, z, size, to = size) {
  if (hypot(x, z) > state.ARENA + 0.6) return;
  const s = { x, z, size, to, a: fxRnd() * PI * 2, k: 0.7 + fxRnd() * 0.5 };
  if (stains.length < STAINS) stains.push(s);
  else {
    stains[nextStain % STAINS] = s;
    nextStain++;
  }
  dirty = true;
}
let dirty = false;
export function bleed(p, n, speed = 3, dir, lift = 0.6) {
  if (T.gore === 'off') return;
  for (let i = 0; i < n; i++) {
    if (drops.length >= DROPS) drops.shift();
    const k = fxRnd();
    drops.push({
      x: p[0],
      y: p[1],
      z: p[2],
      vx: (fxRnd() - 0.5) * speed + (dir ? dir[0] * speed * k : 0),
      vy: fxRnd() * speed * lift,
      vz: (fxRnd() - 0.5) * speed + (dir ? dir[1] * speed * k : 0),
      s: 0.5 + fxRnd() * 1.1,
    });
  }
}
/* blood pumping from a wound for a while; at(v) puts the wound's place in v */
export function spout(at, time = 2.2, power = 1) {
  if (T.gore !== 'off') spouts.push({ at, t: 0, time, power, n: 0 });
}
/* a pool that spreads under a body once it has fallen */
export function pool(f) {
  if (T.gore !== 'off') spouts.push({ f, t: 0, time: 1 });
}
/* a severed part: a group that flies off, bounces once or twice and lies still. `r` is how thick it
   is lying down; long parts end up lying along the ground */
export function throwPiece(g, v, r, long) {
  state.scene.add(g);
  pieces.push({
    g,
    r,
    long,
    v,
    w: new THREE.Vector3(fxRnd() - 0.5, (fxRnd() - 0.5) * 0.4, fxRnd() - 0.5).normalize(),
    spin: 6 + fxRnd() * 7,
    still: false,
    drip: 0,
    t: 0,
  });
  /* a long battle leaves only the latest */
  if (pieces.length > 14) state.scene.remove(pieces.shift().g);
}
export function clearGore() {
  for (const p of pieces) state.scene.remove(p.g);
  drops.length = stains.length = spouts.length = pieces.length = 0;
  nextStain = 0;
  dirty = true;
}
export function drawGore(dt) {
  if (!dropM) setup();
  for (let i = spouts.length - 1; i >= 0; i--) {
    const s = spouts[i];
    s.t += dt;
    if (s.f) {
      if (!s.f.dead) spouts.splice(i, 1);
      else if (s.t > s.time) {
        const [x, z] = s.f.fallDir;
        stain(s.f.x + x * 0.75, s.f.z + z * 0.75, 0.25, 1.5 + fxRnd() * 0.5);
        spouts.splice(i, 1);
      }
      continue;
    }
    /* in beats, each weaker than the last */
    s.n += dt * 95 * s.power * (1 - s.t / s.time) * max(0, sin(s.t * 13) + 0.25);
    if (s.n >= 1) {
      if (s.at(P) !== false) bleed([P.x, P.y, P.z], s.n | 0, 1.5 * s.power, null, 1.6);
      s.n %= 1;
    }
    if (s.t > s.time) spouts.splice(i, 1);
  }
  for (const p of pieces) {
    if (p.still || !dt) continue;
    const o = p.g.position;
    p.t += dt;
    p.v.y -= G * dt;
    o.addScaledVector(p.v, dt);
    p.g.quaternion.premultiply(Q.setFromAxisAngle(p.w, p.spin * dt));
    p.drip += dt;
    if (p.drip > 0.035 && p.t < 1.2) {
      p.drip = 0;
      bleed([o.x, o.y, o.z], 1, 0.8);
    }
    /* the fence keeps them in */
    const l = hypot(o.x, o.z);
    if (l > state.ARENA + 0.4) {
      o.x *= (state.ARENA + 0.4) / l;
      o.z *= (state.ARENA + 0.4) / l;
      p.v.x *= -0.3;
      p.v.z *= -0.3;
    }
    if (o.y < p.r) {
      o.y = p.r;
      if (p.v.y < -1) stain(o.x, o.z, 0.22 + fxRnd() * 0.2);
      p.v.y = p.v.y < -1.2 ? p.v.y * -0.3 : 0;
      p.v.x *= 0.6;
      p.v.z *= 0.6;
      p.spin *= 0.55;
    }
    if (o.y < p.r + 0.02 && p.long) {
      /* tip over onto its side */
      D.copy(UP).applyQuaternion(p.g.quaternion);
      S.set(D.x, 0, D.z);
      if (S.lengthSq() < 0.01) S.set(1, 0, 0);
      Q.setFromUnitVectors(D, S.normalize());
      p.g.quaternion.premultiply(new THREE.Quaternion().slerp(Q, 1 - Math.exp(-14 * dt)));
    }
    if (o.y < p.r + 0.02 && hypot(p.v.x, p.v.y, p.v.z) < 0.15 && p.t > 1.2) {
      p.still = true;
      stain(o.x, o.z, 0.2, 0.55);
    }
  }
  if (dt)
    for (let i = drops.length - 1; i >= 0; i--) {
      const o = drops[i];
      o.vy -= G * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      if (o.y < 0.02) {
        if (fxRnd() < 0.4) stain(o.x, o.z, 0.05 + 0.1 * o.s * fxRnd());
        drops.splice(i, 1);
      }
    }
  dropM.count = drops.length;
  drops.forEach((o, i) => {
    /* stretched along the way it flies */
    const v = hypot(o.vx, o.vy, o.vz);
    D.set(o.vx, o.vy, o.vz).divideScalar(v || 1);
    M.compose(
      P.set(o.x, o.y, o.z),
      Q.setFromUnitVectors(UP, D),
      S.set(o.s, o.s * (1 + min(3, v * 0.45)), o.s),
    );
    dropM.setMatrixAt(i, M);
  });
  if (drops.length) dropM.instanceMatrix.needsUpdate = true;
  for (const s of stains)
    if (s.size < s.to && dt) {
      s.size += (s.to - s.size) * (1 - Math.exp(-0.9 * dt)) + 0.0004;
      dirty = true;
    }
  if (dirty) {
    stainM.count = stains.length;
    stains.forEach((s, i) => {
      M.compose(P.set(s.x, 0.012, s.z), Q.setFromEuler(E.set(0, s.a, 0)), S.set(s.size, 1, s.size * s.k));
      stainM.setMatrixAt(i, M);
    });
    stainM.instanceMatrix.needsUpdate = true;
    dirty = false;
  }
}
