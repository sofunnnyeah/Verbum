// Блок «Программа курса» и диалог «Проверка качества».
import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { navigate } from '../core/router.js';
import { S } from '../core/settings.js';
import { modal, toast } from '../ui/ui.js';
import { programState, testPlan, recordTest, PASS } from '../domain/program.js';
import { checkCourse, applyFix, SEV } from '../domain/quality.js';
import { startPlan, mixedPlan, itemsFrom, pickWords, buildPool } from '../games/launch.js';
import { displayTerm } from '../domain/languages.js';
import { confetti } from '../ui/fx.js';

const pct = (x) => Math.round(x * 100) + '%';

function studyLesson(course, l) {
  const words = l.usable; if (!words.length) return toast('В уроке пока нет слов с переводом', { type: 'bad' });
  const items = itemsFrom(pickWords(words, Math.max(S.sessionLength, 8)), S.defaultDir);
  startPlan(mixedPlan(items, { title: 'Урок: ' + l.cat.name, pool: buildPool(words), meta: { lesson: { courseId: course.id, key: l.key } } }));
}
function testNote(r, key) {
  const passed = r.test.last >= PASS;
  return h('div.card.flat', { style: `text-align:center;border-color:${passed ? 'var(--good)' : 'var(--warn)'}` },
    h('b', passed ? (key === 'final' ? '🏁 Итоговое повторение пройдено' : '✅ Тест сдан') : 'Тест пока не сдан'),
    h('div.small.muted', `Порог зачёта — ${pct(PASS)}. Лучший результат: ${pct(r.test.best)}. Попыток: ${r.test.attempts}.` + (passed ? '' : ' Повторите слова урока и попробуйте ещё раз — это нормально.')));
}
function startTest(course, key, words, title) {
  const plan = testPlan(words, { title, count: key === 'final' ? 25 : 15, meta: { test: { courseId: course.id, key } } });
  if (!plan) return toast('Для теста нужно хотя бы 4 слова с переводом', { type: 'bad' });
  plan.onFinish = async ({ acc, total }) => { const r = await recordTest(course.id, key, acc, total); if (!r) return null; if (r.first) { try { confetti(60); } catch {} } return testNote(r, key); };
  startPlan(plan);
}

export function programSection(course, redraw) {
  const P = programState(course.id); const q = checkCourse(course.id);
  const head = h('div.head', h('h3', 'Программа курса'),
    h('button.btn.sm', { type: 'button', onclick: () => qualityDialog(course.id, redraw), title: 'Проверка орфографии, форм, дубликатов и неполных карточек' }, icon('shield-check'),
      'Проверка качества', q.sum.error + q.sum.warn ? h('span.badge-n', { style: 'position:static;margin-left:6px' }, q.sum.error + q.sum.warn) : null));
  if (!P.lessons.length) return h('div.section', head, h('div.card.flat.muted', 'Уроки — это категории курса. Создайте категории («Еда», «Семья»…) и разложите слова — появится последовательность уроков с практикой и тестами.'));
  const nx = P.next; let nextCard = null;
  if (nx?.type === 'learn') nextCard = [`Дальше: урок «${nx.lesson.cat.name}»`, `Усвоено ${nx.lesson.learned} из ${nx.lesson.total} слов. Короткая практика закрепит их.`, 'Учить', () => studyLesson(course, nx.lesson)];
  else if (nx?.type === 'test') nextCard = [`Пора проверить себя: «${nx.lesson.cat.name}»`, 'Слова усвоены — тест покажет, держатся ли они в памяти.', 'Пройти тест', () => startTest(course, nx.lesson.key, nx.lesson.usable, 'Тест: ' + nx.lesson.cat.name)];
  else if (nx?.type === 'final') nextCard = ['Итоговое повторение', 'Все уроки пройдены. Проверьте весь курс целиком.', 'Начать', () => startTest(course, 'final', P.lessons.flatMap((l) => l.usable), 'Итоговое повторение: ' + course.name)];
  const rows = P.lessons.map((l) => {
    const t = l.test; const tdot = l.passed ? h('span.chip.good', icon('check'), 'Тест ' + pct(t.best)) : t ? h('span.chip.warn', 'Тест ' + pct(t.best)) : null;
    const open = () => navigate(l.key === '_loose' ? '/course/' + course.id : '/category/' + l.cat.id);
    return h('div.lesson' + (l.passed ? '.done' : ''), { style: `--p:${l.pct}` },
      h('div.lesson-n', l.passed ? icon('check') : String(l.index + 1)),
      h('button.lesson-main', { type: 'button', onclick: open }, h('div.row', h('span', l.cat.emoji || '📁'), h('b', l.cat.name), tdot),
        h('div.lesson-bar', h('i', { style: `width:${Math.round(l.pct * 100)}%` })),
        h('div.tiny.muted', l.total ? `усвоено ${l.learned} из ${l.total}` + (l.incomplete ? ` · без перевода: ${l.incomplete}` : '') : 'нет слов с переводом')),
      h('div.row.lesson-act',
        h('button.btn.sm', { type: 'button', disabled: !l.total, onclick: () => studyLesson(course, l) }, icon('play'), 'Учить'),
        h('button.btn.sm', { type: 'button', disabled: !l.canTest, title: l.canTest ? 'Проверка без подсказок' : 'Нужно хотя бы 4 слова', onclick: () => startTest(course, l.key, l.usable, 'Тест: ' + l.cat.name) }, icon('badge-check'), 'Тест')));
  });
  const fin = P.final;
  return h('div.section', head,
    h('div.card.stack.s.program',
      h('div.row.wrap', { style: 'gap:18px' }, h('div.stat', h('div.n', `${P.done}/${P.lessons.length}`), h('div.l', 'уроков сдано')), h('div.stat', h('div.n', pct(P.pct)), h('div.l', 'усвоено в среднем')), h('div.stat', h('div.n', P.learned + '/' + P.total), h('div.l', 'слов усвоено'))),
      nextCard ? h('div.next-step', h('div.grow', h('b', nextCard[0]), h('div.small.muted', nextCard[1])), h('button.btn.primary', { type: 'button', onclick: nextCard[3] }, icon('play'), nextCard[2])) : null,
      h('div.lessons', rows),
      h('div.lesson.final', h('div.lesson-n', '🏁'), h('div.lesson-main', h('b', 'Итоговое повторение'), h('div.tiny.muted', fin ? `Лучший результат: ${pct(fin.best)} · попыток: ${fin.attempts}` : 'Смесь слов всех уроков, без подсказок')),
        h('button.btn.sm', { type: 'button', disabled: !P.finalReady, onclick: () => startTest(course, 'final', P.lessons.flatMap((l) => l.usable), 'Итоговое повторение: ' + course.name) }, icon('flag'), 'Начать')),
      h('div.tiny.muted', 'Порядок уроков — свободный: ничего не заблокировано. Тест считается сданным при результате от ' + pct(PASS) + '.'))
  );
}

