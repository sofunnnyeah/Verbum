// «Языковой профиль»: 9 навыков, посчитанных по журналу ответов (не по ощущениям).
// Принципы: недавние ответы весят больше; ответ с подсказкой — «наполовину»; на малой выборке числа показываем, но без выводов.
const DAY = 86400000;

export const SKILLS = [
  { key: 'recognition', name: 'Узнавание', icon: 'eye', desc: 'Выбрать верный перевод среди вариантов', modes: ['quiz', 'spot', 'odd', 'match', 'memory', 'sort'], train: ['quiz', 'match', 'memory'] },
  { key: 'recall', name: 'Вспоминание', icon: 'brain', desc: 'Вспомнить слово без подсказок-вариантов', modes: ['reveal', 'cards'], train: ['reveal', 'cards'] },
  { key: 'writing', name: 'Письмо', icon: 'pencil', desc: 'Написать слово без ошибок', modes: ['typing', 'letters', 'missing', 'wordsearch', 'syllables'], train: ['typing', 'letters', 'missing'] },
  { key: 'listening', name: 'Аудирование', icon: 'headphones', desc: 'Понять слово на слух', modes: ['listening'], train: ['listening'] },
  { key: 'pronunciation', name: 'Произношение', icon: 'mic', desc: 'Сказать слово вслух', modes: ['speak'], train: ['speak'] },
  { key: 'sentence', name: 'Слово в предложении', icon: 'text-cursor-input', desc: 'Использовать слово в контексте', modes: ['cloze', 'sentence'], train: ['cloze', 'sentence'] },
  { key: 'grammar', name: 'Грамматика', icon: 'spell-check', desc: 'Артикли, формы, склонения', modes: ['grammar'], train: ['grammar'] },
  { key: 'image', name: 'Образная память', icon: 'image', desc: 'Связь слова с картинкой', modes: ['picture'], train: ['picture'] },
  { key: 'speed', name: 'Скорость', icon: 'zap', desc: 'Отвечать быстро и верно', modes: ['speed'], train: ['speed'] },
];
const MODE2SKILL = {}; SKILLS.forEach((s) => s.modes.forEach((m) => { MODE2SKILL[m] = s.key; }));
export const skillOfMode = (m) => MODE2SKILL[m] || null;

// пороги достоверности (взвешенное число ответов и число разных дней)
export const RELIABILITY = { few: 10, ok: 30, days: 3 };
export function reliabilityOf(n, days) {
  if (n < RELIABILITY.few) return { key: 'low', label: 'мало данных', rank: 0 };
  if (n < RELIABILITY.ok || days < RELIABILITY.days) return { key: 'mid', label: 'предварительно', rank: 1 };
  return { key: 'high', label: 'надёжно', rank: 2 };
}

const credit = (r) => (r.correct ? (r.hints > 0 ? 0.5 : 1) : 0);
const weight = (r, now) => Math.pow(0.5, Math.max(0, now - r.ts) / (30 * DAY)); // полураспад 30 дней

/**
 * @param reviews  журнал [{ts, mode, correct, ms, hints, wordId, courseId}]
 * @param opts     {now, slowMs: id→мс для расчёта скорости, filter(r)}
 */
export function computeSkills(reviews, { now = Date.now(), slowOf = () => 6000, filter } = {}) {
  const acc = {}; SKILLS.forEach((s) => { acc[s.key] = { w: 0, c: 0, n: 0, days: new Set(), last: 0, recent: { n: 0, c: 0 }, prior: { n: 0, c: 0 } }; });
  let fastOk = 0, okAll = 0, fastW = 0;
  for (const r of reviews) {
    if (filter && !filter(r)) continue;
    const key = skillOfMode(r.mode);
    const age = now - r.ts;
    const add = (k) => {
      const a = acc[k]; const w = weight(r, now); const c = k === 'speed' && r.mode !== 'speed' ? (r.correct && r.ms > 0 && r.ms <= slowOf(r.mode) * 0.6 ? 1 : 0) : credit(r);
      a.w += w; a.c += w * c; a.n++; a.days.add(Math.floor(r.ts / DAY)); a.last = Math.max(a.last, r.ts);
      if (age <= 14 * DAY) { a.recent.n++; a.recent.c += c; } else if (age <= 28 * DAY) { a.prior.n++; a.prior.c += c; }
    };
    if (key) add(key);
    // скорость считаем и по обычным режимам: верный ответ быстрее 60% «медленного» порога режима
    if (key !== 'speed' && r.ms > 0 && ['quiz', 'typing', 'listening', 'cloze', 'letters', 'missing', 'picture', 'grammar', 'spot', 'odd'].includes(r.mode)) add('speed');
  }
  return SKILLS.map((s) => {
    const a = acc[s.key]; const n = a.n; const days = a.days.size;
    const score = a.w > 0 ? a.c / a.w : null;
    const rel = reliabilityOf(n, days);
    let trend = null;
    if (a.recent.n >= 8 && a.prior.n >= 8) { const d = a.recent.c / a.recent.n - a.prior.c / a.prior.n; trend = Math.abs(d) < 0.05 ? 0 : d > 0 ? 1 : -1; trend = { dir: trend, delta: d }; }
    return { ...s, n, days, score, rel, trend, last: a.last || null };
  });
}

