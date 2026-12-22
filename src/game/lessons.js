import { state } from '../core/state.js';

/* ---------- Practice lessons ---------- */
export const LESSONS = [
  ['Land a slash', 'Left click', (e) => e.type === 'hit' && e.k === 'slash'],
  ['Land a stab', 'Wheel up or E', (e) => e.type === 'hit' && e.k === 'stab'],
  ['Land an overhead', 'Wheel down or X', (e) => e.type === 'hit' && e.k === 'over'],
  ['Hit the head', 'Aim up as you swing', (e) => e.type === 'hit' && e.zone === 'head'],
  [
    'Accel',
    'Slash, then turn the way your sword is moving as it swings',
    (e) => e.type === 'hit' && e.man === 'accel',
  ],
  [
    'Drag',
    'Slash, then turn against your swing so it lands late',
    (e) => e.type === 'hit' && e.man === 'drag',
  ],
  [
    'Around the block',
    'Your partner blocks. Step to their side and drag your slash into it',
    (e) => e.type === 'hit' && e.around,
  ],
  ['Combo', 'Click again during or just after a swing', (e) => e.type === 'combo'],
  ['Feint', 'Click to slash, then press E or X before the grunt', (e) => e.type === 'morph'],
  ['Cancel', 'Start a swing, then press V before the grunt', (e) => e.type === 'feint'],
  ['Special', 'Press Q and land it', (e) => e.type === 'hit' && e.sp],
  ['Kick', 'Your partner is holding block. Press F up close', (e) => e.type === 'kicked' && e.broke],
  ['Punish', 'Kick the block again, then attack while they are stunned', (e) => e.type === 'hit' && e.opened],
  ['Jab', 'Press R up close', (e) => e.type === 'kicked' && e.jab],
  [
    'Throw',
    'Step back. Hold T to draw back, aim, and let go to throw your weapon',
    (e) => e.type === 'hit' && e.thrown,
  ],
  ['Pick it up', 'Stand over your weapon, under the gold marker, and press G', (e) => e.type === 'pickup'],
  ['Block a swing', 'Your partner attacks now. Hold right click and face them', (e) => e.type === 'parry'],
  ['Riposte', 'Block, then attack at once', (e) => e.type === 'hit' && e.mode === 'riposte'],
  [
    'Counter',
    'Hold block, then start the same attack type just before theirs lands',
    (e) => e.type === 'counter',
  ],
];
export const practiceAttacks = () => state.lesson >= LESSONS.findIndex((l) => l[0] === 'Block a swing');
