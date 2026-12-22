/* The four Chivalry 2 classes (docs/research/chivalry2-classes-weapons.md).

   hp: health. speed: 100 is a Footman's pace; it scales walking and sprinting. stamina: the top of
   the stamina bar. chop and blunt: how much more damage the class takes from those weapons
   (armour that stops cuts but not crushing blows); cut damage is never increased.

   knives: throwing knives on the belt each life (Chivalry 2 gives them to the Officer and Ambusher).

   main and side: the weapons the class may carry in slot 1 and slot 2, the union of its three
   subclasses' loadouts. An Archer's primaries include the sidearms. def: the default loadout. */

export const CLASSES = {
  knight: {
    n: 'Knight',
    knives: 2,
    t: 'Heaviest armour and most health, but the slowest. Weak to chop and blunt',
    hp: 175,
    speed: 80,
    stamina: 80,
    chop: 1.25,
    blunt: 1.5,
    main: [
      'long',
      'axe',
      'heavymace',
      'poleaxe',
      'greatsword',
      'shield',
      'warhammer',
      'handaxe',
      'falchion',
      'spear1h',
      'cavsword',
      'messer',
      'battleaxe',
      'twohammer',
      'execaxe',
      'quarterstaff',
    ],
    side: ['short', 'sword', 'handaxe', 'mace', 'hatchet', 'falchion', 'morningstar', 'throwaxe'],
    def: ['long', 'short'],
  },
  footman: {
    n: 'Footman',
    t: 'Medium armour, good health. Polearms, spears and tools. Somewhat weak to chop and blunt',
    hp: 150,
    speed: 100,
    stamina: 80,
    chop: 1.175,
    blunt: 1.35,
    main: [
      'halberd',
      'polehammer',
      'spear',
      'glaive',
      'quarterstaff',
      'goedendag',
      'sword',
      'shield',
      'morningstar',
      'falchion',
      'spear1h',
      'rapier',
      'cavsword',
      'sledge',
      'shovel',
      'pickaxe',
    ],
    side: ['short', 'knife', 'hatchet', 'cudgel', 'handaxe', 'mace'],
    def: ['halberd', 'short'],
  },
  vanguard: {
    n: 'Vanguard',
    knives: 2,
    t: 'Fastest, most stamina. The biggest two-handers, or daggers. No extra damage from any weapon',
    hp: 130,
    speed: 120,
    stamina: 100,
    chop: 1,
    blunt: 1,
    main: [
      'greatsword',
      'battleaxe',
      'warclub',
      'execaxe',
      'maul',
      'highland',
      'daneaxe',
      'messer',
      'twohammer',
      'glaive',
      'dagger',
      'short',
      'hatchet',
      'cudgel',
      'katars',
    ],
    side: ['short', 'knife', 'dagger', 'hatchet', 'cudgel', 'mallet'],
    def: ['greatsword', 'short'],
  },
  archer: {
    n: 'Archer',
    t: 'Least health and stamina. Bows, crossbow, javelins and throwing axes',
    hp: 90,
    speed: 100,
    stamina: 60,
    chop: 1,
    blunt: 1,
    main: [
      'javelin',
      'throwaxe',
      'short',
      'hatchet',
      'knife',
      'cudgel',
      'handaxe',
      'falchion',
      'mace',
      'bow',
      'warbow',
      'crossbow',
    ],
    side: ['short', 'knife', 'hatchet', 'cudgel', 'handaxe', 'falchion', 'mace'],
    def: ['javelin', 'short'],
  },
};
export const CLASS_KEYS = Object.keys(CLASSES);
/* the first class that can carry a weapon in slot 1 (or, failing that, slot 2) */
export const classFor = (w) =>
  CLASS_KEYS.find((c) => CLASSES[c].main.includes(w)) ??
  CLASS_KEYS.find((c) => CLASSES[c].side.includes(w)) ??
  'knight';
/* extra damage a fighter of this class takes from a weapon of this damage type */
export const armour = (cls, dt) =>
  dt === 'chop' ? CLASSES[cls].chop : dt === 'blunt' ? CLASSES[cls].blunt : 1;
