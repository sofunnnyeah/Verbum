import { h, icon, clear } from '../core/dom.js';
import { on } from '../core/events.js';
import * as D from '../db/data.js';
import * as DB from '../db/db.js';
import { S, setSetting, DEFAULTS, flushSettings } from '../core/settings.js';
import { navigate } from '../core/router.js';
import { allLanguages, getLang, CATALOG, customLanguages, BUILTIN } from '../domain/languages.js';
import { allVoices, voicesForLang, pickVoice, ttsSupported, initVoices } from '../audio/tts.js';
import { sayText, stopAll } from '../audio/speech.js';
import { play as sfx } from '../audio/sfx.js';
import { THEMES, startMusic, stopMusic, restartMusic, allTracks, nowPlaying, isPlaying, next, prev, addUserTracks, removeUserTrack } from '../audio/music.js';
import { applyVolumes, unlockAudio } from '../audio/context.js';
import { buildBackup, parseBackup, previewBackup, importBackup, backupFileName, chooseFolder, getFolder, forgetFolder, folderPermission, writeToFolder, syncWithFolder, folderSupported, shareFile } from '../db/backup.js';
import { toast, confirmDialog, modal, field, setting, seg, selectEl, switchEl, download, pickFile, btn } from '../ui/ui.js';
import { pageHead } from './common.js';
import { fmtBytes, fmtDate, uid, nWords } from '../core/util.js';
import { aiEnabled } from '../core/ai.js';
import { loadDemo } from '../domain/demo.js';
import { sttSupported, recSupported } from '../audio/recorder.js';

const TABS = [['look', 'Внешний вид', 'palette'], ['learn', 'Обучение', 'graduation-cap'], ['voice', 'Озвучка', 'volume-2'], ['sound', 'Звук и музыка', 'music'], ['langs', 'Языки', 'languages'], ['data', 'Данные и копии', 'database'], ['ai', 'ИИ-помощник', 'sparkles'], ['about', 'О приложении', 'info']];
const ACCENTS = [['indigo', '#4153e8'], ['teal', '#0f8f8f'], ['plum', '#8a3fc7'], ['rose', '#d63a6a'], ['forest', '#2f8a4a']];
const num = (v, min, max, on, step = 1) => h('input.input', { type: 'number', value: v, min, max, step, style: 'width:96px', onchange: (e) => { const n = Math.max(min, Math.min(max, +e.target.value || min)); e.target.value = n; on(n); } });
const range = (v, min, max, step, on, fmt = (x) => x) => { const out = h('span.small.muted', { style: 'min-width:42px;text-align:right' }, fmt(v)); return h('div.row', h('input', { type: 'range', min, max, step, value: v, style: 'width:150px', oninput: (e) => { out.textContent = fmt(+e.target.value); on(+e.target.value); } }), out); };
const sw = (key, extra) => switchEl(S[key], (v) => { setSetting(key, v); extra?.(v); });
const card = (title, ...kids) => h('div.card.stack', title ? h('h3', title) : null, ...kids);

