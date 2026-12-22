import * as THREE from 'three';
import { state } from '../core/state.js';
import { Fighter } from '../combat/fighter.js';
import { FOES } from '../combat/foes.js';
import { T } from '../core/settings.js';
import { $, PI, abs, calm, clamp, cos, ease, hypot, lerp, max, min, fxRnd, sin } from '../core/util.js';
import { Model } from './model.js';
import { mat } from './scene.js';
import { drawDrops } from './drops.js';
import { present, renderScale } from './post.js';

/* Match the canvas to the window, the screen's scaling and Auto's resolution, checked every frame:
   scaling changes when the window moves to another screen or the user zooms. The canvas is drawn
   at up to 1.5 pixels per CSS pixel (sharper adds cost the painted look does not need) and
   stretched to fill the window. */
function fit() {
  const R = state.R,
    w = innerWidth,
    h = innerHeight,
    pr = min(devicePixelRatio || 1, 1.5) * renderScale();
  if (R.w === w && R.h === h && R.pr === pr) return;
  R.setPixelRatio(pr);
  R.setSize(w, h, false);
  R.w = w;
  R.h = h;
  R.pr = pr;
  state.cam.aspect = w / h;
  state.cam.updateProjectionMatrix();
}

/* loadout preview: our knight, with the chosen weapon, alone on a stage, trying a swing now and then */
let pv = null;
const PX = 1000;
/* far from the arena, so its practice swings never touch a real fighter */
function preview(dt, t) {
  if (!pv) {
    const sc = new THREE.Scene();
    sc.background = new THREE.Color('#3a1016');
    sc.fog = new THREE.Fog('#3a1016', 6, 16);
    sc.add(new THREE.HemisphereLight('#f1ece6', '#5b3a35', 1.3));
    const l = new THREE.DirectionalLight('#fff1e0', 2.8);
    l.position.set(PX + 2.5, 5, 4);
    l.castShadow = true;
    l.shadow.mapSize.set(1024, 1024);
    const c = l.shadow.camera;
    c.left = c.bottom = -2;
    c.right = c.top = 2;
    l.target.position.set(PX, 1, 0);
    sc.add(l, l.target);
    const rim = new THREE.DirectionalLight('#ffcb45', 1.4);
    rim.position.set(PX - 3, 3, -4);
    sc.add(rim);
    const fl = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.6, 0.12, 40),
      mat('#7b5532', {
        roughness: 0.9,
      }),
    );
    fl.position.set(PX, -0.06, 0);
    fl.receiveShadow = true;
    sc.add(fl);
    const f = new Fighter({
        x: PX,
        z: 0,
        team: 9,
        w: T.weapon,
        name: 'preview',
      }),
      m = new Model(f, false);
    state.scene.remove(m.g);
    sc.add(m.g);
    pv = {
      sc,
      f,
      m,
      next: 1.2,
      k: 0,
    };
  }
  const { f, m, sc } = pv;
  const want = state.pvWant || T.weapon;
  if (f.w !== want && f.state === 'idle') {
    f.w = want;
    pv.next = 0.5;
  }
  pv.next -= dt;
  if (pv.next < 0 && f.state === 'idle') {
    const k = ['over', 'slash', 'stab', 'slash'][pv.k++ % 4];
    f.attack(k, pv.k % 3 ? 1 : -1);
    pv.next = 2.4;
  }
  const n0 = state.now,
    A0 = state.ARENA;
  state.now += dt;
  state.ARENA = 1e4;
  f.step(dt);
  state.ARENA = A0;
  state.now = n0;
  state.events = state.events.filter((e) => e.f !== f && e.d !== f);
  f.x = PX;
  f.z = 0;
  f.vx = f.vz = 0;
  m.draw(dt);
  const w = innerWidth,
    h = innerHeight,
    a = 0.55 + sin(t * 0.35) * 0.35;
  state.cam.position.set(PX + sin(a) * 4, 1.35, -cos(a) * 4);
  state.cam.lookAt(PX, 1.22, 0);
  const wide = w > 700;
  state.cam.setViewOffset(w, h, wide ? -min(540, w * 0.55) / 2 : 0, wide ? 0 : h * 0.34, w, h);
  if (abs(state.cam.fov - 55) > 0.1) {
    state.cam.fov = 55;
    state.cam.updateProjectionMatrix();
  }
  present(sc, state.cam);
}
export function render(dt, t) {
  if (!$('menu').hidden && state.screen === 'loadout') {
    fit();
    preview(dt, t);
    state.cam.rotation.set(0, 0, 0);
    return;
  }
  for (const o of state.sparks)
    if (o.life > 0) {
      o.life -= dt;
      o.v.y -= 11 * dt;
      o.position.addScaledVector(o.v, dt);
      if (o.position.y < 0.02) {
        o.position.y = 0.02;
        o.v.set(0, 0, 0);
      }
      o.visible = o.life > 0;
    }
  state.shake *= Math.exp(-9 * dt);
  state.hurt *= Math.exp(-2.6 * dt);
  state.dirT = max(0, state.dirT - dt * 1.1);
  const live = state.mode === 'play' || state.mode === 'pause',
    hf = ((T.fov + (state.mode === 'play' && !calm ? 9 * (state.me?.an.run || 0) : 0)) * PI) / 180,
    fv =
      state.mode === 'menu' || state.mode === 'over'
        ? 70
        : clamp((2 * Math.atan(Math.tan(hf / 2) / (state.cam.aspect || 1.6)) * 180) / PI, 40, 105);
  if (abs(state.cam.fov - fv) > 0.1) {
    state.cam.fov = lerp(state.cam.fov, fv, 0.25);
    state.cam.updateProjectionMatrix();
  }
  state.crowd.tick(t);
  drawDrops();
  const w = innerWidth,
    h = innerHeight;
  fit();
  const menu = state.mode === 'menu' || state.mode === 'over',
    tp = T.view === 'tp' && !menu;
  state.models.forEach((m) => {
    const v = m.own ? !menu && !tp : m.tp ? tp : true;
    m.g.visible = v;
    if (v) m.draw(state.mode === 'play' ? dt : 0);
  });
  if (menu) {
    const wide = w > 700,
      f = state.fighters.find((x) => x.team !== state.me.team);
    state.cam.clearViewOffset();
    state.cam.position.set(f.x + sin(t * 0.12) * 0.5, 1.45, f.z + (FOES[T.foe].battle ? 4 : 3.1));
    state.cam.rotation.set(-0.07, sin(t * 0.12) * 0.16, 0);
    state.cam.setViewOffset(w, h, wide ? -min(540, w * 0.55) / 2 : 0, wide ? 0 : h * 0.34, w, h);
  } else {
    if (state.cam.view) state.cam.clearViewOffset();
    const mv = min(1, hypot(state.me.vx, state.me.vz) / 2) * (calm ? 0 : 1),
      bob =
        (abs(cos(state.me.walk)) - 0.6) * (0.02 + 0.05 * state.me.an.run) * mv +
        (calm ? 0 : state.me.an.hop * 0.6),
      fa = ease(state.me.fall),
      ey = lerp(1.68 - 0.56 * state.me.crouch + bob, 0.3, fa),
      [dx, dz] = state.me.dir(),
      s = calm ? 0 : state.shake;
    state.cam.position.set(state.me.x + dx * 0.07 + (fxRnd() - 0.5) * 0.03 * s, ey, state.me.z + dz * 0.07);
    state.cam.rotation.set(
      state.me.pitch + (fxRnd() - 0.5) * 0.045 * s,
      state.me.yaw + (fxRnd() - 0.5) * 0.045 * s,
      (calm ? 0 : -state.me.an.tw * 0.05) + fa * 1.1,
    );
    if (!calm) {
      const A = state.me.an;
      state.cam.rotation.z += A.rl * 0.28 + sin(state.me.walk) * (0.003 + 0.011 * A.run) * mv;
      state.cam.position.x += cos(state.me.yaw) * sin(state.me.walk) * 0.018 * A.run;
      state.cam.position.z -= sin(state.me.yaw) * sin(state.me.walk) * 0.018 * A.run;
      const k = state.me.hitA,
        H = k ? k.amp * min(1, k.t / 0.04) * Math.exp(-k.t * 8) : 0;
      state.cam.rotation.x -= (A.ln - 0.05) * 0.12;
      state.cam.rotation.y -= A.tw * 0.035;
      state.cam.position.x += dx * A.hz * 0.35;
      state.cam.position.z += dz * A.hz * 0.35;
      state.cam.position.y -= A.dip * 0.4;
      /* out of breath: the view rises and falls with panting below 25 stamina */
      const E = clamp((25 - state.me.st) / 20, 0, 1);
      state.cam.position.y += sin(t * 7) * 0.012 * E;
      state.cam.rotation.z += sin(t * 3.5) * 0.006 * E;
      if (H) {
        const c = cos(state.me.yaw),
          s2 = sin(state.me.yaw);
        state.cam.rotation.z -= (k.x * c - k.z * s2) * H * 0.14;
        state.cam.rotation.x += (k.x * s2 + k.z * c) * H * 0.09;
      }
    }
    /* third person: behind the right shoulder, looking where you look */
    if (tp) {
      const p = state.me.pitch,
        cp = cos(p),
        fx = -sin(state.me.yaw) * cp,
        fy = sin(p),
        fz = -cos(state.me.yaw) * cp,
        rx = cos(state.me.yaw),
        rz = -sin(state.me.yaw),
        dd = 2.9;
      state.cam.position.set(
        state.me.x - fx * dd + rx * 0.78,
        max(0.3, lerp(1.62 - 0.42 * state.me.crouch, 0.5, fa) + 0.5 - fy * dd),
        state.me.z - fz * dd + rz * 0.78,
      );
      state.cam.rotation.set(p + (fxRnd() - 0.5) * 0.02 * s, state.me.yaw + (fxRnd() - 0.5) * 0.02 * s, 0);
    }
  }
  present(state.scene, state.cam);
}
