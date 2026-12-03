// Точка входа: загрузка данных, оболочка приложения, маршруты.
import { h, icon, clear } from './core/dom.js';
import { on } from './core/events.js';
import { route, startRouter, navigate, currentPath } from './core/router.js';
import { loadSettings, S, setSetting, flushSettings } from './core/settings.js';
import * as D from './db/data.js';
import { scheduleAutoBackup } from './db/backup.js';
import { initVoices } from './audio/tts.js';
import { unlockAudio, applyVolumes } from './audio/context.js';
import { startMusic } from './audio/music.js';
import { toast } from './ui/ui.js';
import { countQueues, dirsOf } from './domain/learning.js';
import './games/modes/index.js';
import { homeView } from './views/home.js';
import { coursesView, courseView, categoryView } from './views/courses.js';
import { dictionaryView, bulkView } from './views/lists.js';
import { wordEditorView } from './views/wordEditor.js';
import { gamesView, playView, reviewView } from './views/games.js';
import { workoutsView, workoutView } from './views/workouts.js';
import { statsView } from './views/stats.js';
import { profileView } from './views/profile.js';
import { worldView } from './views/world.js';
import { settingsView } from './views/settings.js';
import { mediaView } from './views/media.js';
import { checkAchievements } from './games/meta.js';

const NAV = [
  ['/', 'Главная', 'house'], ['/courses', 'Курсы', 'library'], ['/dictionary', 'Словарь', 'book-open'], 'sep',
  ['/review', 'Повторение', 'repeat', 'badge'], ['/games', 'Игры', 'gamepad-2'], ['/workouts', 'Тренировки', 'dumbbell'], 'sep',
  ['/profile', 'Мой профиль', 'user-round'], ['/world', 'Мой мир', 'sprout'], ['/stats', 'Статистика', 'chart-column'], ['/media', 'Медиатека', 'image'], ['/settings', 'Настройки', 'settings'],
];
const TABS = [['/', 'Главная', 'house'], ['/courses', 'Курсы', 'library'], ['/review', 'Повторение', 'repeat'], ['/games', 'Игры', 'gamepad-2'], ['/more', 'Ещё', 'menu']];
const MORE = [['/dictionary', 'Словарь', 'book-open'], ['/workouts', 'Тренировки', 'dumbbell'], ['/profile', 'Мой профиль', 'user-round'], ['/world', 'Мой мир', 'sprout'], ['/stats', 'Статистика', 'chart-column'], ['/media', 'Медиатека', 'image'], ['/settings', 'Настройки', 'settings']];

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; on && document.dispatchEvent(new Event('installable')); });

function moreView() {
  const install = deferredInstall ? h('button.btn.primary', { onclick: async () => { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; navigate('/more'); } }, icon('download'), 'Установить приложение') : null;
  return h('div', h('div.page-head', h('div', h('h1', 'Ещё'))),
    h('div.card.stack.s', { style: 'padding:6px' }, MORE.map(([p, l, ic]) => h('a.row.more-link', { href: '#' + p }, h('div.gi', { style: 'width:40px;height:40px' }, icon(ic)), h('b', l), icon('chevron-right')))),
    install ? h('div', { style: 'margin-top:16px' }, install) : null);
}

