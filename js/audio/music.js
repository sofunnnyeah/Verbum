// Музыка: (1) библиотека треков — встроенные авторские файлы music/*.mp3 и ваши собственные аудиофайлы;
// (2) запасной вариант — тихая генеративная музыка (пэды + «колокольчики»), работает без файлов и без сети.
import { buses, applyVolumes } from './context.js';
import { S } from '../core/settings.js';
import { on, emit } from '../core/events.js';
import { setSetting } from '../core/settings.js';

const N = (n) => 440 * Math.pow(2, (n - 69) / 12);
export const THEMES = {
  dawn: { name: 'Рассвет', desc: 'Светлые мажорные аккорды', chords: [[60, 64, 67, 71], [55, 59, 62, 66], [57, 60, 64, 67], [53, 57, 60, 64]], scale: [72, 74, 76, 79, 81, 84, 86], chordLen: 9, bell: 0.55, wave: 'sine' },
  forest: { name: 'Лес', desc: 'Тёплая дорийская глубина', chords: [[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 57, 62], [48, 55, 60, 64]], scale: [62, 65, 67, 69, 72, 74, 77], chordLen: 11, bell: 0.35, wave: 'triangle' },
  night: { name: 'Ночь', desc: 'Медленный минор', chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], scale: [69, 72, 74, 76, 79, 81, 84], chordLen: 12, bell: 0.3, wave: 'sine' },
  ocean: { name: 'Океан', desc: 'Лидийские волны, плавно и светло', chords: [[50, 57, 61, 66], [47, 54, 59, 62], [52, 59, 64, 68], [45, 52, 57, 61]], scale: [74, 76, 78, 81, 83, 86], chordLen: 10, bell: 0.5, wave: 'sine' },
  cafe: { name: 'Кафе', desc: 'Мягкие септаккорды, джазовое настроение', chords: [[50, 57, 60, 64], [43, 53, 59, 62], [48, 55, 59, 64], [45, 55, 60, 64]], scale: [62, 64, 65, 67, 69, 72, 74], chordLen: 8, bell: 0.45, wave: 'triangle' },
  space: { name: 'Космос', desc: 'Широкие кварты и медленное мерцание', chords: [[50, 57, 62, 69], [48, 55, 60, 67], [53, 60, 65, 72], [46, 53, 58, 65]], scale: [74, 77, 79, 81, 84, 86], chordLen: 14, bell: 0.4, wave: 'sine' },
  focus: { name: 'Фокус', desc: 'Ровные арпеджио для концентрации', chords: [[53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62], [57, 60, 64, 67]], scale: [65, 67, 69, 72, 74, 76], chordLen: 8, bell: 0.9, wave: 'triangle', arp: true },
};
let timer = null, nextChord = 0, nextBell = 0, chordIdx = 0, playing = false, live = [];

function pad(theme, notes, t0, len) {
  const { ctx, musicBus, reverbSend } = buses(); if (!ctx) return;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.3;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(0.16, t0 + len * 0.35); g.gain.linearRampToValueAtTime(0.0001, t0 + len + 1.5);
  lp.connect(g); g.connect(musicBus); g.connect(reverbSend);
  for (const n of notes) for (const det of [-5, 5]) {
    const o = ctx.createOscillator(); o.type = theme.wave; o.frequency.value = N(n) ; o.detune.value = det;
    const og = ctx.createGain(); og.gain.value = 0.25 / notes.length; o.connect(og); og.connect(lp);
    o.start(t0); o.stop(t0 + len + 1.8); live.push(o);
  }
  // низкая основа
  const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = N(notes[0] - 12); const bg = ctx.createGain(); bg.gain.value = 0.18; b.connect(bg); bg.connect(lp); b.start(t0); b.stop(t0 + len + 1.8); live.push(b);
}
function bell(theme, note, t0, vel = 0.5) {
  const { ctx, musicBus, reverbSend } = buses(); if (!ctx) return;
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.14 * vel, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.2);
  g.connect(musicBus); g.connect(reverbSend);
  [[1, 1], [2.01, 0.3], [3.98, 0.1]].forEach(([m, a]) => { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = N(note) * m; const og = ctx.createGain(); og.gain.value = a; o.connect(og); og.connect(g); o.start(t0); o.stop(t0 + 3.4); live.push(o); });
}
function tick() {
  if (live.length > 240) live = live.slice(-90);
  const { ctx } = buses(); if (!ctx || !playing) return;
  const th = THEMES[S.musicTheme] || THEMES.dawn;
  const now = ctx.currentTime;
  while (nextChord < now + 1.2) {
    const chord = th.chords[chordIdx % th.chords.length];
    pad(th, chord, Math.max(nextChord, now + 0.05), th.chordLen);
    if (th.arp) { for (let i = 0; i < 8; i++) bell(th, chord[i % chord.length] + 12, nextChord + i * (th.chordLen / 8), 0.4); }
    chordIdx++; nextChord += th.chordLen;
  }
  if (!th.arp) while (nextBell < now + 1.2) {
    if (Math.random() < th.bell) bell(th, th.scale[Math.floor(Math.random() * th.scale.length)], Math.max(nextBell, now + 0.05), 0.4 + Math.random() * 0.5);
    nextBell += 1.6 + Math.random() * 3.2;
  }
}
function startGen() {
  if (playing || !S.musicOn) return;
  const { ctx } = buses(); if (!ctx) return;
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  playing = true; chordIdx = 0; nextChord = nextBell = ctx.currentTime + 0.2;
  tick(); timer = setInterval(tick, 400);
}
function stopGen() {
  playing = false; clearInterval(timer); timer = null;
  for (const o of live) { try { o.stop(); } catch {} } live = [];
}