export function settingsView({ tab } = {}) {
  let cur = tab || (sessionStorage.getItem('verbum.tab') || 'look');
  const root = h('div'); const body = h('div.stack.l'); const tabs = h('div.tabs', { role: 'tablist' });
  const go = (t) => { cur = t; try { sessionStorage.setItem('verbum.tab', t); } catch {} draw(); };
  const draw = () => {
    clear(tabs); TABS.forEach(([k, l, ic]) => tabs.append(h('button' + (k === cur ? '.on' : ''), { type: 'button', role: 'tab', 'aria-selected': k === cur, onclick: () => go(k) }, icon(ic), h('span', l))));
    clear(body); body.append(PANELS[cur]());
  };

  const PANELS = {
    look: () => h('div.stack.l',
      card('Тема', setting('Оформление', 'Автоматически следует настройке устройства', seg([['auto', 'Авто'], ['light', 'Светлая'], ['dark', 'Тёмная']], S.theme, (v) => setSetting('theme', v)))),
      setting('Акцентный цвет', null, h('div.row', ACCENTS.map(([k, c]) => h('button.swatch' + (S.accent === k ? '.on' : ''), { type: 'button', title: k, 'aria-label': 'Цвет ' + k, style: { background: c }, onclick: (e) => { setSetting('accent', k); e.currentTarget.parentNode.querySelectorAll('.swatch').forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); } })))),
      setting('Размер текста', 'Масштаб всего интерфейса', range(S.fontScale, 0.85, 1.3, 0.05, (v) => setSetting('fontScale', v), (v) => Math.round(v * 100) + '%')),
      setting('Анимации', 'Полные — с эффектами появления и конфетти; Спокойные — меньше движения; Выключены — без анимаций вообще', seg([['full', 'Полные'], ['soft', 'Спокойные'], ['off', 'Выключены']], S.motion, (v) => setSetting('motion', v))),
      setting('Слоги в словах', 'Показывать разбивку на слоги там, где она есть', sw('showSyllables')),
      setting('Слоги цветными точками', 'Вместо цвета слогов — разделитель-точка', sw('syllableDots')),
      setting('Транскрипция', null, sw('showTranscription'))),
    learn: () => h('div.stack.l',
      card('Игры', setting('Объяснение перед игрой', 'Цель, управление, очки и короткая демонстрация. Во время смешанных тренировок — короткая подсказка при первой встрече с режимом',
        h('div.stack.s', seg([['always', 'Всегда'], ['new', 'Пока не освоено'], ['never', 'Никогда']], S.gameIntro || 'always', (v) => setSetting('gameIntro', v)),
          h('button.btn.sm.ghost', { type: 'button', onclick: () => { setSetting('introSeen', {}); toast('Объяснения снова будут показываться для всех игр', { type: 'good' }); } }, 'Показать для всех игр снова')))),
      card('Знакомство с приложением',
        setting('Интерактивный тур', { paused: 'Тур на паузе — можно продолжить с того же места', skipped: 'Тур пропущен — можно пройти в любой момент', done: 'Тур пройден — можно повторить', active: 'Тур идёт', new: 'Покажет основные разделы за пару минут' }[(S.tour || {}).state || 'new'],
          h('div.row.wrap', ((S.tour || {}).state === 'paused' ? h('button.btn.primary', { type: 'button', onclick: async () => { const t = await import('./tour.js'); t.resumeTour(); } }, icon('play'), 'Продолжить') : null), h('button.btn' + ((S.tour || {}).state === 'paused' ? '' : '.primary'), { type: 'button', onclick: async () => { const t = await import('./tour.js'); t.startTour(0); } }, icon('rotate-ccw'), 'Пройти заново')))),
      card('Повторение',
        setting('Дневная цель', 'Сколько ответов в день считается выполненной целью', num(S.dailyGoal, 1, 500, (v) => setSetting('dailyGoal', v))),
        setting('Новых слов в день', null, num(S.newPerDay, 0, 200, (v) => setSetting('newPerDay', v))),
        setting('Повторений в день, максимум', null, num(S.maxReviewsPerDay, 10, 1000, (v) => setSetting('maxReviewsPerDay', v))),
        setting('Шаг обучения, минут', 'Через сколько минут вернётся слово, которое только что не получилось', num(S.learnSteps, 1, 1440, (v) => setSetting('learnSteps', v))),
        setting('Множитель интервалов', 'Меньше — слова возвращаются чаще', selectEl([['0.8', '0.8'], ['1', '1.0'], ['1.2', '1.2'], ['1.5', '1.5']], String(S.intervalMod), (v) => setSetting('intervalMod', +v))),
        setting('Бонус лёгких ответов', null, num(S.easyBonus, 1, 2, (v) => setSetting('easyBonus', v), 0.1)),
        setting('Игры влияют на расписание', 'Если выключить, игры не меняют интервалы повторения (кроме режима «Повторение»)', sw('gamesAffectSrs'))),
      card('Игры',
        setting('Слов в тренировке', null, num(S.sessionLength, 3, 100, (v) => setSetting('sessionLength', v))),
        setting('Направление по умолчанию', null, selectEl([['f', 'Слово → перевод'], ['r', 'Перевод → слово'], ['mixed', 'Вперемешку']], S.defaultDir, (v) => setSetting('defaultDir', v))),
        setting('Подсказок на вопрос', null, num(S.hintsPerQuestion, 0, 10, (v) => setSetting('hintsPerQuestion', v))),
        setting('Жизни', '0 — без ограничений. Иначе тренировка заканчивается после столького числа ошибок', num(S.lives, 0, 10, (v) => setSetting('lives', v)))),
      card('Ввод ответа',
        setting('Строгость проверки', 'Насколько прощать опечатки при письменном ответе', selectEl([['strict', 'Строго'], ['typo', 'Прощать одну опечатку'], ['loose', 'Свободно']], S.typingTolerance, (v) => setSetting('typingTolerance', v))),
        setting('Игнорировать диакритику', 'ä = a, é = e. Удобно на клавиатуре без нужных букв', sw('ignoreDiacritics')),
        setting('Требовать артикль', 'Для немецких существительных ответ без der/die/das не засчитывается', sw('requireArticle')))),
    voice: () => voicePanel(),
    sound: () => h('div.stack.l',
      card('Звуковые эффекты',
        setting('Звуки', 'Сигналы верного и неверного ответа, нажатия, награды', sw('sfxOn', (v) => v && sfx('ok'))),
        setting('Громкость эффектов', null, range(S.sfxVol, 0, 1, 0.05, (v) => { setSetting('sfxVol', v); applyVolumes(); }, (v) => Math.round(v * 100) + '%')),
        h('div.row.wrap', ['ok', 'bad', 'tap', 'achv'].map((n) => btn({ ok: 'Верно', bad: 'Ошибка', tap: 'Нажатие', achv: 'Награда' }[n], { icon: 'play', onClick: () => { unlockAudio(); const t = S.sfxOn; if (!t) setSetting('sfxOn', true); sfx(n); if (!t) setTimeout(() => setSetting('sfxOn', false), 600); } })))),
      musicCard(),
    ),
    langs: () => langsPanel(),
    data: () => dataPanel(),
    ai: () => aiPanel(),
    about: () => aboutPanel(),
  };

  // ---------- Музыка ----------
  function musicCard() {
    const box = h('div.stack.l'); let tracks = [];
    const nowEl = h('div.now-playing');
    const refreshNow = () => {
      clear(nowEl); const np = nowPlaying();
      nowEl.append(h('div.row.wrap', { style: 'gap:10px;align-items:center' }, icon(np && isPlaying() ? 'volume-2' : 'volume-x'),
        h('div.grow', { style: 'flex:1 1 160px' }, h('b', np ? np.title : S.musicOn ? 'Запускается…' : 'Музыка выключена'), h('div.tiny.muted', np ? np.desc || '' : 'Включите музыку переключателем выше')),
        S.musicOn && np && !np.gen ? h('div.row', h('button.btn.sm.ghost.icon', { type: 'button', 'aria-label': 'Предыдущий', onclick: () => prev() }, icon('skip-back')), h('button.btn.sm.ghost.icon', { type: 'button', 'aria-label': 'Следующий', onclick: () => next() }, icon('skip-forward'))) : null));
    };
    const offs = [on('music-state', refreshNow), on('music-note', (m) => toast(m))];
    const draw = async () => {
      clear(box); tracks = await allTracks();
      const trackRow = (t, selected) => h('div.track' + (selected ? '.on' : ''), h('button.track-main', { type: 'button', onclick: () => { setSetting('musicTrack', t ? t.id : ''); if (!S.musicOn) { unlockAudio(); setSetting('musicOn', true); } draw(); } },
        h('span.track-ic', icon(t ? (t.own ? 'folder-open' : 'music') : 'shuffle')), h('div', h('b', t ? t.title : 'Все треки по очереди'), h('div.tiny.muted', t ? (t.use ? `${t.desc} · ${t.use}` : t.desc) : 'Плейлист: треки сменяют друг друга'))),
        t?.own ? h('button.btn.sm.ghost.icon', { type: 'button', 'aria-label': 'Удалить трек', onclick: async () => { if (await confirmDialog(`Удалить «${t.title}» с этого устройства?`, { okText: 'Удалить', danger: true })) { await removeUserTrack(t.id); draw(); } } }, icon('trash-2')) : null);
      const fileIn = h('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.ogg,.wav,.flac,.opus', multiple: true, hidden: true, onchange: async (e) => { const n = await addUserTracks([...e.target.files]); e.target.value = ''; toast(n ? `Добавлено треков: ${n}` : 'Подходящих аудиофайлов не найдено', { type: n ? 'good' : 'bad' }); draw(); } });
      box.append(card('Фоновая музыка',
        setting('Музыка', 'Играет тихо, не мешает озвучке слов', sw('musicOn', (v) => { unlockAudio(); v ? startMusic() : stopMusic(); refreshNow(); })),
        nowEl,
        setting('Громкость музыки', null, range(S.musicVol, 0, 0.6, 0.01, (v) => { setSetting('musicVol', v); applyVolumes(); }, (v) => Math.round(v / 0.6 * 100) + '%')),
        setting('Источник', 'Треки — готовая музыка; «Генеративная» создаётся прямо в приложении и работает всегда', seg([['lib', 'Треки'], ['gen', 'Генеративная']], S.musicSource === 'gen' ? 'gen' : 'lib', (v) => { setSetting('musicSource', v); draw(); }))),
        S.musicSource === 'gen'
          ? card('Темы генеративной музыки', h('div.grid.auto-s', Object.entries(THEMES).map(([k, t]) => h('button.card.link.game-tile' + (S.musicTheme === k ? '.primary' : ''), { type: 'button', onclick: () => { setSetting('musicTheme', k); unlockAudio(); if (!S.musicOn) setSetting('musicOn', true); draw(); } }, h('div.gi', icon('music')), h('div.gn', t.name), h('div.gd', t.desc)))))
          : card('Треки', h('div.stack.s', trackRow(null, !S.musicTrack), ...tracks.map((t) => trackRow(t, S.musicTrack === t.id)),
              h('div.row.wrap', h('button.btn.sm', { type: 'button', onclick: () => fileIn.click() }, icon('folder-open'), 'Добавить свои файлы'), fileIn),
              h('div.tiny.muted', 'Встроенные треки — оригинальная музыка проекта (синтез), её можно свободно использовать. Приложение не содержит и не скачивает защищённую авторским правом музыку. Встроенные треки сохраняются в офлайн-кэше приложения. Ваши файлы остаются только на этом устройстве и работают без сети; вы отвечаете за право на их использование.'))),
        card('Умное поведение',
          setting('Умное отключение', 'Музыка сама затихает в заданиях на слух и произношение, в тестах и в проверках без подсказок — и возвращается после них', sw('smartPause')),
          setting('Во время озвучки слов', 'Приглушить музыку или поставить её на паузу (для треков; генеративная всегда лишь приглушается)', h('div.row.s', { style: 'justify-content:flex-end;flex-wrap:wrap' }, sw('duck'), seg([['duck', 'Приглушать'], ['pause', 'Пауза']], S.duckMode || 'duck', (v) => setSetting('duckMode', v))))));
      refreshNow();
    };
    draw(); const mo = new MutationObserver(() => { if (!box.isConnected) { offs.forEach((f) => f?.()); mo.disconnect(); } }); mo.observe(document.body, { childList: true, subtree: true });
    return box;
  }

  // ---------- Озвучка ----------
  function voicePanel() {
    const wrap = h('div.stack.l');
    wrap.append(card('Озвучка слов',
      ttsSupported ? null : h('div.callout.warn', 'В этом браузере нет синтеза речи. Озвучить слова можно только своими записями или загруженными аудиофайлами.'),
      setting('Автоозвучка в играх', null, selectEl([['off', 'Выключена'], ['question', 'Только вопрос'], ['answer', 'Только ответ'], ['both', 'Вопрос и ответ']], S.autoSpeak, (v) => setSetting('autoSpeak', v))),
      setting('Сначала свои записи', 'Если у слова есть своё аудио, использовать его вместо синтеза', sw('preferOwnAudio')),
      setting('Озвучивать переводы', null, sw('speakTranslations')),
      setting('Скорость речи', null, range(S.ttsRate, 0.5, 1.5, 0.05, (v) => setSetting('ttsRate', v), (v) => v.toFixed(2) + '×')),
      setting('Высота голоса', null, range(S.ttsPitch, 0.6, 1.4, 0.05, (v) => setSetting('ttsPitch', v), (v) => v.toFixed(2))),
      setting('Громкость голоса', null, range(S.voiceVol, 0, 1, 0.05, (v) => setSetting('voiceVol', v), (v) => Math.round(v * 100) + '%'))));
    const langBox = h('div.stack');
    const drawLangs = () => {
      clear(langBox);
      for (const l of allLanguages()) {
        const voices = voicesForLang(l.code); const eff = pickVoice(l.code);
        const sampleText = { de: 'Guten Tag! Wie geht es dir?', ru: 'Здравствуйте! Как у вас дела?', uk: 'Добрий день! Як справи?', en: 'Hello! How are you today?', la: 'Salve! Quid agis?' }[l.code] || l.name;
        langBox.append(h('div.card.stack.s',
          h('div.row.between.wrap', h('b', l.flag + ' ' + l.name), eff ? h('span.badge.good', 'голос найден') : h('span.badge.warn', 'нет голоса')),
          h('div.form-grid',
            field('Голос', selectEl([['', eff ? `Авто: ${eff.name}` : 'Авто (не найден)'], ...voices.map((v) => [v.voiceURI, `${v.name} (${v.lang})${v.localService ? '' : ' · онлайн'}`])], S.ttsVoices?.[l.code] || '', (v) => { setSetting('ttsVoices', { ...S.ttsVoices, [l.code]: v || undefined }); drawLangs(); })),
            l.variants?.length > 1 && l.code !== 'la' ? field('Вариант произношения', selectEl([['', 'По умолчанию'], ...l.variants.map((x) => [x.code, x.label])], S.ttsVariants?.[l.code] || '', (v) => setSetting('ttsVariants', { ...S.ttsVariants, [l.code]: v || undefined }))) : null,
            l.code === 'la' ? field('Вариант латыни', selectEl([['classical', 'Классическая'], ['ecclesiastical', 'Церковная']], S.ttsVariants?.la || 'ecclesiastical', (v) => setSetting('ttsVariants', { ...S.ttsVariants, la: v })), 'Синтеза латыни в браузерах почти нет — используется итальянский голос. Церковное произношение им передаётся лучше классического.') : null),
          h('div.row', btn('Прослушать', { icon: 'volume-2', onClick: () => sayText(sampleText, l.code) }), !voices.length ? h('span.small.muted', 'Установите голос для этого языка в настройках системы (Windows: «Язык и регион» → «Речь»)') : h('span.small.muted', voices.length + ' голосов подходит'))));
      }
    };
    drawLangs(); wrap.append(langBox);
    initVoices().then(() => { if (cur === 'voice') drawLangs(); });
    return wrap;
  }

  // ---------- Языки ----------
  function langsPanel() {
    const wrap = h('div.stack.l'); const list = h('div.stack');
    const drawList = () => {
      clear(list);
      for (const l of allLanguages()) {
        const builtin = !!BUILTIN[l.code]; const used = D.words().filter((w) => w.lang === l.code || w.transLang === l.code).length;
        list.append(h('div.card.row.wrap', h('div.wthumb', { style: 'font-size:1.5rem' }, l.flag), h('div.grow', h('b', l.name), h('div.small.muted', `${l.native || ''} · ${l.tts || 'без озвучки'} · ${(l.fields || []).length} доп. полей · ${nWords(used)}`)),
          builtin ? h('span.badge', 'встроенный') : [btn('Изменить', { icon: 'pencil', onClick: () => langDialog(l, drawList) }), btn('', { cls: 'ghost icon danger', icon: 'trash-2', title: 'Удалить', onClick: async () => { if (used) return toast('Язык используется в словах — сначала измените их', { type: 'bad' }); if (await confirmDialog('Удалить язык «' + l.name + '»?', { danger: true, okText: 'Удалить' })) { await D.deleteLanguage(l.code); drawList(); } } })]));
      }
    };
    drawList();
    wrap.append(h('div.muted', 'Встроенные: немецкий, русский, украинский, английский и латинский (классический и церковный). Любой другой язык добавляется за полминуты — и сразу доступен в курсах, играх и озвучке.'), list, btn('Добавить язык', { cls: 'primary', icon: 'plus', onClick: () => langDialog(null, drawList) }));
    return wrap;
  }
  function langDialog(existing, done) {
    const l = existing ? { ...existing } : { code: '', name: '', native: '', flag: '🌐', tts: '', stt: '', articles: [], variants: [], fields: [] };
    const opts = [['', 'Выбрать из списка…'], ...CATALOG.filter((c) => !c.custom && !allLanguages().some((x) => x.code === c.code)).map((c) => [c.code, c.flag + ' ' + c.name])];
    const inputs = {};
    const mk = (k, ph, extra = {}) => (inputs[k] = h('input.input', { value: Array.isArray(l[k]) ? l[k].join(', ') : (l[k] || ''), placeholder: ph, ...extra }));
    const hasF = (key) => (l.fields || []).some((f) => f.key === key);
    const cbs = {}; const cb = (key, label) => h('label.row', { style: 'cursor:pointer' }, (cbs[key] = h('input', { type: 'checkbox', checked: hasF(key) })), label);
    const body = h('div.stack',
      existing ? null : field('Шаблон', selectEl(opts, '', (v) => { const c = CATALOG.find((x) => x.code === v); if (!c) return; Object.assign(l, c); ['code', 'name', 'native', 'flag', 'tts', 'stt', 'articles'].forEach((k) => { if (inputs[k]) inputs[k].value = Array.isArray(l[k]) ? l[k].join(', ') : (l[k] || ''); }); })),
      h('div.form-grid', field('Код (латиницей)', mk('code', 'es', { disabled: !!existing })), field('Название', mk('name', 'Испанский')), field('Самоназвание', mk('native', 'Español')), field('Флаг / значок', mk('flag', '🇪🇸')),
        field('Код голоса (BCP-47)', mk('tts', 'es-ES'), 'Для озвучки, например fr-FR'), field('Код распознавания речи', mk('stt', 'es-ES'))),
      field('Артикли (через запятую)', mk('articles', 'el, la, los, las'), 'Необязательно'),
      h('b', 'Дополнительные поля слова'), cb('gender', 'Род'), cb('plural', 'Множественное число'), cb('forms', 'Формы глагола (3 формы)'), cb('article', 'Артикль'));
    modal({ title: existing ? 'Изменить язык' : 'Новый язык', body, wide: true, actions: [{ label: 'Отмена' }, { label: 'Сохранить', primary: true, onClick: async () => {
      const code = inputs.code.value.trim().toLowerCase(); const name = inputs.name.value.trim();
      if (!/^[a-z]{2,8}(-[a-z0-9]+)?$/.test(code)) { toast('Код языка: 2–8 латинских букв, например es', { type: 'bad' }); return false; }
      if (!name) { toast('Введите название языка', { type: 'bad' }); return false; }
      if (!existing && allLanguages().some((x) => x.code === code)) { toast('Язык с таким кодом уже есть', { type: 'bad' }); return false; }
      const articles = inputs.articles.value.split(',').map((s) => s.trim()).filter(Boolean);
      const fields = [];
      if (cbs.gender.checked) fields.push({ key: 'gender', label: 'Род', type: 'select', options: [['m', 'мужской'], ['f', 'женский'], ['n', 'средний']], pos: ['noun'] });
      if (cbs.article.checked) fields.push(articles.length ? { key: 'article', label: 'Артикль', type: 'select', options: articles.map((a) => [a, a]), pos: ['noun'] } : { key: 'article', label: 'Артикль', type: 'text', pos: ['noun'] });
      if (cbs.plural.checked) fields.push({ key: 'plural', label: 'Множественное число', type: 'text', pos: ['noun'], drill: 'text' });
      if (cbs.forms.checked) fields.push({ key: 'vPres3', label: 'Форма 1', type: 'text', pos: ['verb'] }, { key: 'vPret', label: 'Форма 2', type: 'text', pos: ['verb'] }, { key: 'vPart2', label: 'Форма 3', type: 'text', pos: ['verb'] });
      await D.saveLanguage({ ...l, code, name, native: inputs.native.value.trim() || name, flag: inputs.flag.value.trim() || '🌐', tts: inputs.tts.value.trim(), stt: inputs.stt.value.trim(), articles, fields, variants: l.variants || [], hyph: null, custom: true });
      toast('Язык сохранён', { type: 'good' }); done?.();
    } }] });
  }

  // ---------- Данные ----------
  function dataPanel() {
    const wrap = h('div.stack.l');
    const info = h('div.small.muted', 'Считаем…');
    (async () => { try { const [m, est] = await Promise.all([D.mediaList(), navigator.storage?.estimate?.()]); const sz = m.reduce((a, x) => a + (x.size || 0), 0); info.textContent = `Слов: ${D.words().length} · курсов: ${D.courses().length} · файлов медиа: ${m.length} (${fmtBytes(sz)})` + (est?.usage ? ` · занято в браузере: ${fmtBytes(est.usage)}` + (est.quota ? ` из ${fmtBytes(est.quota)}` : '') : ''); } catch { info.textContent = ''; } })();
    const lastBackup = S.lastBackup ? 'Последняя копия: ' + fmtDate(S.lastBackup) : 'Копий ещё не делали';
    wrap.append(card('Резервная копия', h('div.muted.small', 'Один файл .verbum содержит курсы, слова, картинки, аудио, прогресс и настройки. Им можно перенести всё на другое устройство.'), info, h('div.small', lastBackup),
      h('div.row.wrap',
        btn('Сохранить копию', { cls: 'primary', icon: 'download', onClick: async () => { const t = toast('Собираю копию…', { ms: 60000 }); try { const blob = await buildBackup(); const name = backupFileName(); if (!(await shareFile(blob, name).catch(() => false))) download(blob, name); setSetting('lastBackup', Date.now()); toast('Копия готова: ' + fmtBytes(blob.size), { type: 'good' }); } catch (e) { toast('Ошибка: ' + e.message, { type: 'bad' }); } finally { t?.remove?.(); } } }),
        btn('Открыть копию…', { icon: 'upload', onClick: importFlow })),
      h('div.tiny.faint', 'На iPhone кнопка «Сохранить копию» открывает меню «Поделиться»: выберите «Сохранить в Файлы» или отправьте файл себе в AirDrop/почту.')));
    // папка
    const folderBox = h('div.stack.s');
    const drawFolder = async () => {
      clear(folderBox);
      if (!folderSupported) { folderBox.append(h('div.callout', 'Автоматическая синхронизация через папку работает в Chrome/Edge на Windows, Android и macOS. В Safari (iPhone) используйте файл копии: сохраните его в «Файлы» (iCloud Drive) и открывайте на другом устройстве.')); return; }
      const hd = await getFolder().catch(() => null);
      if (!hd) { folderBox.append(h('div.muted.small', 'Выберите папку, которую синхронизирует OneDrive, Google Диск, Dropbox, Syncthing или любой другой сервис. Приложение будет класть туда свежую копию и 7 последних дневных копий.'), btn('Выбрать папку', { cls: 'primary', icon: 'folder', onClick: async () => { try { await chooseFolder(); await drawFolder(); } catch (e) { if (e.name !== 'AbortError') toast(e.message, { type: 'bad' }); } } })); return; }
      const perm = await folderPermission(hd);
      folderBox.append(h('div.row.wrap', h('b', '📁 ' + hd.name), perm === 'granted' ? h('span.badge.good', 'доступ есть') : h('span.badge.warn', 'нужно разрешение')),
        h('div.row.wrap',
          perm !== 'granted' ? btn('Разрешить доступ', { icon: 'key', onClick: async () => { await folderPermission(hd, true); drawFolder(); } }) : null,
          btn('Записать копию', { icon: 'save', onClick: async () => { try { if (await folderPermission(hd, true) !== 'granted') return; const n = await writeToFolder(hd); toast('Записано: ' + fmtBytes(n), { type: 'good' }); drawFolder(); } catch (e) { toast(e.message, { type: 'bad' }); } } }),
          btn('Синхронизировать', { cls: 'primary', icon: 'refresh-cw', onClick: async () => { try { if (await folderPermission(hd, true) !== 'granted') return; const r = await syncWithFolder(hd); await D.reload(); toast(`Готово: добавлено ${r.stat?.added || 0}, обновлено ${r.stat?.updated || 0}`, { type: 'good' }); } catch (e) { toast(e.message, { type: 'bad' }); } } }),
          btn('Отключить', { cls: 'ghost', onClick: async () => { await forgetFolder(); drawFolder(); } })),
        h('div.tiny.faint', 'Синхронизация сливает изменения с обоих устройств: побеждает более свежая правка каждого слова. Запускайте её при смене устройства.'));
    };
    drawFolder();
    wrap.append(card('Папка для копий и синхронизации', folderBox));
    // экспорт
    wrap.append(card('Экспорт и импорт курсов',
      h('div.row.wrap',
        selectEl([['', 'Выберите курс…'], ...D.courses().map((c) => [c.id, c.emoji + ' ' + c.name])], '', async (id) => { if (!id) return; const c = D.getCourse(id); const blob = await buildBackup({ courseIds: [id], history: false }); download(blob, backupFileName(c.name.replace(/[^\p{L}\p{N}]+/gu, '_'))); toast('Курс выгружен', { type: 'good' }); }),
        btn('Все слова в CSV', { icon: 'file-spreadsheet', onClick: async () => { const { wordsToCSV } = await import('../db/backup.js'); download(wordsToCSV(D.words()), 'verbum-words.csv'); } })),
      h('div.muted.small', 'Курс уходит отдельным файлом .verbum. Чтобы добавить его на другом устройстве, откройте файл через «Открыть копию…» и выберите «Добавить как новый курс». CSV открывается в Excel и Google Таблицах.')));
    // хранилище
    wrap.append(card('Хранилище',
      setting('Напоминать о копии', 'Через сколько дней без копии показывать напоминание на главной (0 — не напоминать)', num(S.backupReminderDays, 0, 90, (v) => setSetting('backupReminderDays', v))),
      setting('Защитить от очистки', 'Просит браузер не удалять данные при нехватке места. На iPhone установите приложение на экран «Домой»', btn('Запросить', { onClick: async () => { const ok = await navigator.storage?.persist?.(); toast(ok ? 'Хранилище защищено' : 'Браузер не дал гарантий — делайте копии чаще', { type: ok ? 'good' : '' }); } })),
      setting('Освободить место', 'Удалить картинки и аудио, которые не привязаны ни к одному слову', btn('Очистить', { onClick: async () => { const n = await D.gcMedia(); toast(n ? `Удалено файлов: ${n}` : 'Лишних файлов нет', { type: 'good' }); } })),
      setting('Прогресс обучения', 'Сбросить интервалы и уровни всех слов. Сами слова останутся', btn('Сбросить', { cls: 'danger', onClick: async () => { if (await confirmDialog('Сбросить прогресс изучения для всех слов?', { danger: true, okText: 'Сбросить' })) { await D.resetProgress(D.words().map((w) => w.id)); toast('Прогресс сброшен'); } } }))));
    // демо и опасная зона
    wrap.append(card('Другое',
      setting('Демо-курсы', 'Добавить примеры: немецкий, латынь, английский и украинский → немецкий', btn('Добавить', { onClick: async () => { await loadDemo(); toast('Демо-курсы добавлены', { type: 'good' }); } })),
      setting('Стереть все данные', 'Удаляет курсы, слова, медиа, прогресс и настройки на этом устройстве. Сначала сделайте копию!', btn('Стереть…', { cls: 'danger', onClick: wipe }))));
    return wrap;
  }
  async function importFlow() {
    const [f] = await pickFile({ accept: '.verbum,.json,application/octet-stream' }); if (!f) return;
    let parsed; try { parsed = await parseBackup(f); } catch (e) { toast(e.message, { type: 'bad' }); return; }
    const p = previewBackup(parsed); let mode = parsed.header.scope === 'course' ? 'new' : 'merge';
    const modeBox = h('div.stack.s');
    const drawMode = () => { clear(modeBox); [['merge', 'Объединить', 'Добавить недостающее и обновить более старые записи. Ничего не пропадёт.'], ['new', 'Добавить как новые курсы', 'Копия не затрагивает существующие данные.'], ['replace', 'Заменить всё', 'Текущие данные на этом устройстве будут удалены и заменены содержимым файла.']].forEach(([k, t, d]) => modeBox.append(h('label.card.row', { style: 'cursor:pointer;padding:10px 12px' + (mode === k ? ';border-color:var(--primary)' : '') }, h('input', { type: 'radio', name: 'impmode', checked: mode === k, onchange: () => { mode = k; drawMode(); } }), h('div', h('b', t), h('div.small.muted', d))))); };
    drawMode();
    modal({ title: 'Открыть копию', body: h('div.stack', h('div.card.stack.s', h('div', `Курсов: ${p.courses} · слов: ${p.words} · файлов медиа: ${p.media}`), h('div.small.muted', 'Создана: ' + new Date(p.exportedAt).toLocaleString('ru-RU'))), modeBox), actions: [{ label: 'Отмена' }, { label: 'Импортировать', primary: true, onClick: async () => {
      if (mode === 'replace' && !(await confirmDialog('Все текущие данные будут заменены. Продолжить?', { danger: true, okText: 'Заменить' }))) return false;
      try { const st = await importBackup(parsed, { mode: mode === 'new' ? 'merge' : mode, newIds: mode === 'new', withSettings: mode === 'replace' }); await D.reload(); toast(`Готово: добавлено ${st.added}, обновлено ${st.updated}`, { type: 'good', ms: 4000 }); navigate('/'); } catch (e) { toast('Ошибка импорта: ' + e.message, { type: 'bad' }); return false; }
    } }] });
  }
  async function wipe() {
    if (!(await confirmDialog('Удалить ВСЕ данные Verbum на этом устройстве? Это нельзя отменить.', { danger: true, okText: 'Продолжить', title: 'Стереть всё' }))) return;
    const t = await (await import('../ui/ui.js')).promptDialog('Подтверждение', { label: 'Введите слово УДАЛИТЬ, чтобы подтвердить', okText: 'Стереть' });
    if (t !== 'УДАЛИТЬ') { toast('Отменено'); return; }
    for (const s of Object.keys(DB.STORES)) await DB.clearStore(s);
    try { localStorage.clear(); sessionStorage.clear(); } catch {}
    location.hash = '#/'; location.reload();
  }

  // ---------- ИИ ----------
  function aiPanel() {
    const keyIn = h('input.input', { type: 'password', value: S.aiKey || '', placeholder: 'sk-ant-…', autocomplete: 'off', onchange: (e) => { setSetting('aiKey', e.target.value.trim()); draw(); } });
    return h('div.stack.l', card('ИИ-помощник (необязательно)',
      h('div.muted.small', 'Подсказывает перевод, артикль, формы, примеры и может собрать набор слов по теме. Приложение полностью работает и без него. Запросы уходят напрямую с вашего устройства в Anthropic API — платный сервис, оплата идёт с вашего ключа. Ключ хранится только на этом устройстве и попадает в копии, если вы включаете настройки.'),
      field('Ключ API', keyIn), field('Модель', h('input.input', { value: S.aiModel, onchange: (e) => setSetting('aiModel', e.target.value.trim() || DEFAULTS.aiModel) })),
      h('div.row', aiEnabled() ? h('span.badge.good', 'включён') : h('span.badge', 'выключен'), S.aiKey ? btn('Удалить ключ', { cls: 'ghost danger', onClick: () => { setSetting('aiKey', ''); draw(); } }) : null)));
  }

  // ---------- О приложении ----------
  function aboutPanel() {
    const feat = [['Хранение', 'IndexedDB на этом устройстве'], ['Синтез речи', ttsSupported ? 'есть, голосов: ' + allVoices().length : 'недоступен'], ['Запись голоса', recSupported ? 'есть' : 'недоступна'], ['Распознавание речи', sttSupported ? 'есть (обычно нужен интернет)' : 'недоступно'], ['Папка для копий', folderSupported ? 'есть' : 'нет (используйте файл копии)'], ['Режим офлайн', 'serviceWorker' in navigator ? 'поддерживается' : 'нет'], ['Установка как приложение', matchMedia('(display-mode: standalone)').matches ? 'установлено' : 'можно установить']];
    return h('div.stack.l', card('Verbum — личный словарь',
      h('div.muted', 'Учите слова на немецком, русском, украинском, английском, латыни и любом другом языке. Всё хранится у вас, работает без интернета и не требует аккаунта.'),
      h('div.stack.s', feat.map(([a, b]) => h('div.row.between', h('span.muted', a), h('b', b)))),
      h('div.row.wrap', btn('Сочетания клавиш', { icon: 'keyboard', onClick: shortcuts }), btn('Показать приветствие снова', { onClick: () => { try { localStorage.removeItem('verbum.welcomed'); } catch {} navigate('/'); } }))));
  }
  function shortcuts() {
    const rows = [['1 – 4', 'выбрать вариант ответа'], ['Enter', 'проверить / далее'], ['Пробел', 'перевернуть карточку, озвучить'], ['Ctrl + Enter', 'сохранить слово в редакторе'], ['Esc', 'закрыть окно / выйти из игры']];
    modal({ title: 'Сочетания клавиш', body: h('div.stack.s', rows.map(([k, d]) => h('div.row.between', h('kbd.kbd', k), h('span', d)))), actions: [{ label: 'Закрыть', primary: true }] });
  }

  root.append(pageHead('Настройки', { sub: 'Всё сохраняется сразу' }), tabs, body);
  draw();
  return root;
}
