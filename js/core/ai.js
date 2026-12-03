// Необязательный ИИ-помощник (нужен ваш ключ Anthropic API в настройках). Без ключа приложение работает полностью.
import { S } from './settings.js';
import { getLang } from '../domain/languages.js';

export const aiEnabled = () => !!(S.aiKey && S.aiKey.trim());
async function ask(prompt, { system = '', max = 1200 } = {}) {
  if (!aiEnabled()) throw new Error('Добавьте ключ API в Настройки → ИИ-помощник');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': S.aiKey.trim(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: S.aiModel || 'claude-sonnet-5-5', max_tokens: max, system, messages: [{ role: 'user', content: prompt }] }),
  });
  if (!r.ok) { let m = 'Ошибка ИИ (' + r.status + ')'; try { const j = await r.json(); m += ': ' + (j.error?.message || ''); } catch {} throw new Error(m); }
  const j = await r.json();
  return (j.content || []).map((c) => c.text || '').join('');
}
function json(text) {
  const m = /\{[\s\S]*\}|\[[\s\S]*\]/.exec(text); if (!m) throw new Error('ИИ вернул неожиданный ответ');
  return JSON.parse(m[0]);
}
const SYS = 'Ты — точный лексикограф и преподаватель языков. Отвечай только запрошенным JSON без пояснений и markdown.';

/** Заполняет карточку слова */
export async function suggestWord({ term, lang, transLang, pos, fieldKeys = [] }) {
  const L = getLang(lang).name, T = getLang(transLang).name;
  const t = await ask(`Слово (${L}): "${term}". Составь карточку для изучающего язык. Переводы — на язык «${T}».
Верни JSON: {"translations":[до 3 вариантов],"pos":"noun|verb|adj|adv|pron|num|prep|conj|interj|phrase|other","transcription":"IPA или пусто","definition":"краткое значение по-русски","examples":[{"text":"пример на ${L}","translation":"перевод на ${T}"}] (2 штуки, простые),"synonyms":[слова на ${L}],"antonyms":[слова на ${L}],"notes":"короткий совет/ловушка","fields":{ключи из списка: ${fieldKeys.join(', ') || 'нет'}}}.${pos ? ' Часть речи: ' + pos + '.' : ''} Для немецких существительных fields.article = der/die/das, fields.plural. Для латинских — genitive, gender (m/f/n), declension, principal (для глаголов), conjugation.`, { system: SYS });
  return json(t);
}
export async function explainWord({ term, lang, transLang }) {
  const L = getLang(lang).name, T = getLang(transLang).name;
  return ask(`Объясни слово «${term}» (${L}) для изучающего язык простым языком (${T}): значение, нюансы употребления, типичные ошибки, 3 коротких примера с переводом. Не больше 150 слов.`, { max: 700 });
}
export async function generateSet({ topic, count, lang, transLang, level }) {
  const L = getLang(lang).name, T = getLang(transLang).name;
  const t = await ask(`Составь тематический набор из ${count} слов на языке «${L}» по теме «${topic}»${level ? ', уровень ' + level : ''}. Переводы на «${T}». Для немецких существительных указывай артикль в term (например "der Hund"). Верни JSON-массив: [{"term":"","translations":["",""],"pos":"noun|verb|adj|adv|phrase|other","example":"предложение на ${L}","exampleTr":"перевод"}].`, { system: SYS, max: 3500 });
  return json(t);
}
export async function makeSentences({ term, lang, transLang, n = 3 }) {
  const L = getLang(lang).name, T = getLang(transLang).name;
  const t = await ask(`Придумай ${n} простых разных предложений со словом «${term}» на «${L}» с переводом на «${T}». JSON: [{"text":"","translation":""}]`, { system: SYS });
  return json(t);
}

/** Каркас курса по теме: уроки со словами. Каждое слово помечено уверенностью модели — пользователь подтверждает в окне проверки. */
export async function generateCourseOutline({ topic, lang, transLang, level, lessons = 4, perLesson = 8 }) {
  const L = getLang(lang).name, T = getLang(transLang).name;
  const t = await ask(`Составь учебный мини-курс «${topic}» на языке «${L}» для говорящих на «${T}»${level ? ', уровень ' + level : ''}: ${lessons} уроков по ${perLesson} слов. Включай ТОЛЬКО слова и формы, в правильности которых ты уверен; не выдумывай слова, артикли, множественные числа и спряжения — если не уверен, оставляй поле пустым и ставь confidence "low". Для немецких существительных пиши артикль в term ("der Hund"), множественное число — в plural только если уверен. Верни JSON: {"description":"1–2 предложения: цель курса","lessons":[{"name":"название урока","emoji":"один эмодзи","words":[{"term":"","translations":["",""],"pos":"noun|verb|adj|adv|phrase|other","plural":"","example":"простое предложение на ${L}","exampleTr":"перевод","confidence":"high|medium|low"}]}]}`, { system: SYS, max: 6000 });
  return json(t);
}
