/* The castle siege. Data only: render/castle.js draws it and game/siege.js plays on it.

   Attackers come from the camp at the +z end, up the road to the gate, through the courtyard and into
   the great hall at the -z end. Distances are metres. `high` marks the walls that route() leaves to the
   doorways; everything else it walks round. */

export const both = (w) => [w, { ...w, x0: -w.x1, x1: -w.x0 }];
/* a supply crate, for refilling arrows, with its middle at (x, z) */
export const crate = (x, z) => ({
  x0: x - 0.6,
  x1: x + 0.6,
  z0: z - 0.4,
  z1: z + 0.4,
  h: 0.8,
  kind: 'crate',
});
/* the ram: where it starts and where it meets the gate, half its width and length */
export const RAM = { from: 41, to: -3.9, back: 4, w: 1.1, l: 2.4 };

/* attack: which team attacks, 0 (red, yours) or 1. The camp and the castle fly their colours */
export function castleMap(attack) {
  return {
    name: 'castle',
    attack,
    bounds: { x0: -14, x1: 14, z0: -55, z1: 56 },
    /* past here the sides are castle walls, not a fence */
    keep: -8,
    /* what each stage asks for: see game/siege.js */
    goals: ['ram', 'ring', 'lord'],
    cart: RAM,
    walls: [
      ...both({ x0: 7, x1: 14.6, z0: -9.5, z1: -6.5, h: 6.5, high: true, kind: 'curtain' }),
      ...both({ x0: 2.6, x1: 7, z0: -9.5, z1: -4.3, h: 8.5, kind: 'tower' }),
      { x0: -2.6, x1: 2.6, z0: -8.3, z1: -7.7, h: 4.6, high: true, kind: 'gate' },
      ...both({ x0: 2, x1: 14.6, z0: -36.6, z1: -35.4, h: 5.5, high: true, kind: 'hall' }),
      { x0: -2, x1: 2, z0: -36.2, z1: -35.8, h: 4, high: true, kind: 'halldoor' },
      ...both({ x0: 5.6, x1: 6.4, z0: -42.4, z1: -41.6, h: 5.5, kind: 'column' }),
      ...both({ x0: 5.6, x1: 6.4, z0: -48.4, z1: -47.6, h: 5.5, kind: 'column' }),
      { x0: -0.7, x1: 0.7, z0: -54.4, z1: -53.4, h: 1.9, kind: 'throne' },
      /* cover along the road */
      { x0: -9.5, x1: -7, z0: 27, z1: 28.4, h: 1.2, kind: 'cart' },
      { x0: 7.6, x1: 9.2, z0: 20, z1: 21.6, h: 1.2, kind: 'hay' },
      { x0: -8.8, x1: -7.2, z0: 11, z1: 12.6, h: 1.2, kind: 'hay' },
      { x0: 6.6, x1: 9.1, z0: 5, z1: 6.4, h: 1.2, kind: 'cart' },
      /* the courtyard */
      { x0: 9.2, x1: 10.8, z0: -15.8, z1: -14.2, h: 1, kind: 'well' },
      { x0: -13.4, x1: -10.6, z0: -24, z1: -20.5, h: 1.9, kind: 'stall' },
      { x0: 10.6, x1: 13.4, z0: -29.5, z1: -26, h: 1.9, kind: 'stall' },
      /* one near where each side comes in, by stage: attackers, then defenders */
      crate(12, 49),
      crate(4.8, -3.8),
      crate(12.5, 14),
      crate(-12.5, -34.6),
      crate(12.5, -10.2),
      crate(7.4, -54.2),
      { x0: -RAM.w, x1: RAM.w, z0: RAM.from - RAM.l, z1: RAM.from + RAM.l, h: 1.9, ram: true, kind: 'ram' },
    ],
    /* z of each doorway, half the width a body can use, and how far to stand clear of it on each side */
    doors: [
      { z: -8, w: 1.7, front: 4.8, back: 2.4 },
      { z: -36, w: 1.2, front: 1.6, back: 1.6 },
    ],
    ring: { x: 0, z: -22, r: 6 },
    lord: { x: 0, z: -50.5 },
    /* where each side comes in, by stage: [x, z] in turn. Defenders of the gate come out of the two
       sally ports in the curtain wall */
    spawns: {
      attack: [
        [-6, -3, 3, 6, -9, 9, -4.5, 4.5].map((x) => [x, 51]),
        [-6, -4, 4, 6, -8, 8, -10, 10].map((x) => [x, 15]),
        [-6, -4, -2, 2, 4, 6, -8, 7].map((x) => [x, -12]),
      ],
      defend: [
        [-11, 11, -9.5, 9.5, -12.5, 12.5, -10.2, 10.2].map((x) => [x, -5]),
        [-6, -4, 4, 6, -8, 8, -10, 10].map((x) => [x, -33.5]),
        [-11, 11, -9.5, 9.5, -12.5, 12.5, -10.2, 10.2].map((x) => [x, -52]),
      ],
    },
  };
}