// ================= Плеер =================
// Источник 'lib' — файлы (если не загрузились — автоматически включается генеративная музыка), 'gen' — только генеративная.
import * as D from '../db/data.js';
let audio = null, srcNode = null, current = null, list = [], idx = 0, fileMode = false, autoPaused = false, duckPaused = false, failed = 0;
let manifest = null;

export async function builtinTracks() {
  if (manifest) return manifest;
  try { const r = await fetch('music/tracks.json'); const j = await r.json(); manifest = (j.tracks || []).map((t) => ({ ...t, builtin: true, url: 'music/' + t.file })); } catch { manifest = []; }
  return manifest;
}
export async function userTracks() { return (S.musicLib || []).map((t) => ({ id: t.id, title: t.name, desc: 'Ваш файл', builtin: false, own: true })); }
export async function allTracks() { return [...(await builtinTracks()), ...(await userTracks())]; }
async function urlOf(t) { return t.builtin ? t.url : D.mediaURL(t.id); }

function ensureAudio() {
  if (audio) return audio;
  const { ctx, musicBus } = buses(); audio = new Audio(); audio.preload = 'auto'; audio.crossOrigin = 'anonymous';
  if (ctx && musicBus) { try { srcNode = ctx.createMediaElementSource(audio); srcNode.connect(musicBus); } catch (e) { console.warn('[music]', e.message); } }
  else audio.volume = Math.min(1, S.musicVol / 0.6);
  audio.addEventListener('ended', () => { if (S.musicTrack) { audio.currentTime = 0; audio.play().catch(() => {}); } else next(); });
  audio.addEventListener('error', () => { failed++; if (failed >= 2 || S.musicTrack) { fallback('Не удалось воспроизвести трек — включена генеративная музыка'); } else next(); });
  return audio;
}
function fallback(msg) { stopFile(); fileMode = false; if (S.musicOn) startGen(); if (msg) emit('music-note', msg); }
async function buildList() {
  const all = await allTracks(); if (S.musicTrack) { const t = all.find((x) => x.id === S.musicTrack); return t ? [t] : all; }
  // плейлист: по порядку, начиная с выбранного по времени суток, чтобы каждый запуск звучал немного по-разному
  const start = Math.floor(Date.now() / 3600000) % Math.max(1, all.length); return [...all.slice(start), ...all.slice(0, start)];
}
async function playIdx(i) {
  if (!list.length) return fallback(); idx = (i + list.length) % list.length; current = list[idx];
  const url = await urlOf(current); if (!url) { failed++; return failed > 2 ? fallback() : next(); }
  ensureAudio(); audio.src = url; try { await audio.play(); failed = 0; emit('music-state'); } catch (e) { if (e.name === 'NotAllowedError') { fileMode = true; return; } failed++; failed > 2 ? fallback() : next(); }
}
export const next = () => playIdx(idx + 1);
export const prev = () => playIdx(idx - 1);
function stopFile() { if (audio) { audio.pause(); } autoPaused = duckPaused = false; }

