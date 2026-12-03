// Проверка качества материала. Ничего не «исправляет» молча: показывает проблемы, а безопасные правки (пробелы) применяются по кнопке.
import * as D from '../db/data.js';
import { fold } from './text.js';

export const SEV = { error: 'Ошибка', warn: 'Сомнение', info: 'Можно улучшить' };
const CYR = /[Ѐ-ӿ]/g, LAT = /[A-Za-zÀ-ɏ]/g;
const SCRIPT = { ru: 'cyr', uk: 'cyr', be: 'cyr', bg: 'cyr', sr: 'cyr', de: 'lat', en: 'lat', la: 'lat', fr: 'lat', es: 'lat', it: 'lat', pt: 'lat', pl: 'lat', nl: 'lat', cs: 'lat', sv: 'lat', tr: 'lat' };
const count = (s, re) => (String(s).match(re) || []).length;
function scriptShare(s) { const c = count(s, CYR), l = count(s, LAT); const t = c + l; return t ? { cyr: c / t, lat: l / t } : null; }
const wrongScript = (text, lang) => { const need = SCRIPT[lang]; if (!need) return false; const sh = scriptShare(text); if (!sh) return false; return sh[need] < 0.3; };
const norm = (s) => fold(String(s || '').replace(/^(der|die|das|the|to|a|an)\s+/i, ''), {}).trim();
const stem = (t) => { const f = fold(String(t || '').replace(/^(der|die|das|the|to|a|an)\s+/i, '').split(/[,(]/)[0], {}).trim(); return f.length > 5 ? f.slice(0, f.length - 2) : f.length > 3 ? f.slice(0, f.length - 1) : f; };

/** Проверка одной карточки. ctx.course даёт уровень, ctx.dups — карту повторов. */
export function checkWord(w, ctx = {}) {
  const out = []; const add = (code, sev, msg, extra = {}) => out.push({ code, sev, msg, wordId: w.id, ...extra });
  const term = String(w.term || ''); const trs = (w.translations || []).filter((t) => String(t).trim());
  if (!term.trim()) add('empty-term', 'error', 'Пустое слово');
  if (!trs.length) add('no-translation', 'error', 'Нет перевода — слово не попадёт в игры');
  if (term !== term.trim() || /\s{2,}/.test(term) || (w.translations || []).some((t) => t !== String(t).trim() || /\s{2,}/.test(t))) add('spaces', 'warn', 'Лишние пробелы в слове или переводе', { fix: 'trim' });
  if (term.trim() && trs.some((t) => fold(t, {}) === fold(term, {})) && !/^\d+$/.test(term.trim())) add('same', 'warn', 'Перевод совпадает со словом (если это не имя или заимствование — проверьте)');
  if (term.trim() && wrongScript(term, w.lang)) add('script-term', 'warn', 'Алфавит слова не похож на язык карточки — возможно, выбран не тот язык');
  if (trs.some((t) => wrongScript(t, w.transLang))) add('script-tr', 'warn', 'Алфавит перевода не похож на язык перевода — проверьте перевод');
  if (/[<>{}\[\]|\\_=]/.test(term.replace(/\[[^\]]*\]/g, ''))) add('chars', 'info', 'В слове странные символы (<>{}[]|\\_=) — возможно, ошибка импорта');
  const f = w.fields || {};
  if (w.lang === 'de') {
    if (f.article && !['der', 'die', 'das'].includes(String(f.article).toLowerCase())) add('article-invalid', 'error', `Неверный артикль «${f.article}» (допустимо: der, die, das)`);
    if (w.pos === 'noun' && !f.article) add('article-missing', 'warn', 'У немецкого существительного нет артикля');
    if (w.pos === 'noun' && f.article && !f.plural) add('plural-missing', 'info', 'Не указано множественное число (если слово его не имеет — просто пропустите)');
    if (w.pos === 'noun' && term && term[0] !== term[0].toUpperCase() && !f.article) add('capital', 'warn', 'Немецкие существительные пишутся с большой буквы');
    if (w.pos === 'verb' && !f.vPart2) add('verb-forms', 'info', 'Не указаны формы глагола (Partizip II и др.)');
  }
  if (w.lang === 'la' && w.pos === 'noun' && !f.gender && !/\b[mfn]\.?\s*$/.test(term)) add('la-gender', 'info', 'У латинского существительного не указан род');
  if (w.lang === 'en' && w.pos === 'verb' && !f.vPast) add('verb-forms', 'info', 'Не указаны формы глагола (past, participle)');
  // примеры
  const ex = w.examples || [];
  if (!ex.length) add('no-example', 'info', 'Нет примера в предложении');
  else {
    const st = stem(term);
    ex.forEach((e, i) => {
      if (!String(e.text || '').trim()) add('example-empty', 'warn', `Пример ${i + 1} пустой`);
      else if (st && st.length >= 3 && !fold(e.text, {}).includes(st)) add('example-mismatch', 'warn', `Пример ${i + 1} не содержит слово «${term.split(/[,(]/)[0].trim()}» (возможно, в другой форме — проверьте)`);
      if (String(e.text || '').trim() && !String(e.translation || '').trim()) add('example-no-tr', 'info', `У примера ${i + 1} нет перевода`);
    });
    const texts = ex.map((e) => fold(e.text || '', {})).filter(Boolean); if (new Set(texts).size < texts.length) add('example-dup', 'warn', 'Повторяющиеся примеры');
  }
  // уровень
  if (ctx.level && /^(A1|A2)$/.test(ctx.level) && term.trim().split(/\s+/).length > 5) add('too-long', 'info', `Длинная фраза для уровня ${ctx.level}`);
  // дубликаты
  const key = `${w.lang}|${norm(term)}`;
  const same = ctx.dups?.get(key) || [];
  if (same.length > 1) {
    const inCourse = same.filter((x) => x.courseId === w.courseId);
    if (inCourse.length > 1) add('dup-course', 'warn', 'Такое слово уже есть в этом курсе', { others: inCourse.filter((x) => x.id !== w.id).map((x) => x.id) });
    else add('dup-other', 'info', 'Такое слово есть в другом курсе', { others: same.filter((x) => x.id !== w.id).map((x) => x.id) });
  }
  // неполные / неподтверждённые
  if (!w.categoryId && ctx.hasCats) add('no-category', 'info', 'Слово не отнесено к категории (урок)');
  if (w.meta?.verified === false) add('unverified', 'warn', `Создано ${w.meta.source === 'ai' ? 'ИИ' : 'автоматически'} и не подтверждено вами${w.meta.confidence ? ` (уверенность: ${w.meta.confidence})` : ''}`, { fix: 'confirm' });
  return out;
}

