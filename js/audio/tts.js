// Озвучка через системные голоса (Web Speech API) с умным выбором лучшего голоса.
import { S } from '../core/settings.js';
import { getLang } from '../domain/languages.js';
import { duck } from './context.js';
import { emit } from '../core/events.js';

const synth = typeof speechSynthesis !== 'undefined' ? speechSynthesis : null;
export const ttsSupported = !!synth && typeof SpeechSynthesisUtterance !== 'undefined';
let voices = [];
let ready = null;

export function initVoices() {
  if (!ttsSupported) return Promise.resolve([]);
  if (ready) return ready;
  ready = new Promise((res) => {
    const load = () => { voices = synth.getVoices(); return voices.length; };
    if (load()) return res(voices);
    synth.addEventListener?.('voiceschanged', () => { load(); res(voices); emit('voices'); });
    setTimeout(() => { load(); res(voices); }, 1500); // Safari/Firefox иногда не присылают событие
  });
  return ready;
}
export const allVoices = () => (ttsSupported ? (voices.length ? voices : (voices = synth.getVoices())) : []);

function score(v, wantLang) {
  const vl = v.lang.replace('_', '-').toLowerCase(), wl = wantLang.toLowerCase();
  let s = 0;
  if (vl === wl) s += 60; else if (vl.split('-')[0] === wl.split('-')[0]) s += 30; else return -1;
  const n = v.name.toLowerCase();
  if (/natural|neural/.test(n)) s += 45;
  if (/premium|enhanced|siri/.test(n)) s += 30;
  if (/google/.test(n)) s += 18;
  if (/online/.test(n)) s += 8;
  if (/compact|espeak|festival/.test(n)) s -= 25;
  if (v.default) s += 2;
  return s;
}
/** Голоса, подходящие под BCP-47 тег, лучшие первыми */
export function voicesForTag(tag) {
  return allVoices().map((v) => ({ v, s: score(v, tag) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.v);
}
export function voicesForLang(code) {
  const l = getLang(code);
  const tags = [l.tts, ...(l.ttsFallback || [])].filter(Boolean);
  const out = []; const seen = new Set();
  for (const t of tags) for (const v of voicesForTag(t)) if (!seen.has(v.voiceURI)) { seen.add(v.voiceURI); out.push(v); }
  return out;
}
/** Выбирает голос для языка: пользовательский выбор → вариант (de-AT…) → лучший */
export function pickVoice(code, variant) {
  const l = getLang(code);
  const chosen = S.ttsVoices?.[code];
  if (chosen) { const v = allVoices().find((x) => x.voiceURI === chosen); if (v) return v; }
  const wantVar = variant || S.ttsVariants?.[code];
  if (wantVar && /^[a-z]{2,3}-[A-Za-z]{2}$/.test(wantVar)) { const vs = voicesForTag(wantVar); if (vs[0]) return vs[0]; }
  const all = voicesForLang(code);
  return all[0] || null;
}
export const hasVoice = (code) => !!pickVoice(code);
export function langTag(code, variant) {
  const l = getLang(code);
  const wantVar = variant || S.ttsVariants?.[code];
  if (wantVar && /^[a-z]{2,3}-[A-Za-z]{2}$/.test(wantVar)) return wantVar;
  const v = pickVoice(code, variant);
  return v?.lang || l.ttsFallback?.[0] || l.tts || code;
}

let current = null;
export function cancelSpeech() { if (ttsSupported) { try { synth.cancel(); } catch {} } current = null; duck(false); }
export const isSpeaking = () => ttsSupported && synth.speaking;

/** Произносит текст. Возвращает Promise, который завершается по окончании. */
export function speak(text, { lang = 'en', variant, rate = 1, pitch, cancel = true } = {}) {
  if (!ttsSupported || !text) return Promise.resolve(false);
  return new Promise((resolve) => {
    if (cancel) { try { synth.cancel(); } catch {} }
    let u; try { u = new SpeechSynthesisUtterance(text); } catch { resolve(false); return; }
    const v = pickVoice(lang, variant);
    if (v) { try { u.voice = v; } catch {} }
    u.lang = v?.lang || langTag(lang, variant);
    u.rate = Math.max(0.3, Math.min(2, (S.ttsRate || 1) * rate));
    u.pitch = pitch ?? S.ttsPitch ?? 1;
    u.volume = Math.max(0, Math.min(1, S.voiceVol ?? 1));
    let done = false;
    const end = (ok) => { if (done) return; done = true; clearTimeout(guard); duck(false); if (current === u) current = null; resolve(ok); };
    u.onstart = () => duck(true);
    u.onend = () => end(true);
    u.onerror = () => end(false);
    const guard = setTimeout(() => end(false), 15000 + text.length * 250);
    current = u;
    // Chrome иногда «залипает» после cancel(): небольшая пауза помогает
    setTimeout(() => { try { synth.speak(u); if (synth.paused) synth.resume(); } catch { end(false); } }, cancel ? 30 : 0);
  });
}
