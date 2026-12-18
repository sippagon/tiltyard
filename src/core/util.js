export const $ = (i) => document.getElementById(i),
  { sin, cos, abs, min, max, PI, hypot, random: rnd, sqrt } = Math;
export const clamp = (v, a, b) => max(a, min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  wrap = (a) => Math.atan2(sin(a), cos(a)),
  ease = (t) => t * t * (3 - 2 * t);
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
