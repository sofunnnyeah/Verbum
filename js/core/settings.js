import * as DB from '../db/db.js';
import { emit } from './events.js';

export const DEFAULTS = {
  theme: 'auto', accent: 'indigo', fontScale: 1, reduceMotion: false, motion: 'full',
  // v2
  editorMode: 'simple', tour: { state: 'new', step: 0 }, introSeen: {}, gameIntro: 'always', cardStyle: 'plain', wallet: { gems: 0, claimed: {}, collectibles: [], styles: ['plain'], lastLevel: 0 }, worldSeen: 0, musicSource: 'lib', musicTrack: '', duckMode: 'duck', musicLib: [], smartPause: true, musicCtx: 'auto',
  // обучение
  dailyGoal: 20, newPerDay: 10, maxReviewsPerDay: 200, learnSteps: 10, easyBonus: 1.3, intervalMod: 1, startEase: 2.5,
  typingTolerance: 'typo', ignoreDiacritics: false, requireArticle: false,
  showSyllables: true, syllableDots: false, gamesAffectSrs: true, showTranscription: true,
  sessionLength: 10, defaultDir: 'f', hintsPerQuestion: 2, lives: 0,
  // озвучка
  autoSpeak: 'both', // off | question | answer | both
  ttsRate: 1, ttsPitch: 1, ttsVoices: {}, ttsVariants: {}, preferOwnAudio: true, speakTranslations: false, voiceVol: 1,
  // звук
  sfxOn: true, sfxVol: 0.6, musicOn: false, musicVol: 0.22, musicTheme: 'dawn', duck: true,
  // данные
  aiKey: '', aiModel: 'claude-sonnet-5-5', backupReminderDays: 7, lastBackup: 0,
  speedHigh: 0, records: {},
};

let cur = { ...DEFAULTS };
let loaded = false;
export const settings = () => cur;
export const S = new Proxy({}, { get: (_, k) => cur[k], set: () => { throw new Error('use setSetting'); } });

export async function loadSettings() {
  const row = await DB.get('kv', 'settings');
  const stored = row?.value || {};
  cur = { ...DEFAULTS, ...stored };
  // миграция v1 → v2: старый переключатель «меньше анимации» стал уровнем анимации
  if (stored.motion === undefined) cur.motion = stored.reduceMotion || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'soft' : 'full';
  loaded = true;
  applyAppearance();
  return cur;
}
let saveT;
export function setSetting(key, value) {
  if (typeof key === 'object') Object.assign(cur, key); else cur[key] = value;
  clearTimeout(saveT);
  saveT = setTimeout(() => DB.put('kv', { key: 'settings', value: cur, updatedAt: Date.now() }), 200);
  applyAppearance();
  emit('settings', cur);
}
export async function flushSettings() { clearTimeout(saveT); if (loaded) await DB.put('kv', { key: 'settings', value: cur, updatedAt: Date.now() }); }

export function applyAppearance() {
  const root = document.documentElement;
  let theme = cur.theme;
  if (theme === 'auto') theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  root.dataset.theme = theme;
  if (cur.accent && cur.accent !== 'indigo') root.dataset.accent = cur.accent; else delete root.dataset.accent;
  root.style.setProperty('--fs', cur.fontScale);
  root.dataset.motion = cur.motion || 'full';
  root.dataset.cardstyle = cur.cardStyle || 'plain';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = theme === 'dark' ? '#0b1122' : '#f2f4f9';
}
if (typeof matchMedia !== 'undefined') matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => cur.theme === 'auto' && applyAppearance());