export function qualityDialog(courseId, onDone) {
  const course = D.getCourse(courseId); let filter = 'all';
  const body = h('div.stack');
  const draw = () => {
    const q = checkCourse(courseId); clear(body);
    const list = q.issues.filter((i) => filter === 'all' || i.sev === filter);
    const trim = q.issues.filter((i) => i.fix === 'trim'); const conf = q.issues.filter((i) => i.fix === 'confirm');
    body.append(
      h('div.row.wrap', { style: 'gap:18px' }, h('div.stat', h('div.n', q.score + '%'), h('div.l', 'карточек без замечаний')), h('div.stat', h('div.n', q.sum.error), h('div.l', 'ошибок')), h('div.stat', h('div.n', q.sum.warn), h('div.l', 'сомнений')), h('div.stat', h('div.n', q.sum.info), h('div.l', 'можно улучшить'))),
      h('div.small.muted', 'Приложение не знает «правильных» слов само — оно ищет признаки ошибок: пустые поля, неверные артикли, чужой алфавит, дубликаты, примеры без слова, неподтверждённые ИИ-карточки. Окончательное решение — за вами.'),
      h('div.row.wrap',
        trim.length ? h('button.btn.sm', { type: 'button', onclick: async () => { const n = await applyFix(trim, 'trim'); toast(`Исправлено пробелов: ${n}`, { type: 'good' }); draw(); } }, icon('wand-sparkles'), `Убрать лишние пробелы (${new Set(trim.map((i) => i.wordId)).size})`) : null,
        conf.length ? h('button.btn.sm', { type: 'button', onclick: async () => { const n = await applyFix(conf, 'confirm'); toast(`Подтверждено карточек: ${n}`, { type: 'good' }); draw(); } }, icon('check'), `Подтвердить созданные ИИ (${new Set(conf.map((i) => i.wordId)).size})`) : null),
      h('div.seg', [['all', 'Все ' + q.issues.length], ['error', 'Ошибки'], ['warn', 'Сомнения'], ['info', 'Улучшения']].map(([k, l]) => h('button' + (k === filter ? '.on' : ''), { type: 'button', onclick: () => { filter = k; draw(); } }, l))),
      list.length ? h('div.list', list.slice(0, 150).map((i) => { const w = i.wordId ? D.getWord(i.wordId) : null;
        return h('div.li', h('span.chip' + (i.sev === 'error' ? '.bad' : i.sev === 'warn' ? '.warn' : ''), SEV[i.sev]),
          h('div.grow', h('b', w ? displayTerm(w) : (i.courseOnly ? 'Курс' : 'Урок')), h('div.small.muted', i.msg)),
          w ? h('button.btn.sm', { type: 'button', onclick: () => { document.querySelector('.overlay')?.remove(); navigate('/word/' + w.id); } }, 'Открыть') : null); })) : h('div.empty', { style: 'padding:24px' }, h('div', q.issues.length ? 'В этом разделе замечаний нет' : '✅ Замечаний нет'))
      , list.length > 150 ? h('div.small.muted', `Показаны первые 150 из ${list.length}`) : null);
  };
  draw();
  modal({ title: 'Проверка качества: ' + (course?.name || ''), body, wide: true, actions: [{ label: 'Закрыть', primary: true }], onClose: () => onDone?.() });
}
