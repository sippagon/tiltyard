export const $ = (i) => document.getElementById(i),
  { sin, cos, abs, min, max, PI, hypot, sqrt } = Math;

/* Random numbers come from two separate generators: one for the fight (AI choices, spawn spots,
   each fighter's quirks) and one for effects (particles, sounds, camera shake, scenery).
   three.js calls Math.random for an id every time it makes a texture, material or mesh, and the
   effects draw random numbers mid-fight, so if the fight shared them, any graphics change would
   shift every AI decision after it. Both generators start from Math.random, so play is exactly
   as unpredictable as before; reseed() makes fights repeatable for tests. */

/* small seeded generator (mulberry32): returns a function giving numbers in 0..1 */
export function prng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const anySeed = () => (Math.random() * 4294967296) >>> 0;
let fight = prng(anySeed()),
  effects = prng(anySeed());
/* fight randomness */
export const rnd = () => fight();
/* effects randomness */
export const fxRnd = () => effects();
export const reseed = (seed) => {
  fight = prng(seed);
  effects = prng(seed ^ 0x9e3779b9);
};
export const clamp = (v, a, b) => max(a, min(b, v)),
  lerp = (a, b, t) => a + (b - a) * t,
  wrap = (a) => Math.atan2(sin(a), cos(a)),
  ease = (t) => t * t * (3 - 2 * t);
export const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
