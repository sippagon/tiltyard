import { state } from '../core/state.js';
import { T } from '../core/settings.js';
import { abs, hypot, fxRnd, sin, wrap } from '../core/util.js';

/* ---------- Sound, all synthesised ---------- */
let ac, noise, master;
export const place = (x, z) => {
    const l = hypot(x - state.me.x, z - state.me.z);
    state.att = l < 1.8 ? 1 : 1 / (1 + (l - 1.8) * 0.22);
    state.pan =
      l < 0.5 ? 0 : -sin(wrap(Math.atan2(-(x - state.me.x), -(z - state.me.z)) - state.me.yaw)) * 0.7;
  },
  outp = () => {
    if (!ac.createStereoPanner || abs(state.pan) < 0.05) return master;
    const p = ac.createStereoPanner();
    p.pan.value = state.pan;
    p.connect(master);
    return p;
  };
export function audio() {
  if (ac) return ac.resume?.();
  try {
    ac = new (window.AudioContext || webkitAudioContext)();
    master = ac.createDynamicsCompressor();
    master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = fxRnd() * 2 - 1;
  } catch (e) {
    ac = null;
  }
}
export function hiss(f0, f1, len, vol, q = 1, type = 'bandpass') {
  if (!ac || !T.sound) return;
  vol *= state.att;
  const s = ac.createBufferSource(),
    b = ac.createBiquadFilter(),
    g = ac.createGain(),
    t = ac.currentTime;
  s.buffer = noise;
  b.type = type;
  b.Q.value = q;
  b.frequency.setValueAtTime(f0, t);
  b.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + len * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(b).connect(g).connect(outp());
  s.start(t, fxRnd() * 0.5);
  s.stop(t + len);
}
export function tone(f, f1, len, vol, type = 'sine') {
  if (!ac || !T.sound) return;
  vol *= state.att;
  const o = ac.createOscillator(),
    g = ac.createGain(),
    t = ac.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(outp());
  o.start(t);
  o.stop(t + len);
}
export const clang = (v) => {
  const b = 820 + fxRnd() * 260;
  [1, 1.52, 2.37, 3.16, 4.4].forEach((m, i) =>
    tone(b * m, b * m * 0.985, 0.75 - i * 0.11, v / (i + 1.4), i ? 'sine' : 'triangle'),
  );
  hiss(5200, 2400, 0.07, v * 1.6, 0.7);
};
export const thud = (v) => {
  tone(150, 48, 0.2, v);
  hiss(1100, 260, 0.15, v * 0.9, 0.8);
  hiss(3200, 900, 0.07, v * 0.5);
};
/* the grunt marks the moment the weapon starts forward, for friend and foe */
export function grunt(f) {
  if (!ac || !T.sound) return;
  const hv = f.atk?.heavy || f.atk?.sp,
    len = hv ? 0.46 : 0.2,
    b = 98 + f.seed * 7,
    t = ac.currentTime,
    o = ac.createOscillator(),
    g = ac.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(b * 1.25, t);
  o.frequency.exponentialRampToValueAtTime(b * 0.8, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime((f === state.me ? 0.3 : 0.5) * state.att * (hv ? 1.3 : 1), t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  const to = outp();
  for (const [q, v] of [
    [620, 1],
    [1080, 0.5],
  ]) {
    const F = ac.createBiquadFilter();
    F.type = 'bandpass';
    F.frequency.value = q;
    F.Q.value = 5;
    const G = ac.createGain();
    G.gain.value = v;
    o.connect(F).connect(G).connect(g);
  }
  g.connect(to);
  o.start(t);
  o.stop(t + len + 0.02);
  hiss(700, 400, len, 0.07, 0.8);
}
