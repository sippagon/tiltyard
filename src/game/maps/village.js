import { both, crate } from './castle.js';

/* The village raid. Data only: render/village.js draws it and game/siege.js plays on it.

   Raiders come from the fields at the +z end past three barns, over the bridge, and up to the church
   at the -z end, then haul the gold wagon back over the bridge. Modelled on Chivalry 2's Slaughter of
   Coxwell. The same measures as the castle, so the painted ground and the shadows fit both. */

/* the river, and half the width of the bridge over it */
export const RIVER = { z0: -13, z1: -6, w: 3.5 };
/* the wagon: where it starts and where it is safe away, half its width and length */
const WAGON = { from: -43, to: 0, w: 1.1, l: 2 };

/* a barn: its box, and the place before its door where it is set alight */
const barn = (s, z) => ({
  wall: { x0: s < 0 ? -14.6 : 8.5, x1: s < 0 ? -8.5 : 14.6, z0: z - 3.5, z1: z + 3.5, h: 4.4, kind: 'barn' },
  fire: { x: s * 5.6, z, r: 3.4, f: 0, side: s },
});
const barns = [barn(-1, 31), barn(1, 20.5), barn(-1, 9.5)];

export function villageMap(attack) {
  return {
    name: 'village',
    attack,
    bounds: { x0: -14, x1: 14, z0: -55, z1: 56 },
    keep: -54,
    goals: ['burn', 'ring', 'haul'],
    cart: WAGON,
    /* f is how well each burns, 0 to 1; at 1 it is lost for good */
    fires: barns.map((b) => ({ ...b.fire })),
    walls: [
      ...barns.map((b) => ({ ...b.wall })),
      { x0: 9.5, x1: 14.6, z0: 31, z1: 37, h: 3, kind: 'house' },
      { x0: -14.6, x1: -10, z0: 17.5, z1: 22, h: 3, kind: 'house' },
      { x0: 9.5, x1: 14.6, z0: 3.5, z1: 9, h: 3, kind: 'house' },
      /* cover along the road */
      { x0: 1.2, x1: 2.8, z0: 38, z1: 39.6, h: 1.2, kind: 'hay' },
      { x0: -1.3, x1: 1.3, z0: 25.2, z1: 26.6, h: 1.2, kind: 'cart' },
      { x0: -2.6, x1: -1, z0: 14.4, z1: 16, h: 1.2, kind: 'hay' },
      { x0: 3.4, x1: 5, z0: 2.4, z1: 4, h: 1, kind: 'well' },
      /* the water stops nobody's sight or arrows, only their feet */
      ...both({ x0: RIVER.w, x1: 14.6, z0: RIVER.z0, z1: RIVER.z1, h: 0, high: true, kind: 'river' }),
      ...both({
        x0: RIVER.w,
        x1: RIVER.w + 0.4,
        z0: RIVER.z0,
        z1: RIVER.z1,
        h: 0.9,
        high: true,
        kind: 'rail',
      }),
      /* shut until the barns are lost */
      { x0: -RIVER.w, x1: RIVER.w, z0: -6.3, z1: -5.9, h: 3, high: true, kind: 'gate' },
      /* the green and the church */
      { x0: -14.6, x1: -9, z0: -24, z1: -17.5, h: 3, kind: 'house' },
      { x0: 9.4, x1: 14.6, z0: -28, z1: -22, h: 3, kind: 'house' },
      { x0: -14.6, x1: -9.6, z0: -41, z1: -35.5, h: 3, kind: 'house' },
      { x0: 5.2, x1: 7.6, z0: -20.5, z1: -17.4, h: 1.9, kind: 'stall' },
      { x0: -7.6, x1: -5.2, z0: -31.5, z1: -28.4, h: 1.9, kind: 'stall' },
      { x0: 6, x1: 7.6, z0: -36.6, z1: -35, h: 1.2, kind: 'hay' },
      ...both({ x0: 9.2, x1: 10.2, z0: -46.3, z1: -45.7, h: 1, kind: 'grave' }),
      ...both({ x0: 11.5, x1: 12.5, z0: -48.3, z1: -47.7, h: 1, kind: 'grave' }),
      { x0: -8, x1: 8, z0: -55.6, z1: -54, h: 9, high: true, kind: 'church' },
      /* one near where each side comes in, by stage: raiders, then the village */
      crate(12, 49),
      crate(-12.5, -3),
      crate(12.5, 13.5),
      crate(-12.5, -33.5),
      crate(12.5, -16),
      crate(9.4, -53.6),
      {
        x0: -WAGON.w,
        x1: WAGON.w,
        z0: WAGON.from - WAGON.l,
        z1: WAGON.from + WAGON.l,
        h: 1.7,
        ram: true,
        kind: 'wagon',
      },
    ],
    /* on and off the bridge at either end */
    doors: [
      { z: RIVER.z1, w: 2.7, front: 1.4, back: 1.4 },
      { z: RIVER.z0, w: 2.7, front: 1.4, back: 1.4 },
    ],
    /* w: no further than this from the middle, or a man would be told to stand in the river */
    ring: { x: 0, z: -9.5, r: 5.5, w: 2.7 },
    spawns: {
      attack: [
        [-6, -3, 3, 6, -9, 9, -4.5, 4.5].map((x) => [x, 51]),
        [-6, -4, 4, 6, -7.5, 8, 2, -2.2].map((x) => [x, 13]),
        [-6, -4, 4, 6, -7.5, 7.5, -5, 5].map((x) => [x, -15.5]),
      ],
      defend: [
        [-6, 6, -4.5, 4.5, -8, 8, -9.5, 9.5].map((x) => [x, -2.5]),
        [-4, -2, 2, 4, 6, 8, -5.5, 0].map((x) => [x, -22.5]),
        [-7, 7, -5.5, 5.5, -8, 8, -4, 4].map((x) => [x, -52]),
      ],
    },
  };
}