/** Точность по неделям — для графика истории */
export function weeklyHistory(reviews, { now = Date.now(), weeks = 12, filter } = {}) {
  const out = Array.from({ length: weeks }, (_, i) => ({ i, from: now - (weeks - i) * 7 * DAY, to: now - (weeks - i - 1) * 7 * DAY, n: 0, c: 0 }));
  for (const r of reviews) { if (filter && !filter(r)) continue; const k = Math.floor((r.ts - (now - weeks * 7 * DAY)) / (7 * DAY)); if (k >= 0 && k < weeks) { out[k].n++; out[k].c += r.correct ? 1 : 0; } }
  return out.map((o) => ({ ...o, acc: o.n >= 5 ? o.c / o.n : null }));
}

/** Удержание: как часто слово вспоминают после паузы не меньше minDays (отложенная проверка) */
export function delayedRetention(reviews, { minDays = 7, now = Date.now(), filter } = {}) {
  const last = new Map(); let n = 0, ok = 0;
  for (const r of [...reviews].sort((a, b) => a.ts - b.ts)) {
    if (filter && !filter(r)) continue;
    const k = r.wordId + '|' + r.dir; const prev = last.get(k);
    if (prev !== undefined && r.ts - prev >= minDays * DAY) { n++; if (r.correct && !(r.hints > 0)) ok++; }
    last.set(k, r.ts);
  }
  return { n, ok, rate: n ? ok / n : null, rel: reliabilityOf(n, 99) };
}

/** Рекомендации — только при достаточных данных */
export function recommend(skills, nameOf = (id) => id) {
  const enough = skills.filter((s) => s.score !== null && s.rel.rank >= 1);
  const out = [];
  const total = skills.reduce((s, x) => s + x.n, 0);
  if (total < 20) return { items: [], note: `Пока слишком мало ответов (${total}) для выводов. Нужно хотя бы 20 — рекомендации появятся сами.` };
  if (enough.length < 2) return { items: [], note: 'Рекомендации появятся, когда будет достаточно ответов минимум в двух навыках — попробуйте разные игры.' };
  const weak = [...enough].sort((a, b) => a.score - b.score)[0];
  if (weak.score < 0.75) out.push({ type: 'weak', skill: weak, text: `Слабее всего сейчас «${weak.name}» — ${Math.round(weak.score * 100)}% (${weak.n} ответов, ${weak.rel.label}). Попробуйте: ${weak.train.map(nameOf).join(', ')}.` });
  const declining = enough.filter((s) => s.trend?.dir < 0).sort((a, b) => a.trend.delta - b.trend.delta)[0];
  if (declining && declining !== weak) out.push({ type: 'decline', skill: declining, text: `«${declining.name}» за две недели просело на ${Math.round(Math.abs(declining.trend.delta) * 100)} п.п. — стоит вернуться к этому.` });
  const untouched = skills.filter((s) => s.n === 0 && !['pronunciation'].includes(s.key));
  if (untouched.length) out.push({ type: 'untried', skill: untouched[0], text: `Вы ещё не пробовали «${untouched[0].name}» — ${untouched[0].desc.toLowerCase()}. Это откроет новую сторону знания слов.` });
  const strong = [...enough].sort((a, b) => b.score - a.score)[0];
  if (strong && strong.score >= 0.9 && strong.rel.rank === 2) out.push({ type: 'strong', skill: strong, text: `«${strong.name}» у вас на ${Math.round(strong.score * 100)}% — можно усложнять: меньше подсказок, больше скорости.` });
  if (!out.length) out.push({ type: 'ok', text: 'Навыки развиты ровно, тревожных сигналов нет. Продолжайте в том же духе.' });
  return { items: out.slice(0, 3), note: null };
}
