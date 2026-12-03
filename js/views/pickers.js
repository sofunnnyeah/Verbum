import { h, icon, clear } from '../core/dom.js';
import * as D from '../db/data.js';
import { modal, toast, pickFile, field, seg } from '../ui/ui.js';
import { prepareImage, urlToImage, searchImages, findCommonsPronunciations, fetchCommonsAudio } from '../media/images.js';
import { startRecording, recSupported } from '../audio/recorder.js';
import { displayTerm } from '../domain/languages.js';
import { fmtBytes } from '../core/util.js';
import { sayWord, stopAll } from '../audio/speech.js';

export async function addImageBlob(blobOrFile, source = '') {
  const { blob, thumb } = await prepareImage(blobOrFile);
  return D.addMedia(blob, { kind: 'image', name: blobOrFile.name || '', source, thumb });
}

/** Диалог добавления картинок к слову. Возвращает Promise<string[]> новых media id */
export function imagePicker({ query = '', langs = ['en'] } = {}) {
  return new Promise((res) => {
    const added = [];
    let tab = 'file';
    const body = h('div.stack');
    const status = h('div.small.muted');
    const sel = new Map();
    const drawFile = () => {
      const drop = h('div.drop', { ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
        ondrop: async (e) => { e.preventDefault(); drop.classList.remove('over'); await handleFiles([...e.dataTransfer.files]); } },
        h('div', { style: 'font-size:1.6rem' }, '🖼️'), h('div', 'Перетащите изображения сюда'), h('div.row.wrap', { style: 'justify-content:center;margin-top:10px' },
          h('button.btn.primary', { onclick: async () => handleFiles(await pickFile({ accept: 'image/*', multiple: true })) }, icon('image-plus'), 'Выбрать файлы'),
          h('button.btn', { onclick: async () => handleFiles(await pickFile({ accept: 'image/*', capture: 'environment' })) }, icon('camera'), 'Снять фото')),
        h('div.tiny.faint', { style: 'margin-top:10px' }, 'Можно также вставить картинку из буфера обмена: Ctrl+V'));
      body.append(drop);
    };
    const handleFiles = async (files) => {
      files = files.filter((f) => f.type.startsWith('image/')); if (!files.length) return;
      status.textContent = 'Обработка…';
      for (const f of files) { try { added.push(await addImageBlob(f, 'file')); } catch (e) { toast(e.message, { type: 'bad' }); } }
      status.textContent = 'Добавлено: ' + added.length; if (added.length) toast('Изображений добавлено: ' + added.length, { type: 'good' });
      drawPreview();
    };
    const drawUrl = () => {
      const inp = h('input.input', { placeholder: 'https://… ссылка на картинку' });
      body.append(field('Ссылка на изображение', inp, 'Сайт должен разрешать загрузку; если не получится — скачайте картинку и добавьте файлом.'),
        h('button.btn.primary', { style: 'align-self:flex-start', onclick: async () => { try { status.textContent = 'Загрузка…'; const b = await urlToImage(inp.value.trim()); added.push(await addImageBlob(b, inp.value.trim())); status.textContent = 'Добавлено: ' + added.length; drawPreview(); } catch (e) { status.textContent = ''; toast(e.message, { type: 'bad', ms: 5000 }); } } }, icon('link'), 'Добавить по ссылке'));
    };
    const drawSearch = () => {
      const inp = h('input.input', { value: query, placeholder: 'Что нарисовать? Например: dog', onkeydown: (e) => { if (e.key === 'Enter') go(); } });
      const grid = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:8px;max-height:44vh;overflow:auto' });
      const go = async () => {
        clear(grid); sel.clear(); status.innerHTML = '<span class="spinner"></span>';
        try {
          const r = await searchImages(inp.value, langs); status.textContent = r.length ? 'Выберите подходящие (источники: Wikipedia, Wikimedia Commons, Openverse)' : 'Ничего не найдено. Попробуйте английское слово.';
          r.forEach((x) => { const cell = h('button', { type: 'button', title: x.title + ' — ' + x.source, style: 'padding:0;border:3px solid transparent;border-radius:12px;overflow:hidden;background:var(--surface3);aspect-ratio:1;cursor:pointer', onclick: () => { if (sel.has(x.url)) { sel.delete(x.url); cell.style.borderColor = 'transparent'; } else { sel.set(x.url, x); cell.style.borderColor = 'var(--primary)'; } addBtn.disabled = !sel.size; } }, h('img', { src: x.thumb, alt: x.title, loading: 'lazy', style: 'width:100%;height:100%;object-fit:cover;display:block' })); grid.append(cell); });
        } catch (e) { status.textContent = e.message; }
      };
      const addBtn = h('button.btn.primary', { disabled: true, onclick: async () => {
        addBtn.disabled = true; let n = 0;
        for (const x of sel.values()) { try { const b = await urlToImage(x.url); added.push(await addImageBlob(b, x.source)); n++; } catch (e) { toast('Не удалось скачать одну из картинок', { type: 'bad' }); } }
        sel.clear(); status.textContent = 'Добавлено: ' + added.length; if (n) toast('Добавлено: ' + n, { type: 'good' }); drawPreview(); go2();
      } }, icon('check'), 'Добавить выбранные');
      const go2 = () => { [...grid.children].forEach((c) => (c.style.borderColor = 'transparent')); };
      body.append(h('div.row', inp, h('button.btn', { onclick: go }, icon('search'), 'Найти')), grid, addBtn);
      if (query) go();
    };
    const drawClip = () => {
      body.append(h('div.drop', h('div', { style: 'font-size:1.6rem' }, '📋'), h('div', 'Скопируйте картинку и нажмите кнопку или Ctrl+V'),
        h('button.btn.primary', { style: 'margin-top:10px', onclick: async () => {
          try { const items = await navigator.clipboard.read(); for (const it of items) for (const t of it.types) if (t.startsWith('image/')) { added.push(await addImageBlob(await it.getType(t), 'clipboard')); } status.textContent = 'Добавлено: ' + added.length; drawPreview(); } catch { toast('Не удалось прочитать буфер обмена. Попробуйте Ctrl+V.', { type: 'bad' }); } } }, icon('clipboard'), 'Вставить из буфера')));
    };
    const prev = h('div.imgs');
    const drawPreview = async () => { clear(prev); for (const id of added) prev.append(h('div.im', h('img', { src: await D.mediaURL(id, true), alt: '' }))); };
    const draw = () => { clear(body); ({ file: drawFile, url: drawUrl, search: drawSearch, clip: drawClip })[tab](); body.append(status, prev); drawPreview(); };
    const tabs = seg([['file', 'Файл / камера'], ['search', 'Поиск'], ['url', 'Ссылка'], ['clip', 'Буфер']], tab, (v) => { tab = v; draw(); });
    const onPaste = async (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) { e.preventDefault(); await handleFiles(fs); } };
    document.addEventListener('paste', onPaste);
    draw();
    modal({ title: 'Добавить изображения', wide: true, onClose: () => { document.removeEventListener('paste', onPaste); res(added); }, body: h('div.stack', tabs, body), actions: [{ label: 'Готово', primary: true }] });
  });
}

