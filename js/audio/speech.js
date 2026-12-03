// Высокоуровневая озвучка слов/предложений: свои записи → озвучка системным голосом.
import { S } from '../core/settings.js';
import * as D from '../db/data.js';
import { speak, cancelSpeech, ttsSupported } from './tts.js';
import { speakTextFor, getLang } from '../domain/languages.js';
import { duck } from './context.js';
import { sleep } from '../core/util.js';

let audioEl = null;
export function stopAll() { cancelSpeech(); if (audioEl) { audioEl.pause(); audioEl = null; duck(false); } }

export async function playMedia(mediaId, rate = 1) {
  const url = await D.mediaURL(mediaId); if (!url) return false;
  stopAll();
  return new Promise((res) => {
    const a = new Audio(url); audioEl = a; a.volume = Math.min(1, S.voiceVol ?? 1); a.playbackRate = rate;
    a.onplay = () => duck(true);
    a.onended = () => { duck(false); res(true); };
    a.onerror = () => { duck(false); res(false); };
    a.play().catch(() => { duck(false); res(false); });
  });
}

function variantOf(w) {
  const v = w?.fields?.variety;
  return v || undefined; // «classical» / «ecclesiastical» не являются BCP-47 → tts.js проигнорирует
}

/** Озвучить слово. opts: {rate, forceTTS, slow} */
export async function sayWord(w, opts = {}) {
  if (!w) return false;
  const rate = (opts.slow ? 0.65 : 1) * (opts.rate || 1);
  if (!opts.forceTTS && S.preferOwnAudio && w.audio?.length) {
    const ok = await playMedia(w.audio[0].id, opts.slow ? 0.75 : 1);
    if (ok) return true;
  }
  return speak(speakTextFor(w), { lang: w.lang, variant: variantOf(w), rate });
}
export function sayText(text, lang, opts = {}) { return speak(text, { lang, rate: opts.slow ? 0.65 : 1, variant: opts.variant }); }
export function sayTranslation(w, opts = {}) { return w.translations?.[0] ? speak(w.translations[0], { lang: w.transLang, rate: opts.slow ? 0.65 : 1 }) : Promise.resolve(false); }

/** Слог за слогом с подсветкой: onPart(i) вызывается перед каждым слогом */
export async function saySyllables(parts, lang, { onPart, gap = 260, rate = 0.7, token } = {}) {
  for (let i = 0; i < parts.length; i++) {
    if (token?.cancelled) break;
    onPart?.(i);
    await speak(parts[i].trim(), { lang, rate, cancel: i === 0 });
    await sleep(gap);
  }
  onPart?.(-1);
}
export const canSpeak = ttsSupported;
export const langHasVoice = (code) => getLang(code) && ttsSupported;