function buildShell() {
  const app = document.getElementById('app'); clear(app);
  const badge = h('span.badge-n', { hidden: true });
  const link = ([p, l, ic, extra]) => h('a', { href: '#' + p, dataset: { p }, 'aria-label': l }, icon(ic), h('span', l), extra === 'badge' ? badge : null);
  const nav = h('nav.nav', { 'aria-label': 'Разделы' }, NAV.map((x) => (x === 'sep' ? h('div.sep') : link(x))));
  const tabbar = h('nav.tabbar', { 'aria-label': 'Разделы' }, TABS.map(([p, l, ic]) => h('a', { href: '#' + p, dataset: { p } }, icon(ic), h('span', l))));
  const outlet = h('main.main#main', { tabindex: -1 });
  const side = h('aside.sidebar', h('a.brand', { href: '#/', 'aria-label': 'Verbum — на главную' }, h('span.logo', h('b', 'Ver'), h('b', 'bum'))), nav,
    h('div.foot', h('div', 'Личный словарь'), h('div.tiny', 'Данные хранятся на этом устройстве')));
  app.append(h('div.app', side, outlet), tabbar);
  const mark = () => {
    const p = currentPath(); const top = '/' + (p.split('/')[1] || '');
    const owner = (x) => { if (x === '/') return p === '/'; if (x === '/courses') return ['/courses', '/course', '/category'].includes(top); if (x === '/dictionary') return ['/dictionary', '/word', '/bulk'].includes(top); if (x === '/workouts') return ['/workouts', '/workout'].includes(top); if (x === '/more') return top === '/more' || ['/stats', '/media', '/settings', '/workouts', '/workout', '/dictionary', '/word', '/bulk'].includes(top); return top === x; };
    app.querySelectorAll('[data-p]').forEach((a) => { const on_ = owner(a.dataset.p); a.classList.toggle('active', on_); if (on_) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  };
  const updBadge = () => { try { const q = countQueues({ words: D.words(), progress: D.state.progress, dirs: dirsOf(S.defaultDir), cfg: S }); badge.textContent = q.today > 99 ? '99+' : q.today; badge.hidden = !q.today; } catch {} };
  on('route', () => { mark(); updBadge(); outlet.focus({ preventScroll: true }); });
  on('data', updBadge); on('session', updBadge);
  return outlet;
}

function boot() {
  route('/', () => homeView());
  route('/courses', () => coursesView());
  route('/course/:id', (p) => courseView(p));
  route('/category/:id', (p) => categoryView(p));
  route('/dictionary', () => dictionaryView());
  route('/word/:id', (p, q) => wordEditorView(p, q));
  route('/bulk', (p, q) => bulkView(p, q));
  route('/games', () => gamesView());
  route('/play', () => playView(), { fullscreen: true });
  route('/review', () => reviewView());
  route('/workouts', () => workoutsView());
  route('/workout/:id', (p) => workoutView(p));
  route('/stats', () => statsView());
  route('/profile', () => profileView());
  route('/world', () => worldView());
  route('/settings', (p, q) => settingsView({ tab: q.tab }));
  route('/media', () => mediaView());
  route('/more', () => moreView());
  route('/404', () => h('div.empty', h('h3', 'Такой страницы нет'), h('a.btn.primary', { href: '#/' }, 'На главную')));
}

async function start() {
  try {
    await loadSettings(); await D.loadAll();
  } catch (e) {
    console.error(e);
    document.getElementById('app').innerHTML = '<div style="padding:32px;max-width:560px;margin:auto;font-family:system-ui"><h2>Не удалось открыть хранилище</h2><p>Браузер не даёт доступ к локальной базе данных (возможно, включён приватный режим). Откройте приложение в обычном окне.</p><pre style="white-space:pre-wrap"></pre></div>';
    document.querySelector('#app pre').textContent = String(e?.message || e); return;
  }
  const outlet = buildShell(); boot();
  initVoices();
  await startRouter(outlet);
  // звук и музыка включаются после первого касания (требование браузеров)
  const firstGesture = () => { unlockAudio(); applyVolumes(); if (S.musicOn) startMusic(); };
  window.addEventListener('pointerdown', firstGesture, { once: true, capture: true });
  window.addEventListener('keydown', firstGesture, { once: true, capture: true });
  on('data', () => scheduleAutoBackup());
  window.addEventListener('pagehide', () => { flushSettings(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushSettings(); });
  window.addEventListener('error', (e) => console.error('[error]', e.message));
  window.addEventListener('unhandledrejection', (e) => console.error('[promise]', e.reason));
  checkAchievements({ silent: true }).catch(() => {});
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').then((reg) => {
      reg.addEventListener('updatefound', () => { const nw = reg.installing; nw?.addEventListener('statechange', () => { if (nw.state === 'installed' && navigator.serviceWorker.controller) toast('Вышла новая версия — обновится при следующем запуске', { ms: 5000 }); }); });
    }).catch((e) => console.warn('[sw]', e.message));
  }
  try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) { const hasData = D.words().length > 0; if (hasData) navigator.storage.persist(); } } catch {}
  on('session', async () => { try { const { getSummary } = await import('./games/meta.js'); const { syncLevel } = await import('./core/wallet.js'); syncLevel((await getSummary()).level); } catch (e) { console.warn('[wallet]', e.message); } });
  import('./views/tour.js').then((t) => t.maybeAutoStartTour()).catch((e) => console.warn('[tour]', e.message));
  window.__verbumReady = true;
}
start();
