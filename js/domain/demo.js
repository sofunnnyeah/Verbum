// Демонстрационные курсы — чтобы сразу попробовать все режимы.
import * as D from '../db/data.js';
import { parseBulk } from './parser.js';
import { syllabify, sylString } from './syllables.js';

const DE = {
  'Еда': ['der Apfel, ¨ = яблоко', 'das Brot, -e = хлеб', 'die Milch = молоко', 'das Wasser = вода', 'der Käse = сыр', 'die Schokolade, -n = шоколад', 'die Kartoffel, -n = картофель', 'der Fisch, -e = рыба', 'das Ei, -er = яйцо', 'die Banane, -n = банан'],
  'Животные': ['der Hund, -e = собака, пёс', 'die Katze, -n = кошка', 'das Pferd, -e = лошадь', 'der Vogel, ¨ = птица', 'die Maus, ¨e = мышь', 'die Kuh, ¨e = корова', 'der Elefant, -en = слон'],
  'Дом': ['das Haus, ¨er = дом', 'die Tür, -en = дверь', 'das Fenster, - = окно', 'der Tisch, -e = стол', 'der Stuhl, ¨e = стул', 'die Küche, -n = кухня', 'das Bett, -en = кровать'],
  'Глаголы': ['gehen = идти, ходить', 'essen = есть, кушать', 'trinken = пить', 'schlafen = спать', 'lernen = учить, учиться', 'sprechen = говорить'],
  'Выражения': ['Guten Morgen = Доброе утро', "Wie geht's? = Как дела?", 'Danke schön = Большое спасибо', 'Entschuldigung = Извините', 'Ich verstehe nicht = Я не понимаю'],
};
const DE_EMOJI = { 'Еда': '🍎', 'Животные': '🐶', 'Дом': '🏠', 'Глаголы': '🏃', 'Выражения': '💬' };
const DE_EX = {
  Hund: ['Der Hund läuft im Park.', 'Собака бежит по парку.'], Katze: ['Die Katze schläft auf dem Sofa.', 'Кошка спит на диване.'], Apfel: ['Ich esse einen Apfel.', 'Я ем яблоко.'], Haus: ['Das Haus ist sehr groß.', 'Дом очень большой.'], Wasser: ['Ich trinke kaltes Wasser.', 'Я пью холодную воду.'], Brot: ['Das Brot ist ganz frisch.', 'Хлеб совсем свежий.'], gehen: ['Wir gehen nach Hause.', 'Мы идём домой.'], Tisch: ['Der Tisch ist aus Holz.', 'Стол сделан из дерева.'], Milch: ['Die Milch steht im Kühlschrank.', 'Молоко стоит в холодильнике.'], Pferd: ['Das Pferd ist sehr schnell.', 'Лошадь очень быстрая.'],
};
const DE_VERBS = { gehen: { vPres3: 'geht', vPret: 'ging', vPart2: 'gegangen', vAux: 'sein' }, essen: { vPres3: 'isst', vPret: 'aß', vPart2: 'gegessen', vAux: 'haben' }, trinken: { vPres3: 'trinkt', vPret: 'trank', vPart2: 'getrunken', vAux: 'haben' }, schlafen: { vPres3: 'schläft', vPret: 'schlief', vPart2: 'geschlafen', vAux: 'haben' }, lernen: { vPres3: 'lernt', vPret: 'lernte', vPart2: 'gelernt', vAux: 'haben' }, sprechen: { vPres3: 'spricht', vPret: 'sprach', vPart2: 'gesprochen', vAux: 'haben' } };

const LA = ['rosa, rosae f. = роза', 'amicus, amici m. = друг', 'aqua, aquae f. = вода', 'terra, terrae f. = земля', 'dominus, domini m. = господин', 'puer, pueri m. = мальчик', 'rex, regis m. = царь', 'amo, amare, amavi, amatum = любить', 'video, videre, vidi, visum = видеть', 'audio, audire, audivi, auditum = слышать', 'bonus, bona, bonum = хороший', 'magnus, magna, magnum = большой'];
const LA_DECL = { rosa: '1', amicus: '2', aqua: '1', terra: '1', dominus: '2', puer: '2', rex: '3' }; const LA_CONJ = { amo: '1', video: '2', audio: '4' };

