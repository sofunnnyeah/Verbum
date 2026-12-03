// Интерактивный тур: подсвечивает реальные элементы, ведёт по разделам, можно пропустить и вернуться позже.
// Состояние хранится в настройках: S.tour = { state: 'new'|'active'|'paused'|'done'|'skipped', step }
import { h, icon } from '../core/dom.js';
import { S, setSetting } from '../core/settings.js';
import * as D from '../db/data.js';
import { navigate, currentPath } from '../core/router.js';
import { on } from '../core/events.js';
import { toast } from '../ui/ui.js';

const isMobile = () => matchMedia('(max-width: 860px)').matches;
const firstCourseId = () => D.courses()[0]?.id;

export const STEPS = [
  { id: 'welcome', title: 'Добро пожаловать в Verbum', text: 'Это личный тренажёр слов: курсы, карточки, игры и статистика. Тур займёт около двух минут. Его можно пропустить в любой момент и вернуться к нему в Настройках.' },
  { id: 'nav', route: '/', target: () => (isMobile() ? '.tabbar' : '.nav'), title: 'Разделы приложения', text: 'Главная — что делать сегодня. Курсы — ваши программы. Повторение — слова, которые пора освежить. Игры — 20+ способов тренировки. Остальное — в «Ещё» или в боковом меню.' },
  { id: 'courses', route: '/courses', target: '.main .page-head .btn.primary', title: 'Курсы — это программы обучения', text: 'У курса есть язык, уровень, категории и свой цветной «мир». Чтобы быстро всё посмотреть, добавьте готовые демо-курсы — потом их можно удалить.',
    action: () => (D.courses().length ? null : { label: 'Добавить демо-курсы', run: async () => { const { loadDemo } = await import('../domain/demo.js'); await loadDemo(); toast('Демо-курсы добавлены', { type: 'good' }); } }) },
  { id: 'course', route: () => (firstCourseId() ? '/course/' + firstCourseId() : '/courses'), target: '.course-hero', title: 'Страница курса', text: 'Здесь — прогресс по уровням, категории и все слова курса. Кнопка «Играть» запускает игру по этому курсу.' },
  { id: 'editor-mode', route: () => '/word/new' + (firstCourseId() ? '?course=' + firstCourseId() : ''), target: '.page-head .seg', title: 'Два режима редактора', text: '«Новичок» — только слово, перевод и куда добавить. «Профессионал» — артикли, формы, слоги, примеры, синонимы. Переключайтесь свободно: введённое не потеряется.' },
  { id: 'editor-term', route: null, target: 'input.input.big', title: 'Добавьте слово', text: 'Для немецкого и латыни артикль и формы распознаются из записи вида «die Katze, -n». Для примера можно подставить готовую запись (сохранять её не обязательно).',
    action: () => ({ label: 'Подставить «die Katze, -n»', run: () => { const i = document.querySelector('input.input.big'); if (i) { i.value = 'die Katze, -n'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } } }) },
  { id: 'bulk', route: '/bulk', target: '.main', title: 'Много слов сразу', text: 'Вставьте список — по слову на строку (можно «слово — перевод»). Перед сохранением вы увидите, что распознано, и сможете исправить.' },
  { id: 'games', route: '/games', target: '.game-tile', title: 'Игры', text: 'Перед каждой игрой — короткое объяснение: цель, управление и очки. Игры с повторением двигают ваш прогресс, свободные — просто для удовольствия.' },
  { id: 'review', route: '/review', target: '.main', title: 'Повторение', text: 'Умная очередь: сначала слова, которые вот-вот забудутся. Лучше по чуть-чуть каждый день, чем помногу раз в месяц.' },
  { id: 'stats', route: '/profile', target: '.main', title: 'Статистика и «Мой профиль»', text: '«Мой профиль» показывает 9 навыков по вашим ответам: что получается лучше, что стоит подтянуть. Рекомендации появляются только когда данных достаточно.' },
  { id: 'settings', route: '/settings', target: '.main', title: 'Настройки', text: 'Тема и цвета, анимации, музыка, озвучка, резервные копии. Тур можно повторить здесь же.' },
  { id: 'done', route: '/', title: 'Готово!', text: 'Начните с одного слова или с демо-курса. Пропущенные дни ничем не наказываются — вернуться можно в любой момент.' },
];

let ui = null;

const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
const findTarget = (t) => { if (!t) return null; const sel = typeof t === 'function' ? t() : t; return [...document.querySelectorAll(sel)].find(visible) || null; };

export function tourState() { return S.tour || { state: 'new', step: 0 }; }
const save = (state, step) => setSetting('tour', { state, step });

export function stopTour() { if (!ui) return; ui.cleanup(); ui = null; }

async function enter(i) {
  const step = STEPS[i];
  if (!step) return finish();
  save('active', i);
  const rt = typeof step.route === 'function' ? step.route() : step.route;
  if (rt && currentPath() !== rt.split('?')[0]) { navigate(rt); await new Promise((r) => setTimeout(r, 450)); } else await new Promise((r) => setTimeout(r, 60));
  render(i);
}

function finish() { save('done', 0); stopTour(); toast('Тур завершён. Его можно повторить в Настройках.', { type: 'good' }); }
function skip() { save('skipped', tourState().step || 0); stopTour(); toast('Тур пропущен. Вернуться к нему можно в Настройках → Обучение.'); }

