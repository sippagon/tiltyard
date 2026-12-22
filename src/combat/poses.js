import { WEAPONS } from './weapons.js';
import { PI, cos, ease, hypot, lerp, max, min, sin } from '../core/util.js';

export const UPR = [0.12, 1.3, 0.32, 0.08, 0.97, 0.2],
  IDLE = [0.28, 1.18, 0.44, 0.13, 0.83, 0.54],
  GUARD = [0.3, 1.32, 0.5, -0.94, 0.32, 0.12],
  SGUARD = [0.36, 1.2, 0.28, 0.3, 0.9, 0.25],
  BOWI = [-0.22, 1.02, 0.42, 0.55, 0.62, 0.56],
  BOWA = [-0.13, 1.5, 0.6, 0.2, 0.98, 0],
  /* a crossbow: carried, aimed, and lowered to be reloaded */
  XBOWI = [0.2, 1.14, 0.3, -0.42, 0.2, 0.88],
  XBOWA = [0.09, 1.51, 0.26, -0.02, 0.01, 1],
  XBOWR = [0.14, 1.2, 0.42, -0.34, -0.26, 0.9];
/* Weapon pose for a swing at progress u: hand position then blade direction. x right, y up, z forward. */
/* chambers: where each attack is loaded, high behind the shoulder. Windups travel guard -> chamber -> release start */
/* Chambers are chosen to read clearly from the front, which is how an opponent sees them coming:
   the slash cocked across the shoulder, the overhead raised with the blade standing above the helm
   (not hidden behind it), the stab drawn back low with the blade angled up across the body (not
   pointed straight at the viewer, where it foreshortens to a dot). Windups only; release is unchanged. */
const CH = {
  slash: [0.27, 1.66, 0.0, 0.36, 0.74, -0.57],
  over: [0.2, 2.0, -0.08, 0.28, 0.62, -0.73],
  stab: [0.34, 1.3, -0.36, -0.22, 0.32, 0.92],
};
export function swing(k, s, u, y = WEAPONS.long.y) {
  /* spears: the slash input is a low stab, the stab path aimed at the legs */
  if (k === 'slash' && y.low) {
    const p = swing('stab', s, u, y);
    p[1] -= 0.36;
    p[4] -= 0.22;
    const l = hypot(p[3], p[4], p[5]);
    p[3] /= l;
    p[4] /= l;
    p[5] /= l;
    return p;
  }
  if (u < 0) {
    const a = swing(k, s, 0, y),
      c = CH[k],
      t = min(1.45, -u / 0.27),
      g = [c[0] * s, c[1], c[2], c[3] * s, c[4], c[5]],
      o = a.map((v, i) => lerp(v, g[i], t));
    const l = hypot(o[3], o[4], o[5]);
    o[3] /= l;
    o[4] /= l;
    o[5] /= l;
    return o;
  }
  if (k === 'over') {
    const ro = 0.42 * s,
      e = lerp(2.2, -0.85, u),
      x = 0.13 * (1 - u) * s,
      yy = lerp(1.84, 1.02, u * u) - 1.42,
      dx = -0.06 * s,
      dy = sin(e);
    return [
      x * cos(ro) - yy * sin(ro),
      1.42 + x * sin(ro) + yy * cos(ro),
      lerp(0.02, 0.56, min(1, u * 1.4)),
      dx * cos(ro) - dy * sin(ro),
      dx * sin(ro) + dy * cos(ro),
      cos(e),
    ];
  }
  if (k === 'slash') {
    const a = lerp(1.55, y.e, u),
      e = lerp(0.3, -0.2, max(u, -0.12)),
      h = min(a, 2.35) * 0.72;
    return [
      y.r * sin(h) * s,
      1.43 - 0.17 * u,
      0.24 + 0.34 * cos(h),
      sin(a) * cos(e) * s,
      sin(e),
      cos(a) * cos(e),
    ];
  }
  const q = u < 0.6 ? ease(u / 0.6) : 1;
  return [lerp(0.3, 0.07, q) * s, 1.44, lerp(-0.08, 0.78, q), -0.1 * (1 - q) * s, -0.02, 1];
}
export const zoneAt = (d, x, y, z) => {
  const c = 1 - 0.36 * d.crouch,
    A = d.an,
    o = y > 0.8 * c ? A.hz + (y - 0.85 * c) * (A.ln + 0.3 * d.crouch) * 0.95 : 0,
    q = y > 0.8 * c ? -(y - 0.85 * c) * A.rl : 0,
    sy = sin(d.yaw),
    cy = cos(d.yaw),
    h = hypot(x - d.x + sy * o - cy * q, z - d.z + cy * o + sy * q);
  return y >= 1.5 * c && y < 1.84 * c && h < 0.17
    ? 'head'
    : y > 0.82 * c && y < 1.5 * c && h < 0.27
      ? 'body'
      : y > 0 && y <= 0.82 * c && h < 0.22
        ? 'legs'
        : null;
};
export function blend(a, b, t) {
  const o = a.map((v, i) => lerp(v, b[i], t)),
    dot = a[3] * b[3] + a[4] * b[4] + a[5] * b[5];
  o[4] += (0.6 * sin(PI * t) * (1 - dot)) / 2;
  const l = hypot(o[3], o[4], o[5]) || 1;
  o[3] /= l;
  o[4] /= l;
  o[5] /= l;
  return o;
}
/* a swing starts heavy, whips through the middle and eases into the follow-through */
/* passing poses: the blade rolls upright through ROLL when switching attacks, and shoves the other blade aside in BEAT */
export const ROLL = [0.1, 1.68, 0.3, 0.05, 0.96, -0.26],
  BEAT = [0.16, 1.42, 0.64, -0.5, 0.82, 0.28];
export const flow = (q) => 0.78 * q + 0.22 * q * q * (3 - 2 * q),
  out = (q) => 1 - (1 - q) ** 3;