export function dupMap(words) {
  const m = new Map();
  for (const w of words) { const k = `${w.lang}|${norm(w.term)}`; if (!norm(w.term)) continue; (m.get(k) || m.set(k, []).get(k)).push(w); }
  return m;
}

export function checkCourse(courseId) {
  const course = D.getCourse(courseId); const words = D.wordsOfCourse(courseId);
  const dups = dupMap(D.words().filter((w) => w.lang === course?.learnLang || w.courseId === courseId));
  const hasCats = D.categoriesOf(courseId).length > 0;
  const issues = []; const level = course?.level;
  for (const w of words) issues.push(...checkWord(w, { dups, hasCats, level }));
  // уровень курса: структура
  const cats = D.childrenOf(courseId, null);
  for (const c of cats) { const n = D.wordsOfCategory(c.id, true).length; if (n === 0) issues.push({ code: 'empty-lesson', sev: 'info', msg: `Урок «${c.name}» пуст`, catId: c.id }); else if (n < 4) issues.push({ code: 'small-lesson', sev: 'info', msg: `В уроке «${c.name}» только ${n} сл. — для теста нужно хотя бы 4`, catId: c.id }); }
  if (course && !String(course.description || '').trim()) issues.push({ code: 'no-description', sev: 'info', msg: 'У курса нет описания (цель, для кого)', courseOnly: true });
  const sum = { error: 0, warn: 0, info: 0 }; issues.forEach((i) => sum[i.sev]++);
  const byCode = {}; issues.forEach((i) => { (byCode[i.code] ||= []).push(i); });
  const badWords = new Set(issues.filter((i) => i.wordId && i.sev !== 'info').map((i) => i.wordId));
  const score = words.length ? Math.round((1 - badWords.size / words.length) * 100) : 100;
  return { issues, sum, byCode, words: words.length, score };
}

/** Безопасные автоправки: убрать лишние пробелы; подтвердить слова, созданные ИИ */
export async function applyFix(issues, kind) {
  const ids = [...new Set(issues.filter((i) => i.fix === kind && i.wordId).map((i) => i.wordId))]; const out = [];
  for (const id of ids) {
    const w = D.getWord(id); if (!w) continue;
    if (kind === 'trim') { w.term = w.term.trim().replace(/\s{2,}/g, ' '); w.translations = (w.translations || []).map((t) => String(t).trim().replace(/\s{2,}/g, ' ')).filter(Boolean); }
    if (kind === 'confirm') w.meta = { ...(w.meta || {}), verified: true, confirmedAt: Date.now() };
    out.push(w);
  }
  if (out.length) await D.saveWords(out); return out.length;
}