function render(i) {
  stopTour();
  const step = STEPS[i]; if (!step) return;
  const hole = h('div.tour-hole'); const card = h('div.tour-card', { role: 'dialog', 'aria-live': 'polite', 'aria-label': 'Тур по приложению' });
  const layer = h('div.tour', hole, card); document.body.append(layer);
  const act = step.action?.();
  const dots = h('div.tour-dots', STEPS.map((_, k) => h('i' + (k === i ? '.on' : k < i ? '.past' : ''))));
  const nextBtn = h('button.btn.primary', { type: 'button', onclick: () => (i === STEPS.length - 1 ? finish() : enter(i + 1)) }, i === 0 ? 'Начать тур' : i === STEPS.length - 1 ? 'Закончить' : 'Дальше');
  card.append(...[h('div.tour-step', `Шаг ${i + 1} из ${STEPS.length}`), h('h3', step.title), h('p', step.text),
    act ? h('button.btn.soft', { type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await act.run(); b.replaceChildren(icon('check'), 'Готово'); if (step.id === 'courses') setTimeout(() => enter(i), 400); } catch (er) { toast(er.message, { type: 'bad' }); b.disabled = false; } } }, icon('sparkles'), act.label) : null,
    dots,
    h('div.row.between.wrap.tour-actions',
      h('div.row', h('button.btn.ghost.sm', { type: 'button', onclick: skip }, 'Пропустить'), i > 0 ? h('button.btn.ghost.sm', { type: 'button', onclick: () => enter(i - 1) }, 'Назад') : null),
      h('div.row', i > 0 && i < STEPS.length - 1 ? h('button.btn.ghost.sm', { type: 'button', title: 'Продолжить позже с этого места', onclick: () => { save('paused', i); stopTour(); toast('Тур на паузе. Продолжить: Настройки → Обучение.'); } }, 'Позже') : null, nextBtn))].filter(Boolean));

  const place = () => {
    const el = findTarget(step.target);
    if (!el) { hole.style.cssText = 'display:none'; card.classList.add('center'); card.style.cssText = ''; layer.classList.add('dim'); return; }
    layer.classList.remove('dim'); card.classList.remove('center');
    const r0 = el.getBoundingClientRect();
    if (r0.height < innerHeight * 0.8 && (r0.top < 0 || r0.bottom > innerHeight)) el.scrollIntoView({ block: 'center', behavior: 'instant' in document.documentElement ? 'instant' : 'auto' });
    const r = el.getBoundingClientRect(); const pad = 8;
    const hh = Math.min(r.height + pad * 2, innerHeight - 16);
    hole.style.cssText = `display:block;left:${Math.max(4, r.left - pad)}px;top:${Math.max(4, r.top - pad)}px;width:${Math.min(r.width + pad * 2, innerWidth - 8)}px;height:${hh}px`;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    if (isMobile()) { const lower = r.top + r.height / 2 > innerHeight * 0.5; card.style.cssText = lower ? 'left:12px;right:12px;top:12px;bottom:auto' : `left:12px;right:12px;bottom:calc(var(--tabbar-h) + 14px);top:auto`; return; }
    // десктоп: справа, слева, снизу или сверху от цели — где хватает места; для больших целей — поверх, в углу
    let left; let top;
    if (r.right + 16 + cw < innerWidth) { left = r.right + 16; top = Math.max(12, Math.min(r.top, innerHeight - ch - 12)); }
    else if (r.bottom + 16 + ch < innerHeight) { left = Math.max(12, Math.min(r.left, innerWidth - cw - 12)); top = r.bottom + 16; }
    else if (r.top - 16 - ch > 0) { left = Math.max(12, Math.min(r.left, innerWidth - cw - 12)); top = r.top - 16 - ch; }
    else { left = innerWidth - cw - 24; top = innerHeight - ch - 24; }
    if (r.width > innerWidth * 0.6 && r.height > innerHeight * 0.5) { left = innerWidth - cw - 24; top = innerHeight - ch - 24; hole.style.display = 'none'; layer.classList.add('dim'); }
    card.style.cssText = `left:${left}px;top:${top}px`;
  };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); skip(); } };
  const onResize = () => place();
  window.addEventListener('resize', onResize); document.addEventListener('keydown', onKey, true);
  const offData = on('data', () => setTimeout(place, 50));
  requestAnimationFrame(() => { place(); setTimeout(place, 250); nextBtn.focus({ preventScroll: true }); });
  ui = { cleanup: () => { window.removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey, true); offData?.(); layer.remove(); } };
}

export function startTour(from = 0) { return enter(from); }
export function resumeTour() { const t = tourState(); return enter(t.state === 'paused' || t.state === 'skipped' ? t.step || 0 : 0); }

// Первый запуск: показываем приветствие один раз. Если тур уже начат/пропущен/завершён — ничего не делаем.
export function maybeAutoStartTour() {
  const t = tourState();
  // 'active' без интерфейса — тур прервала перезагрузка страницы: продолжаем с того же шага
  if (t.state === 'new' || t.state === 'active') setTimeout(() => { const c = tourState(); if ((c.state === 'new' || c.state === 'active') && !ui) enter(c.state === 'active' ? c.step || 0 : 0); }, 700);
}