/** Диалог записи аудио / загрузки файла / поиска произношения в Wikimedia. Возвращает Promise<[{id,label,source}]> */
export function audioDialog(word) {
  return new Promise((res) => {
    const added = [];
    const status = h('div.small.muted');
    const list = h('div.stack.s');
    const redraw = async () => { clear(list); for (const a of added) list.append(h('div.row', h('span.badge.good', 'добавлено'), h('span.grow.small', a.label), h('button.btn.sm', { onclick: () => D.mediaURL(a.id).then((u) => new Audio(u).play()) }, icon('play')))); };
    let rec = null, tick = null;
    const recBtn = h('button.btn.primary.lg', { onclick: async () => {
      if (rec) { clearInterval(tick); const blob = await rec.stop(); rec = null; recBtn.replaceChildren(icon('mic'), 'Записать снова'); recBtn.classList.remove('danger'); await review(blob); return; }
      try { rec = await startRecording(); } catch (e) { toast('Нет доступа к микрофону: ' + (e.message || e.name), { type: 'bad' }); return; }
      recBtn.classList.add('danger'); const t0 = Date.now();
      tick = setInterval(() => { recBtn.replaceChildren(icon('pause'), 'Стоп · ' + ((Date.now() - t0) / 1000).toFixed(1) + ' с'); }, 100);
    } }, icon('mic'), 'Записать');
    const reviewBox = h('div.stack.s');
    const review = async (blob) => {
      clear(reviewBox); const url = URL.createObjectURL(blob);
      reviewBox.append(h('audio', { src: url, controls: true, style: 'width:100%' }), h('div.row', h('button.btn.primary', { onclick: async () => { const id = await D.addMedia(blob, { kind: 'audio', name: 'Моя запись', source: 'record' }); added.push({ id, label: 'Моя запись', source: 'record' }); clear(reviewBox); redraw(); toast('Запись сохранена', { type: 'good' }); } }, icon('save'), 'Сохранить запись'), h('button.btn.ghost', { onclick: () => clear(reviewBox) }, 'Отменить')));
    };
    const upl = h('button.btn', { onclick: async () => { const fs = await pickFile({ accept: 'audio/*', multiple: true }); for (const f of fs) { const id = await D.addMedia(f, { kind: 'audio', name: f.name, source: 'file' }); added.push({ id, label: f.name, source: 'file' }); } redraw(); } }, icon('upload'), 'Загрузить аудиофайл');
    const commons = h('div.stack.s');
    const findBtn = h('button.btn', { onclick: async () => {
      status.innerHTML = '<span class="spinner"></span> Ищу в Wikimedia Commons…';
      try {
        const names = await findCommonsPronunciations(word.term, word.lang);
        status.textContent = names.length ? 'Найдено вариантов: ' + names.length : 'В Wikimedia Commons нет записи для этого слова (бывает для редких слов и фраз).';
        clear(commons);
        names.forEach((n) => commons.append(h('div.row', h('span.grow.small', n), h('button.btn.sm', { onclick: async (e) => { e.target.closest('button').disabled = true; try { const b = await fetchCommonsAudio(n); const id = await D.addMedia(b, { kind: 'audio', name: n, source: 'commons' }); added.push({ id, label: n, source: 'commons' }); redraw(); toast('Аудио сохранено в приложении', { type: 'good' }); } catch (er) { toast(er.message, { type: 'bad' }); } } }, icon('download'), 'Сохранить'))));
      } catch (e) { status.textContent = 'Не удалось подключиться: ' + e.message; }
    } }, icon('globe'), 'Найти в Wikimedia');
    modal({ title: 'Аудио для «' + displayTerm(word) + '»', onClose: () => { stopAll(); res(added); },
      body: h('div.stack', h('div.row.wrap', recSupported ? recBtn : h('div.muted.small', 'Запись голоса недоступна в этом браузере'), upl, findBtn,
        h('button.btn.ghost', { onclick: () => sayWord(word, { forceTTS: true }) }, icon('volume-2'), 'Как читает синтезатор')), reviewBox, commons, status, list,
        h('div.tiny.faint', 'Записи хранятся внутри приложения и работают без интернета. Приложение использует их вместо синтезатора (можно отключить в настройках).')),
      actions: [{ label: 'Готово', primary: true }] });
  });
}

