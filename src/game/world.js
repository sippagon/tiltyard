import { state } from '../core/state.js';
import { clamp, hypot } from '../core/util.js';

/* The shape of the ground being fought over, and what stands in the way on it.

   Without a map (state.map is null) it is the round yard: a circle of radius state.ARENA around the
   middle. With one (game/maps) it is a lane: bounds, and walls, which are upright boxes
   { x0, x1, z0, z1, h }. A wall with `open` set is a door that has been opened. Walls up to LOW
   metres can be seen and struck over. */

const BODY = 0.4,
  LOW = 2;

/* keep a point { x, z } on the ground, pad metres further in than a body needs. Returns whether it
   had to be moved */
export function confine(o, pad = 0) {
  const m = state.map;
  if (!m) {
    const r = hypot(o.x, o.z),
      R = state.ARENA - pad;
    if (r <= R) return false;
    o.x *= R / r;
    o.z *= R / r;
    return true;
  }
  const { x, z } = o,
    B = m.bounds,
    p = BODY + pad;
  /* twice: leaving one wall can lead into its neighbour */
  for (let i = 0; i < 2; i++) {
    for (const w of m.walls) {
      if (w.open || o.x <= w.x0 - p || o.x >= w.x1 + p || o.z <= w.z0 - p || o.z >= w.z1 + p) continue;
      const l = o.x - w.x0 + p,
        r = w.x1 + p - o.x,
        n = o.z - w.z0 + p,
        s = w.z1 + p - o.z,
        k = Math.min(l, r, n, s);
      if (k === l) o.x = w.x0 - p;
      else if (k === r) o.x = w.x1 + p;
      else if (k === n) o.z = w.z0 - p;
      else o.z = w.z1 + p;
    }
    o.x = clamp(o.x, B.x0 + p, B.x1 - p);
    o.z = clamp(o.z, B.z0 + p, B.z1 - p);
  }
  return o.x !== x || o.z !== z;
}
/* past the edge of the ground by more than pad, or inside something standing on it */
export function outside(x, z, pad = 0) {
  const m = state.map;
  if (!m) return hypot(x, z) > state.ARENA + pad;
  const B = m.bounds;
  return (
    x < B.x0 - pad ||
    x > B.x1 + pad ||
    z < B.z0 - pad ||
    z > B.z1 + pad ||
    m.walls.some((w) => !w.open && !w.ram && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1)
  );
}
/* does something flying through this point strike a wall, or leave the ground? */
export function stops(x, y, z) {
  const m = state.map;
  if (!m) {
    const r = hypot(x, z);
    return (r > state.ARENA + 0.6 && y < 1.2) || r > state.ARENA + 3;
  }
  const B = m.bounds;
  return (
    ((x < B.x0 || x > B.x1 || z < B.z0 || z > B.z1) && y < (z < m.keep ? 5 : 1.2)) ||
    x < B.x0 - 3 ||
    x > B.x1 + 3 ||
    z > B.z1 + 3 ||
    m.walls.some((w) => !w.open && y < w.h && x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1)
  );
}
/* how far along (dx, dz) from (x, z) a box grown by p begins: 0 from inside it, Infinity if missed */
function enter(w, x, z, dx, dz, p) {
  let a = 0,
    b = Infinity;
  for (const [o, d, lo, hi] of [
    [x, dx, w.x0 - p, w.x1 + p],
    [z, dz, w.z0 - p, w.z1 + p],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (o <= lo || o >= hi) return Infinity;
      continue;
    }
    const t0 = (lo - o) / d,
      t1 = (hi - o) / d;
    a = Math.max(a, Math.min(t0, t1));
    b = Math.min(b, Math.max(t0, t1));
  }
  return a < b ? a : Infinity;
}
/* is there a wall, too high to see over (or higher than `low`), between two points? */
export function blocked(ax, az, bx, bz, low = LOW) {
  const m = state.map;
  if (!m) return false;
  for (const w of m.walls) if (!w.open && w.h > low && enter(w, ax, az, bx - ax, bz - az, 0) < 1) return true;
  return false;
}
/* how many times (dx, dz) you can go from (x, z), up to max, before the edge or a high wall */
export function reach(x, z, dx, dz, max) {
  const m = state.map;
  if (!m) {
    const R = state.ARENA + 0.45,
      b = -(x * dx + z * dz),
      q = dx * dx + dz * dz,
      c = x * x + z * z - R * R;
    return c < 0 && q > 0.001 ? Math.min(max, (b + Math.sqrt(b * b - q * c)) / q) : max;
  }
  const B = m.bounds;
  if (dx) max = Math.min(max, ((dx > 0 ? B.x1 : B.x0) - x) / dx);
  if (dz) max = Math.min(max, ((dz > 0 ? B.z1 : B.z0) - z) / dz);
  for (const w of m.walls) if (!w.open && w.h > LOW) max = Math.min(max, enter(w, x, z, dx, dz, 0.18));
  return Math.max(0, max);
}
/* where to head next on the way from (x, z) to (gx, gz): through the doorways between them, and round
   the corner of whatever stands in the way */
export function route(x, z, gx, gz) {
  const m = state.map;
  if (!m) return [gx, gz];
  /* the first doorway on the way */
  let at = null;
  for (const d of m.doors) {
    const inside = (p, q) => Math.abs(p) < d.w + 0.4 && q > d.z - d.back && q < d.z + d.front,
      /* on its other side, or standing in it on the way out */
      through = z > d.z !== gz > d.z || (inside(x, z) && !inside(gx, gz));
    if (through && (!at || Math.abs(d.z - z) < Math.abs(at.z - z))) at = d;
  }
  if (at) {
    const s = gz > at.z ? -1 : 1,
      lane = clamp(x, -at.w, at.w),
      near = at.z + s * (s > 0 ? at.front : at.back);
    /* line up with it first, then go through */
    if (Math.abs(x) > at.w + 0.3 && (z - near) * s > -0.5) [gx, gz] = [lane, near];
    else [gx, gz] = [lane, at.z - s * ((s > 0 ? at.back : at.front) + 0.5)];
  }
  const p = BODY - 0.01;
  let hit = null,
    ht = 1;
  for (const w of m.walls) {
    if (w.open || w.high) continue;
    const t = enter(w, x, z, gx - x, gz - z, p);
    if (t < ht) {
      ht = t;
      hit = w;
    }
  }
  if (!hit || ht * hypot(gx - x, gz - z) > 7) return [gx, gz];
  const q = BODY + 0.25;
  let best = [gx, gz],
    bl = Infinity;
  for (const cx of [hit.x0 - q, hit.x1 + q])
    for (const cz of [hit.z0 - q, hit.z1 + q]) {
      const l = hypot(cx - x, cz - z);
      /* already there, or no room to stand there */
      if (l < 0.15 || confine({ x: cx, z: cz }) || blocked(x, z, cx, cz)) continue;
      if (enter(hit, x, z, cx - x, cz - z, p) < 0.98) continue;
      /* from a corner that still has the thing in the way there is another side to walk */
      const more = enter(hit, cx, cz, gx - cx, gz - cz, p) < 1 ? hit.x1 - hit.x0 + hit.z1 - hit.z0 : 0,
        c = l + more + (blocked(cx, cz, gx, gz) ? 15 : 0) + hypot(gx - cx, gz - cz);
      if (c < bl) {
        bl = c;
        best = [cx, cz];
      }
    }
  return best;
}
