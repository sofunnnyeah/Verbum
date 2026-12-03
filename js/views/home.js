import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { navigate } from '../core/router.js';
import { S, setSetting } from '../core/settings.js';
import { getSummary } from '../games/meta.js';
import { levelFromXp, xpForLevel, levelTitle } from '../domain/stats.js';
import { countQueues, dirsOf, levelCounts } from '../domain/learning.js';
import { ring, toast, emptyState, bar, confirmDialog } from '../ui/ui.js';
import { courseDialog, wordRow } from './common.js';
import { courseStats, courseCard } from './courses.js';
import { stagger } from '../ui/fx.js';
import { reviewPlan, startPlan, launchGame, mixedPlan, itemsFrom, pickWords, scopeWords } from '../games/launch.js';
import { dayKey, hashStr, nWords, mulberry32, DAY, fmtDate, plural } from '../core/util.js';
import { displayTerm, getLang, termMeta } from '../domain/languages.js';
import { sayWord } from '../audio/speech.js';
import { sylEl } from './common.js';
import { buildBackup, backupFileName, getFolder, folderPermission, writeToFolder } from '../db/backup.js';
import { download } from '../ui/ui.js';

function greeting() { const hr = new Date().getHours(); return hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер'; }

export function homeView() {
  const root = h('div.stack.l');
  const words = D.words();
  if (!D.courses().length) {
    root.append(h('div.card.pad-lg.stack', { style: 'text-align:center;align-items:center;padding:44px 22px' },
      h('div.brand', { style: 'font-size:2.4rem;justify-content:center;padding:0' }, h('span.logo', h('b', 'Ver'), h('b', 'bum'))),
      h('h2', 'Ваши слова. Ваши курсы. Ваши игры.'),
      h('p.muted', { style: 'max-width:50ch' }, 'Создайте курс, добавьте слова с картинками и озвучкой — и учите их в 20 режимах с умным повторением. Всё хранится на вашем устройстве и работает без интернета.'),
      h('div.row.wrap', { style: 'justify-content:center' }, h('button.btn.primary.lg', { onclick: async () => { const c = await courseDialog(); if (c) navigate('/course/' + c.id); } }, icon('plus'), 'Создать курс'),
        h('button.btn.lg', { onclick: async () => { const { topicCourseDialog } = await import('./topicCourse.js'); const c = await topicCourseDialog(); if (c) navigate('/course/' + c.id); } }, icon('sparkles'), 'Курс по теме'),
        h('button.btn.lg', { onclick: async (e) => { e.currentTarget.disabled = true; const { loadDemo } = await import('../domain/demo.js'); const c = await loadDemo(); toast('Демо-курсы добавлены', { type: 'good' }); navigate('/course/' + c.id); } }, icon('sparkles'), 'Попробовать с демо-курсами'))));
    root.append(h('div.grid.c3', [['📚', 'Курсы и категории', 'Любое число курсов, подкатегорий и уроков для любых языков и терминов'], ['🧠', 'Умное повторение', 'SM-2 учитывает ошибки, скорость и подсказки'], ['🎮', '22 режима игр', 'Карточки, сборка из слогов, аудирование, мемори и многое другое']].map(([e, t, d]) => h('div.card', h('div', { style: 'font-size:1.8rem' }, e), h('h3', t), h('p.muted.small', d)))));
    return root;
  }
  const dirs = dirsOf(S.defaultDir); const q = countQueues({ words, progress: D.state.progress, dirs, cfg: S });
  const hero = h('div.card.pad-lg.hero');
  const side = h('div.stack');
  const top = h('div.grid', { style: 'grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:16px' }, hero, side);
  const mq = matchMedia('(max-width:760px)'); if (mq.matches) top.style.gridTemplateColumns = '1fr';
  root.append(h('div', h('h1', greeting() + '!'), h('div.muted', { style: 'margin-top:4px' }, nWords(words.length) + ' в ' + D.courses().length + ' ' + plural(D.courses().length, 'курсе', 'курсах', 'курсах'))), top);

  // герой
  hero.append(h('div.muted', 'Повторение на сегодня'),
    h('div.row.wrap', { style: 'align-items:flex-end;gap:22px' }, h('div.stat', h('div.n', { style: 'font-size:3.4rem' }, q.today), h('div.l', q.today ? `${q.due} на повтор · ${q.newAvail} новых` : 'на сегодня всё повторено')),
      h('div.row.wrap', q.today ? h('button.btn.primary.lg', { onclick: async () => { const { dailyPlan } = await import('../domain/path.js'); const p = (await dailyPlan()) || reviewPlan('today'); if (p) startPlan(p); } }, icon('play'), 'Начать') : h('button.btn.primary.lg', { onclick: () => { const ws = words.filter((w) => w.translations?.length); if (ws.length) startPlan(mixedPlan(itemsFrom(pickWords(ws, S.sessionLength), S.defaultDir))); } }, icon('shuffle'), 'Потренироваться'), h('a.btn.lg', { href: '#/review' }, 'Очереди'))),
    h('div.row.wrap', { style: 'margin-top:14px;gap:8px' }, h('button.btn.soft.sm', { onclick: () => navigate('/games') }, icon('gamepad-2'), 'Все игры'), q.mistakes ? h('button.btn.soft.sm', { onclick: () => { const p = reviewPlan('mistakes'); if (p) startPlan(p); } }, icon('rotate-ccw'), 'Ошибки · ' + q.mistakes) : null, q.difficult ? h('button.btn.soft.sm', { onclick: () => { const p = reviewPlan('difficult'); if (p) startPlan(p); } }, icon('flame'), 'Сложные · ' + q.difficult) : null));
  // цель + серия + уровень (асинхронно)
  const goalBox = h('div.card.row', { style: 'gap:16px' }); const lvlBox = h('div.card.stack.s');
  side.append(goalBox, lvlBox);
  getSummary().then((s) => {
    const done = s.today.n; const goal = S.dailyGoal; const pct = goal ? Math.min(1, done / goal) : 0;
    goalBox.append(ring(pct, { size: 76, stroke: 9, color: pct >= 1 ? 'var(--good)' : 'var(--primary)', label: done + '', sub: 'из ' + goal }),
      h('div.grow', h('b', pct >= 1 ? 'Цель выполнена! 🎉' : 'Дневная цель'), h('div.muted.small', pct >= 1 ? 'Можно заниматься дальше' : `Осталось ответов: ${goal - done}`), h('div.row', { style: 'margin-top:6px;gap:6px;color:#e08a00;font-weight:800' }, icon('flame'), s.streak + ' ' + plural(s.streak, 'день', 'дня', 'дней') + ' подряд')));
    const lv = s.level, from = xpForLevel(lv), to = xpForLevel(lv + 1);
    lvlBox.append(h('div.row.between', h('b', `Уровень ${lv} · ${levelTitle(lv)}`), h('span.muted.small', s.xp + ' / ' + to + ' XP')), bar((s.xp - from) / (to - from)));
    // напоминание о бэкапе
    maybeBackupBanner();
  });
  async function maybeBackupBanner() {
    const days = S.backupReminderDays; if (!days || !words.length) return;
    if (S.lastBackup && Date.now() - S.lastBackup < days * DAY) return;
    if (!S.lastBackup && words.length < 15) return;
    const folder = await getFolder().catch(() => null);
    const banner = h('div.card.row.wrap', { style: 'background:var(--warn-soft);border-color:transparent' }, icon('save'), h('div.grow', { style: 'flex:1 1 220px;min-width:0' }, h('b', 'Пора сделать резервную копию'), h('div.small.muted', S.lastBackup ? 'Последняя копия: ' + fmtDate(S.lastBackup) : 'Копий ещё не было. Данные хранятся только на этом устройстве.')),
      h('button.btn.sm.primary', { onclick: async () => { try { if (folder && (await folderPermission(folder, true)) === 'granted') { await writeToFolder(folder); toast('Копия сохранена в папку', { type: 'good' }); } else { const b = await buildBackup(); download(b, backupFileName()); setSetting('lastBackup', Date.now()); toast('Файл копии скачан', { type: 'good' }); } banner.remove(); } catch (e) { toast(e.message, { type: 'bad' }); } } }, 'Сохранить копию'),
      h('button.btn.sm.ghost', { onclick: () => { setSetting('lastBackup', Date.now() - (days - 2) * DAY); banner.remove(); } }, 'Позже'));
    root.insertBefore(banner, root.children[1]);
  }

  // быстрые действия
  root.append(h('div.grid.auto-s', [['plus', 'Новое слово', () => navigate('/word/new?course=' + (S.lastCourse && D.getCourse(S.lastCourse) ? S.lastCourse : D.courses()[0].id))], ['list', 'Добавить списком', () => navigate('/bulk')], ['list-checks', 'Мои тренировки', () => navigate('/workouts')], ['chart-column', 'Статистика', () => navigate('/stats')]].map(([ic, l, fn]) => h('button.btn.lg', { style: 'justify-content:flex-start;padding:16px', onclick: fn }, icon(ic), l))));

  // курсы
  const cs = D.courses();
  root.append(h('div.section', { style: 'margin-top:0' }, h('div.head', h('h3', 'Продолжить'), h('a.small', { href: '#/courses' }, 'Все курсы')),
    stagger(h('div.grid.auto', cs.slice(0, 4).map((c) => courseCard(c))))));

  // слово дня
  const eligible = words.filter((w) => w.translations?.length);
  if (eligible.length) {
    const rnd = mulberry32(hashStr(dayKey())); const wod = eligible[Math.floor(rnd() * eligible.length)];
    const card = h('div.card.stack.s', h('div.muted.small', 'Слово дня'), h('div.row.wrap', { style: 'gap:12px' }, h('div.q-word.sm', displayTerm(wod)), h('button.btn.icon.sm.ghost', { onclick: () => sayWord(wod), 'aria-label': 'Озвучить' }, icon('volume-2'))), wod.syllables ? sylEl(wod, { dots: S.syllableDots }) : null, h('div.word-font', { style: 'font-size:1.1rem' }, wod.translations.join(', ')), h('div.faint.small', termMeta(wod)), wod.examples?.[0] ? h('div.muted.small', '«' + wod.examples[0].text + '»') : null);
    const recent = words.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 5);
    root.append(h('div.grid.c2', { style: 'align-items:start' }, card, h('div', h('div.head', { style: 'margin-bottom:8px;font-weight:800' }, 'Недавно добавленные'), h('div.list', recent.map((w) => wordRow(w, { showCourse: false }))))));
  }
  return root;
}
