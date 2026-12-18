import { state } from '../core/state.js';
import { clamp, hypot, lerp, wrap } from '../core/util.js';

/* Smooth drawing at any refresh rate.

   The fight runs in fixed steps of STEP seconds (120 per second). A monitor at 75, 144 or 240 Hz
   does not line up with that, so some frames would get two steps and some none, and the picture
   would hitch. Instead, each frame is drawn part-way between the last two steps: the fighters'
   drawn values are blended, the frame is rendered, and then every value is put back exactly, so
   the simulation never sees the blend.

   The player's own view is the exception. Blending it would make turning lag a step behind the
   mouse, so the view shows the turn the next step is about to apply from the mouse movement
   already received (within the same turn-speed limit the step uses). */

export const STEP = 1 / 120;

/* body-animation values that change smoothly from step to step */
const AN = ['tw', 'ln', 'hz', 'dip', 'rl', 'run', 'turn', 'hop', 'vw', 'pl', 'st'];
/* a fighter that moved further than this in one step was placed, not walked: draw it where it is */
const JUMP = 1.5;

const prev = new WeakMap();
const snap = (f) => ({
  x: f.x,
  z: f.z,
  yaw: f.yaw,
  pitch: f.pitch,
  crouch: f.crouch,
  fall: f.fall,
  walk: f.walk,
  vx: f.vx,
  vz: f.vz,
  an: AN.map((k) => f.an[k]),
  pose: f.pose,
  sp: f.sp,
  blade: f.blade,
});

/* call before each simulation step: remembers where every fighter was */
export function snapshot() {
  for (const f of state.fighters) {
    const s = snap(f);
    s.pose = [...f.pose];
    s.sp = [...f.sp];
    prev.set(f, s);
  }
}

const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

function blendFighter(f, p, c, t) {
  f.x = lerp(p.x, c.x, t);
  f.z = lerp(p.z, c.z, t);
  f.yaw = p.yaw + wrap(c.yaw - p.yaw) * t;
  f.pitch = lerp(p.pitch, c.pitch, t);
  f.crouch = lerp(p.crouch, c.crouch, t);
  f.fall = lerp(p.fall, c.fall, t);
  f.walk = lerp(p.walk, c.walk, t);
  f.vx = lerp(p.vx, c.vx, t);
  f.vz = lerp(p.vz, c.vz, t);
  AN.forEach((k, i) => (f.an[k] = lerp(p.an[i], c.an[i], t)));
  const pose = mix(p.pose, c.pose, t),
    l = hypot(pose[3], pose[4], pose[5]) || 1;
  pose[3] /= l;
  pose[4] /= l;
  pose[5] /= l;
  f.pose = pose;
  f.sp = mix(p.sp, c.sp, t);
}

/* the player's view leads by the turn the next step will apply */
function leadView(me, c) {
  me.yaw = c.yaw;
  me.pitch = c.pitch;
  if (me.dead) return;
  const cap = me.turnCap() * STEP;
  me.yaw += clamp(state.pend[0], -cap, cap);
  me.pitch = clamp(me.pitch + clamp(state.pend[1], -cap, cap), -1.2, 1.1);
}

/* the blade's world position, from the (blended) pose, exactly as Fighter.poseNow places it */
function placeBlade(f) {
  const h = f.pose,
    L = f.W.len,
    c = f.crouch * 0.5;
  f.blade = [f.world(h[0], h[1], h[2], c), f.world(h[0] + h[3] * L, h[1] + h[4] * L, h[2] + h[5] * L, c)];
}

/* draw(fn) with every fighter blended a fraction t (0..1) of the way from its last step to its current one */
export function withInterpolation(t, live, fn) {
  const saved = [];
  for (const f of state.fighters) {
    const p = prev.get(f);
    const c = snap(f);
    if (!p || hypot(c.x - p.x, c.z - p.z) > JUMP) {
      if (!(live && f === state.me)) continue;
      saved.push([f, c]);
    } else {
      saved.push([f, c]);
      blendFighter(f, p, c, clamp(t, 0, 1));
    }
    if (live && f === state.me) leadView(f, c);
    placeBlade(f);
  }
  try {
    fn();
  } finally {
    for (const [f, c] of saved) {
      f.x = c.x;
      f.z = c.z;
      f.yaw = c.yaw;
      f.pitch = c.pitch;
      f.crouch = c.crouch;
      f.fall = c.fall;
      f.walk = c.walk;
      f.vx = c.vx;
      f.vz = c.vz;
      AN.forEach((k, i) => (f.an[k] = c.an[i]));
      f.pose = c.pose;
      f.sp = c.sp;
      f.blade = c.blade;
    }
  }
}
