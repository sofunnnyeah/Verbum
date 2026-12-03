// Общий AudioContext и шины громкости.
import { S } from '../core/settings.js';
import { on, emit } from '../core/events.js';

let ctx = null, master, sfxBus, musicBus, duckGain, reverb, reverbSend;
export function getCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = S.sfxVol; sfxBus.connect(master);
  duckGain = ctx.createGain(); duckGain.gain.value = 1; duckGain.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = S.musicVol; musicBus.connect(duckGain);
  // простая «комната» для музыки
  reverb = ctx.createConvolver(); reverb.buffer = impulse(ctx, 2.6, 2.4);
  reverbSend = ctx.createGain(); reverbSend.gain.value = 0.35; reverbSend.connect(reverb); reverb.connect(musicBus);
  return ctx;
}
function impulse(c, seconds, decay) {
  const len = c.sampleRate * seconds, b = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
  return b;
}
export const buses = () => { getCtx(); return { ctx, sfxBus, musicBus, duckGain, reverbSend }; };
export function unlockAudio() {
  const c = getCtx(); if (c && c.state !== 'running') c.resume().catch(() => {});
}
export function applyVolumes() {
  if (!ctx) return;
  const t = ctx.currentTime;
  sfxBus.gain.setTargetAtTime(S.sfxOn ? S.sfxVol : 0, t, 0.05);
  musicBus.gain.setTargetAtTime(S.musicOn ? S.musicVol : 0, t, 0.3);
}
export function duck(active) {
  emit('duck', active);
  if (!ctx || !S.duck || S.duckMode === 'pause') return;
  duckGain.gain.setTargetAtTime(active ? 0.28 : 1, ctx.currentTime, active ? 0.08 : 0.5);
}
on('settings', applyVolumes);
const first = () => { unlockAudio(); window.removeEventListener('pointerdown', first, true); window.removeEventListener('keydown', first, true); };
window.addEventListener('pointerdown', first, true); window.addEventListener('keydown', first, true);