const EN = ['apple = яблоко', 'dog = собака', 'beautiful = красивый', 'to go = идти, ехать', 'to eat = есть', 'water = вода', 'book = книга', 'to buy = покупать', 'mouse, mice = мышь', 'chocolate = шоколад'];
const EN_V = { 'to go': { vPast: 'went', vPart2: 'gone' }, 'to eat': { vPast: 'ate', vPart2: 'eaten' }, 'to buy': { vPast: 'bought', vPart2: 'bought' } };
const UK = ['собака = der Hund', 'кішка = die Katze', 'хліб = das Brot', 'вода = das Wasser', 'книга = das Buch', 'школа = die Schule'];

async function make(course, lines, lang, catName, catMap) {
  const parsed = parseBulk(lines.join('\n'), { lang });
  const out = [];
  for (const e of parsed.entries) {
    const w = D.newWord({ courseId: course.id, categoryId: catName ? catMap[catName] : null, lang: course.learnLang, transLang: course.transLang, term: e.term, translations: e.translations, pos: e.pos, fields: e.fields, tags: e.tags });
    w.syllables = sylString(await syllabify(w.term, w.lang)); out.push(w);
  }
  return out;
}

export async function loadDemo() {
  const now = Date.now(); const all = [];
  // Немецкий
  const de = await D.saveCourse(D.newCourse({ name: 'Немецкий для начинающих', emoji: '🇩🇪', color: '#e08a00', learnLang: 'de', transLang: 'ru', description: 'Первые 35 слов с артиклями и формами глаголов' }));
  const catMap = {}; let order = 0;
  for (const name of Object.keys(DE)) { const c = await D.saveCategory(D.newCategory({ courseId: de.id, name, emoji: DE_EMOJI[name], order: order++ })); catMap[name] = c.id; }
  for (const [name, lines] of Object.entries(DE)) {
    const ws = await make(de, lines, 'de', name, catMap);
    for (const w of ws) { if (DE_EX[w.term]) w.examples = [{ text: DE_EX[w.term][0], translation: DE_EX[w.term][1] }]; if (DE_VERBS[w.term]) { w.pos = 'verb'; Object.assign(w.fields, DE_VERBS[w.term]); } if (name === 'Выражения') w.pos = 'phrase'; }
    all.push(...ws);
  }
  // Латынь
  const la = await D.saveCourse(D.newCourse({ name: 'Латынь: основы', emoji: '🏛️', color: '#8b5cf6', learnLang: 'la', transLang: 'ru', description: 'Существительные, глаголы и прилагательные с формами' }));
  const lw = await make(la, LA, 'la', null, {});
  for (const w of lw) { if (LA_DECL[w.term]) w.fields.declension = LA_DECL[w.term]; if (LA_CONJ[w.term]) w.fields.conjugation = LA_CONJ[w.term]; w.fields.variety = 'classical'; }
  all.push(...lw);
  // Английский
  const en = await D.saveCourse(D.newCourse({ name: 'English basics', emoji: '🇬🇧', color: '#4153e8', learnLang: 'en', transLang: 'ru' }));
  const ew = await make(en, EN, 'en', null, {});
  for (const w of ew) { if (EN_V[w.term]) Object.assign(w.fields, EN_V[w.term]); }
  all.push(...ew);
  // Украинский → немецкий
  const uk = await D.saveCourse(D.newCourse({ name: 'Українська → Deutsch', emoji: '🇺🇦', color: '#0f9bbf', learnLang: 'uk', transLang: 'de', description: 'Пример направления «украинский → немецкий»' }));
  all.push(...(await make(uk, UK, 'uk', null, {})));
  await D.saveWords(all);
  return de;
}
