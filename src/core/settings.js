/* ---------- Settings ---------- */
export const SLIDERS = [
    ['hold', 'Extra windup (0 is Chivalry 2 timing)', -0.2, 0.3],
    ['swing', 'Swing time', 0.6, 1.6],
    ['turn', 'Turning allowed mid-swing', 0.3, 2.5],
    ['freeze', 'Impact slowdown', 0, 2.5],
    ['dmg', 'Damage', 0.5, 2],
  ],
  VSL = [
    ['fov', 'Field of view, horizontal', 75, 120, 1],
    ['sens', 'Mouse sensitivity', 0.2, 3, 0.05],
    ['camd', 'Third-person camera distance', 1.4, 3.6, 0.1],
  ];
export const T = {
  hold: 0,
  swing: 1,
  turn: 1,
  freeze: 1,
  dmg: 1,
  sens: 1,
  sound: true,
  mdir: false,
  view: 'fp',
  camd: 1.9,
  gore: 'full',
  gfx: 'auto',
  fov: 100,
  lvl: 'knight',
  second: 'short',
  foe: 'battle',
  weapon: 'long',
  cls: 'knight',
  foew: 'any',
  side: 'attack',
  ff: false,
  wins: 0,
  losses: 0,
};
try {
  const s = JSON.parse(localStorage.getItem('tiltyard') || '{}');
  if (!s.weapon) delete s.foe;
  if (s.weapon === 'bow') s.weapon = 'long';
  if (s.foew === 'bow') s.foew = 'any';
  for (const k in T) if (typeof s[k] === typeof T[k]) T[k] = s[k];
} catch (e) {}
/* stored values are only type-checked above: keep numbers inside the ranges the menu can set */
for (const [k, , lo, hi] of [...SLIDERS, ...VSL]) T[k] = Math.min(hi, Math.max(lo, T[k]));
if (!['attack', 'defend'].includes(T.side)) T.side = 'attack';
if (!['full', 'blood', 'off'].includes(T.gore)) T.gore = 'full';
for (const k of ['wins', 'losses']) T[k] = Math.max(0, Math.floor(T[k])) || 0;
export const save = () => {
  try {
    localStorage.setItem('tiltyard', JSON.stringify(T));
  } catch (e) {}
};