let starting = false;
export async function startMusic() {
  if (!S.musicOn || starting || isPlaying()) return;
  if (S.musicSource === 'gen') return startGen();
  starting = true;
  try {
    fileMode = true; stopGen(); list = await buildList(); if (!list.length) { fileMode = false; return startGen(); }
    const { ctx } = buses(); if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
    failed = 0; await playIdx(0);
  } finally { starting = false; }
}
export function stopMusic() { stopGen(); stopFile(); fileMode = false; current = null; emit('music-state'); }
export function restartMusic() { stopMusic(); if (S.musicOn) startMusic(); }
export const isPlaying = () => playing || (fileMode && !!audio && !audio.paused && !audio.ended);
export const nowPlaying = () => (fileMode ? current : playing ? { title: (THEMES[S.musicTheme] || THEMES.dawn).name, desc: 'Генеративная музыка', gen: true } : null);

/** Своя музыка: файлы сохраняются в медиатеке устройства (работает офлайн). */
export async function addUserTracks(files) {
  const added = []; const lib = [...(S.musicLib || [])];
  for (const f of files) {
    if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)) continue;
    if (f.size > 40 * 1024 * 1024) { emit('music-note', `Файл «${f.name}» слишком большой (больше 40 МБ)`); continue; }
    const id = await D.addMedia(f, { kind: 'music', name: f.name.replace(/\.[^.]+$/, ''), source: 'user-music' }); lib.push({ id, name: f.name.replace(/\.[^.]+$/, '') }); added.push(id);
  }
  if (added.length) setSetting('musicLib', lib); return added.length;
}
export async function removeUserTrack(id) { const lib = (S.musicLib || []).filter((t) => t.id !== id); setSetting('musicLib', lib); if (S.musicTrack === id) setSetting('musicTrack', ''); await D.deleteMedia(id); }
D.addMediaKeeper(() => (S.musicLib || []).map((t) => t.id));

// ---- умные паузы ----
const HARD_MODES = new Set(['listening', 'speak']);
const fade = (to) => { const { ctx, musicBus } = buses(); if (ctx && musicBus) musicBus.gain.setTargetAtTime(to, ctx.currentTime, 0.25); };
function pauseSoft(why) { if (fileMode && audio && !audio.paused) { fade(0); setTimeout(() => { if (why === 'auto' ? autoPaused : duckPaused) audio.pause(); }, 450); return true; } if (playing) { fade(0); return true; } return false; }
function resumeSoft() { if (fileMode && audio && audio.paused && S.musicOn) audio.play().catch(() => {}); applyVolumes(); }
on('task', (t) => {
  if (!S.musicOn || S.smartPause === false) return;
  const hard = t && (HARD_MODES.has(t.mode) || t.kind === 'test' || t.noMusic);
  if (hard && !autoPaused) { autoPaused = true; pauseSoft('auto'); emit('music-note', 'Музыка приглушена на время задания, где нужно слушать'); }
  else if (!hard && autoPaused) { autoPaused = false; resumeSoft(); }
});
on('duck', (active) => {
  if (S.duckMode !== 'pause' || !S.musicOn) return;
  if (active && !duckPaused && !autoPaused) { duckPaused = true; pauseSoft('duck'); } else if (!active && duckPaused) { duckPaused = false; if (!autoPaused) resumeSoft(); }
});

let lastKey = null; const keyOf = () => [S.musicSource, S.musicTrack, S.musicTheme, (S.musicLib || []).length].join('|');
let lastOn = S.musicOn;
on('settings', () => {
  const key = keyOf(); const changed = key !== lastKey; lastKey = key; const wasOn = lastOn; lastOn = S.musicOn;
  if (!S.musicOn) { if (wasOn) stopMusic(); return; }
  if (!wasOn) { startMusic(); return; }
  if (changed) restartMusic();
});
lastKey = keyOf();
// браузеры запускают звук только после жеста пользователя
const arm = () => { if (S.musicOn && !isPlaying() && !autoPaused) startMusic(); };
window.addEventListener('pointerdown', arm, { capture: true }); window.addEventListener('keydown', arm, { capture: true });
document.addEventListener('visibilitychange', () => { const { ctx } = buses(); if (!ctx) return; if (document.hidden) { ctx.suspend?.(); audio?.pause(); } else { ctx.resume?.(); if (fileMode && S.musicOn && !autoPaused && !duckPaused) audio?.play().catch(() => {}); } });
