// Достижения. check(ctx) → true; prog(ctx) → [текущее, цель]
export const ACHIEVEMENTS = [
  { id: 'first-word', icon: 'pencil', title: 'Первое слово', desc: 'Добавьте своё первое слово', prog: (c) => [c.words, 1] },
  { id: 'words-50', icon: 'book-open', title: 'Маленький словарь', desc: '50 слов в словаре', prog: (c) => [c.words, 50] },
  { id: 'words-250', icon: 'library', title: 'Личная библиотека', desc: '250 слов в словаре', prog: (c) => [c.words, 250] },
  { id: 'words-1000', icon: 'graduation-cap', title: 'Тысяча слов', desc: '1000 слов в словаре', prog: (c) => [c.words, 1000] },
  { id: 'first-session', icon: 'play', title: 'Первая тренировка', desc: 'Завершите одну тренировку', prog: (c) => [c.sessions, 1] },
  { id: 'reviews-100', icon: 'repeat', title: 'Сотня ответов', desc: '100 ответов в играх', prog: (c) => [c.total, 100] },
  { id: 'reviews-1000', icon: 'zap', title: 'Тысяча ответов', desc: '1000 ответов в играх', prog: (c) => [c.total, 1000] },
  { id: 'reviews-5000', icon: 'rocket', title: 'Неутомимый', desc: '5000 ответов в играх', prog: (c) => [c.total, 5000] },
  { id: 'streak-3', icon: 'flame', title: 'Три дня занятий', desc: 'Занимайтесь 3 дня (один пропуск не мешает)', prog: (c) => [c.bestStreak, 3] },
  { id: 'streak-7', icon: 'flame', title: 'Неделя занятий', desc: 'Неделя регулярных занятий (один пропуск не мешает)', prog: (c) => [c.bestStreak, 7] },
  { id: 'streak-30', icon: 'flame', title: 'Месяц занятий', desc: 'Месяц регулярных занятий (один пропуск не мешает)', prog: (c) => [c.bestStreak, 30] },
  { id: 'perfect', icon: 'target', title: 'Без единой ошибки', desc: 'Тренировка из 5+ вопросов без ошибок', prog: (c) => [c.perfectSessions, 1] },
  { id: 'mastered-25', icon: 'medal', title: 'Выучено 25', desc: '25 слов на уровне «Выучено»', prog: (c) => [c.mastered, 25] },
  { id: 'mastered-100', icon: 'trophy', title: 'Выучено 100', desc: '100 слов на уровне «Выучено»', prog: (c) => [c.mastered, 100] },
  { id: 'polyglot', icon: 'languages', title: 'Полиглот', desc: 'Слова на трёх разных языках', prog: (c) => [c.langs, 3] },
  { id: 'visual', icon: 'image', title: 'Визуал', desc: '30 слов с картинками', prog: (c) => [c.withImages, 30] },
  { id: 'voice', icon: 'mic', title: 'Свой голос', desc: 'Запишите или загрузите 10 аудио', prog: (c) => [c.withAudio, 10] },
  { id: 'speed-20', icon: 'timer', title: 'Скоростной', desc: '20 очков в быстрой игре', prog: (c) => [c.speedHigh, 20] },
  { id: 'goal-7', icon: 'calendar', title: 'Цель на 7 дней', desc: 'Выполняйте дневную цель 7 дней', prog: (c) => [c.goalDays, 7] },
  { id: 'night', icon: 'moon', title: 'Сова', desc: 'Тренировка после 23:00', prog: (c) => [c.night ? 1 : 0, 1] },
  { id: 'level-5', icon: 'crown', title: 'Пятый уровень', desc: 'Достигните 5 уровня', prog: (c) => [c.level, 5] },
];
export const isDone = (a, ctx) => { const [v, m] = a.prog(ctx); return v >= m; };
export function evaluate(ctx, unlockedIds) {
  const have = new Set(unlockedIds);
  return ACHIEVEMENTS.filter((a) => !have.has(a.id) && isDone(a, ctx));
}
