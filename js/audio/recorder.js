// Запись голоса с микрофона и распознавание речи.
export const recSupported = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
function pickMime() {
  const c = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
  return c.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';
}
export async function startRecording() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise((res) => { rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' })); }; });
  rec.start();
  const t0 = Date.now();
  return { stop: () => { if (rec.state !== 'inactive') rec.stop(); return stopped; }, cancel: () => { if (rec.state !== 'inactive') rec.stop(); }, elapsed: () => Date.now() - t0 };
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const sttSupported = !!SR;
/** Распознаёт одну фразу. Возвращает {transcripts:[…], best} или бросает ошибку с понятным текстом. */
export function listenOnce(lang, { timeout = 7000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!SR) return reject(new Error('Распознавание речи не поддерживается этим браузером'));
    const r = new SR(); r.lang = lang || 'en-US'; r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
    let got = false;
    const to = setTimeout(() => { try { r.stop(); } catch {} }, timeout);
    r.onresult = (e) => { got = true; const res = e.results[0]; const alts = [...res].map((a) => a.transcript.trim()); resolve({ transcripts: alts, best: alts[0], confidence: res[0].confidence }); };
    r.onerror = (e) => { clearTimeout(to); const m = { 'not-allowed': 'Нет доступа к микрофону', 'service-not-allowed': 'Распознавание речи запрещено в этом браузере', 'no-speech': 'Речь не обнаружена', 'network': 'Для распознавания речи нужен интернет', 'audio-capture': 'Микрофон не найден', 'language-not-supported': 'Этот язык не поддерживается распознаванием' }[e.error] || ('Ошибка распознавания: ' + e.error); reject(new Error(m)); };
    r.onend = () => { clearTimeout(to); if (!got) reject(new Error('Речь не обнаружена')); };
    try { r.start(); } catch (e) { reject(e); }
    listenOnce.abort = () => { try { r.abort(); } catch {} };
  });
}
