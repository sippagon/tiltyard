import * as THREE from 'three';
import { state } from '../core/state.js';
import { Fighter } from '../combat/fighter.js';
import { FOES } from '../combat/foes.js';
import { T } from '../core/settings.js';
import { $, PI, abs, calm, clamp, cos, ease, hypot, lerp, max, min, fxRnd, sin } from '../core/util.js';
import { Model, refit } from './model.js';
import { drawGore } from './gore.js';
import { followSun, mat } from './scene.js';
import { eyeY } from '../combat/throw.js';
import { blocked, reach } from '../game/world.js';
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
        cls: T.cls,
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
  if (pv.f.cls !== T.cls) {
    /* another class, another body */
    pv.sc.remove(pv.m.g);
    pv.m.free();
    pv.f.cls = T.cls;
    pv.m = new Model(pv.f, false);
    state.scene.remove(pv.m.g);
    pv.sc.add(pv.m.g);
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
    /* a bow is drawn, held a moment and eased down again */
    f.ammo = 9;
    f.hold = !!f.W.bow;
    pv.next = 2.4;
  }
  if (f.state === 'draw' && f.t > f.dur + 0.8) f.feint();
  const n0 = state.now,
    A0 = state.ARENA,
    m0 = state.map;
  state.map = null;
  state.now += dt;
  state.ARENA = 1e4;
  f.step(dt);
  state.ARENA = A0;
  state.map = m0;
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
/* Third person, after Chivalry 2: close behind the right shoulder, the fighter left of centre and the
   crosshair clear. (Its camera numbers are not published; these were set by eye.)
   - The camera swings round a point by the shoulder, so looking up or down keeps the fighter framed.
   - Turning is exact, but the camera's place trails a moving fighter a little, falls back in a sprint
     and closes in to aim a throw.
   - It is turned inward so the crosshair marks what a blow or throw straight ahead reaches at AT.
   - The ground, the fence and people standing in the way push it in rather than block the view. */
/* with a bow the crosshair must be true at any distance, so the camera turns in on whatever the shot
   is pointed at: the first body, wall or ground along the line of sight */
function sighted(f, dir) {
  const y = eyeY(f);
  let l = reach(f.x, f.z, dir[0], dir[2], 45);
  if (dir[1] < -0.02) l = min(l, y / -dir[1]);
  for (const o of state.fighters) {
    if (o === f || o.dead) continue;
    const a = (o.x - f.x) * dir[0] + (o.z - f.z) * dir[2];
    if (a > 1 && a < l && hypot(o.x - f.x - dir[0] * a, o.z - f.z - dir[2] * a) < 0.45) l = a;
  }
  return max(1.5, l);
}
/* how much closer Focus looks with a bow: this fraction of the usual angle */
export const FOCUS = 0.5;
const AT = 6,
  SIDE = 0.64;
let seat = null;
function chase(dt, shake, fa) {
  const f = state.me,
    k = (r) => 1 - Math.exp(-r * dt),
    aim = !calm && (f.state === 'aim' || f.state === 'draw') ? 1 : 0;
  if (!seat || hypot(seat.x - f.x, seat.z - f.z) > 1.5)
    seat = { x: f.x, z: f.z, y: 1.62, d: T.camd, side: SIDE, a: 0, at: AT };
  seat.x = lerp(seat.x, f.x, k(24));
  seat.z = lerp(seat.z, f.z, k(24));
  seat.y = lerp(seat.y, 1.62 - 0.46 * f.crouch, k(10));
  seat.side = lerp(seat.side, SIDE + 0.3 * max(0, 1 - seat.d / T.camd), k(7));
  if (f.dead) {
    /* circle the body, looking down at it */
    seat.a += dt * 0.22;
    const y = f.yaw + seat.a,
      d = lerp(T.camd, 3.4, fa),
      h = lerp(1.9, 1.75, fa);
    const near = reach(seat.x, seat.z, sin(y), cos(y), d);
    state.cam.position.set(seat.x + sin(y) * near, h, seat.z + cos(y) * near);
    state.cam.rotation.set(-Math.atan2(h - lerp(1.3, 0.3, fa), max(0.3, near)), y, 0);
    return;
  }
  seat.a = 0;
  const sy = sin(f.yaw),
    cy = cos(f.yaw),
    cp = cos(f.pitch),
    dir = [-sy * cp, sin(f.pitch), -cy * cp],
    /* a wall at your shoulder pushes the camera in behind you */
    side = reach(seat.x, seat.z, cy, -sy, seat.side),
    px = seat.x + cy * side,
    pz = seat.z - sy * side,
    py = seat.y + 0.2;
  let want = T.camd + (calm ? 0 : 0.2 * f.an.run) - 0.4 * aim;
  /* down to the ground */
  if (dir[1] > 0) want = min(want, (py - 0.22) / dir[1]);
  /* back to the fence or a wall */
  want = reach(px, pz, -dir[0], -dir[2], want);
  if (!state.map) want = max(0.55, want);
  /* in at once, back out gently. Never behind a wall, not even for a moment */
  seat.d = want < seat.d ? (state.map ? want : lerp(seat.d, want, k(22))) : lerp(seat.d, want, k(4));
  seat.at = lerp(seat.at, f.W.bow ? sighted(f, dir) : AT, k(14));
  const x = px - dir[0] * seat.d,
    y = max(0.2, py - dir[1] * seat.d),
    z = pz - dir[2] * seat.d,
    /* what the fighter is aiming at, from the eye */
    ax = f.x + dir[0] * seat.at - x,
    ay = (f.W.bow ? eyeY(f) : 1.62 - 0.5 * f.crouch) + dir[1] * seat.at - y,
    az = f.z + dir[2] * seat.at - z,
    H = f.hitA ? f.hitA.amp * min(1, f.hitA.t / 0.04) * Math.exp(-f.hitA.t * 8) : 0,
    j = () => (fxRnd() - 0.5) * 0.022 * shake;
  state.cam.position.set(x, y, z);
  state.cam.rotation.set(
    Math.atan2(ay, hypot(ax, az)) + j(),
    Math.atan2(-ax, -az) + j(),
    calm || !H ? 0 : -(f.hitA.x * cy - f.hitA.z * sy) * H * 0.05,
  );
  /* someone standing right at the camera is left out of the picture */
  for (const m of state.models)
    if (m.f !== f && !m.f.dead && hypot(m.f.x - x, m.f.z - z) < 0.6) m.g.visible = false;
}
/* On a map, can the camera (where it was last frame) see a fighter, or the shadow it casts? Those it
   cannot are neither posed nor drawn. Generous, so nobody pops in at the edge of the view or a wall */