/** Выбор слова из словаря. Возвращает Promise<word|null> */
export function wordPicker({ exclude = [], courseId } = {}) {
  return new Promise((res) => {
    const q = h('input.input', { placeholder: 'Поиск по словарю…' });
    const list = h('div.list', { style: 'max-height:46vh;overflow:auto' });
    const draw = () => {
      clear(list); const s = q.value.trim().toLowerCase();
      let ws = D.words().filter((w) => !exclude.includes(w.id));
      if (s) ws = ws.filter((w) => (w.term + ' ' + (w.translations || []).join(' ')).toLowerCase().includes(s)); else if (courseId) ws = ws.filter((w) => w.courseId === courseId);
      ws.slice(0, 60).forEach((w) => list.append(h('div.li', { style: 'cursor:pointer', onclick: () => { res(w); m.close(); } }, h('div.grow', h('div.w1', displayTerm(w)), h('div.w2', (w.translations || []).join(', '))))));
      if (!ws.length) list.append(h('div.li.muted', 'Ничего не найдено'));
    };
    q.oninput = draw; draw();
    const m = modal({ title: 'Выберите слово', onClose: (v) => { if (v === undefined) res(null); }, body: h('div.stack', q, list), actions: [{ label: 'Отмена', ghost: true }] });
  });
}
