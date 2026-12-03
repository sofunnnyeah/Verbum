// Звуковые эффекты синтезируются на лету (без файлов): Web Audio.
import { buses, getCtx } from './context.js';
import { S } from '../core/settings.js';

function tone({ f, f2, type = 'sine', t = 0, d = 0.2, v = 0.3, a = 0.005, lp }) {
  const { ctx, sfxBus } = buses(); if (!ctx) return;
  const t0 = ctx.currentTime + t;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  let out = g;
  if (lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; g.connect(fl); out = fl; }
  o.connect(g); out.connect(sfxBus); o.start(t0); o.stop(t0 + d + 0.05);
}
function noise({ t = 0, d = 0.08, v = 0.2, hp = 2000, lp = 9000 }) {
  const { ctx, sfxBus } = buses(); if (!ctx) return;
  const t0 = ctx.currentTime + t; const len = Math.ceil(ctx.sampleRate * d);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate); const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f1 = ctx.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp;
  const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp;
  const g = ctx.createGain(); g.gain.value = v;
  src.connect(f1); f1.connect(f2); f2.connect(g); g.connect(sfxBus); src.start(t0);
}
const N = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Гц

const SOUNDS = {
  correct: () => { tone({ f: N(76), type: 'sine', d: 0.18, v: 0.3 }); tone({ f: N(83), type: 'sine', t: 0.09, d: 0.34, v: 0.28 }); tone({ f: N(88), type: 'triangle', t: 0.09, d: 0.4, v: 0.08 }); },
  wrong: () => { tone({ f: N(55), f2: N(50), type: 'triangle', d: 0.28, v: 0.3, lp: 900 }); tone({ f: N(54), f2: N(49), type: 'sine', t: 0.08, d: 0.3, v: 0.2 }); },
  flip: () => { noise({ d: 0.09, v: 0.22, hp: 1500, lp: 7000 }); tone({ f: 520, f2: 760, type: 'sine', d: 0.09, v: 0.07 }); },
  click: () => tone({ f: 900, f2: 700, type: 'sine', d: 0.05, v: 0.12 }),
  tick: () => tone({ f: 1400, type: 'square', d: 0.03, v: 0.04, lp: 3000 }),
  pop: () => tone({ f: 420, f2: 880, type: 'sine', d: 0.08, v: 0.16 }),
  combo: () => { [0, 4, 7, 12].forEach((s, i) => tone({ f: N(79 + s), type: 'triangle', t: i * 0.055, d: 0.2, v: 0.14 })); },
  done: () => { [72, 76, 79, 84].forEach((n, i) => tone({ f: N(n), type: 'sine', t: i * 0.11, d: 0.5, v: 0.22 })); tone({ f: N(60), type: 'triangle', t: 0.3, d: 0.9, v: 0.12 }); },
  achv: () => { [76, 79, 83, 88, 91].forEach((n, i) => { tone({ f: N(n), type: 'triangle', t: i * 0.09, d: 0.6, v: 0.18 }); tone({ f: N(n + 12), type: 'sine', t: i * 0.09, d: 0.8, v: 0.06 }); }); },
  fail: () => { [64, 60, 57, 52].forEach((n, i) => tone({ f: N(n), type: 'triangle', t: i * 0.14, d: 0.4, v: 0.2, lp: 1200 })); },
  tile: () => tone({ f: 660 + Math.random() * 80, type: 'sine', d: 0.06, v: 0.1 }),
};
export function play(name) {
  if (!S.sfxOn || S.sfxVol <= 0) return;
  try { getCtx(); SOUNDS[name]?.(); } catch (e) { console.warn('[sfx]', e); }
}
export const sfx = { play, names: Object.keys(SOUNDS) };