const SPARE = 3.5;
function inSight(f) {
  if (!state.map) return true;
  const c = state.cam,
    { x, z } = c.position,
    dx = f.x - x,
    dz = f.z - z,
    l = hypot(dx, dz);
  if (l < 5) return true;
  const sy = sin(c.rotation.y),
    cy = cos(c.rotation.y),
    ahead = -(dx * sy + dz * cy),
    across = abs(dx * cy - dz * sy);
  if (ahead < -SPARE || across - ahead * Math.tan((c.fov * PI) / 360) * c.aspect > SPARE) return false;
  const ox = (-dz / l) * 1.2,
    oz = (dx / l) * 1.2;
  return !blocked(x, z, f.x, f.z) || !blocked(x, z, f.x + ox, f.z + oz) || !blocked(x, z, f.x - ox, f.z - oz);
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
    focus = live && !state.me?.dead && state.me?.wantBlock && state.me.W.bow ? FOCUS : 1,
    hf = ((T.fov * focus + (state.mode === 'play' && !calm ? 9 * (state.me?.an.run || 0) : 0)) * PI) / 180,
    fv =
      state.mode === 'menu' || state.mode === 'over'
        ? 70
        : clamp((2 * Math.atan(Math.tan(hf / 2) / (state.cam.aspect || 1.6)) * 180) / PI, 40 * focus, 105);
  if (abs(state.cam.fov - fv) > 0.1) {
    state.cam.fov = lerp(state.cam.fov, fv, 0.25);
    state.cam.updateProjectionMatrix();
  }
  state.crowd.tick(t);
  drawDrops();
  drawGore(state.mode === 'play' ? dt : 0);
  const w = innerWidth,
    h = innerHeight;
  fit();
  const menu = state.mode === 'menu' || state.mode === 'over',
    tp = T.view === 'tp' && !menu;
  state.models.forEach((m, i) => {
    if (m.cls !== m.f.cls) m = refit(i);
    const v = m.own ? !menu && !tp : m.tp ? tp : menu || m.f === state.me || inSight(m.f);
    /* back in sight: its sword's trail starts afresh, not from where it was last seen */
    if (v && !m.g.visible) m.hist = [];
    m.g.visible = v;
    if (v) m.draw(state.mode === 'play' ? dt : 0);
  });
  if (menu) {
    const wide = w > 700,
      f = state.fighters.find((x) => x.team !== state.me.team);
    state.cam.clearViewOffset();
    state.cam.position.set(f.x + sin(t * 0.12) * 0.5, 1.45, f.z + (FOES[T.foe].battle ? 4 : 3.1));
    state.cam.rotation.set(-0.07, sin(t * 0.12) * 0.16, 0);
    if (state.siege) {
      state.cam.position.set(5 + sin(t * 0.12), 2.6, 52);
      state.cam.rotation.set(-0.02, 0.22 + sin(t * 0.12) * 0.05, 0);
    }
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
      /* the body's turn moves the view a little, but not off the mark of a bow */
      const lk = state.me.W.bow ? 0 : 1;
      state.cam.rotation.x -= (A.ln - 0.05) * 0.12 * lk;
      state.cam.rotation.y -= A.tw * 0.035 * lk;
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
    if (tp) chase(dt, s, fa);
    else seat = null;
  }
  followSun();
  present(state.scene, state.cam);
}
