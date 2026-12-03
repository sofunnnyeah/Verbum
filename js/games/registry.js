// Реестр игровых режимов. Чтобы добавить новый режим: создайте файл в js/games/modes/, вызовите registerGame({...}) и подключите файл в js/games/modes/index.js.
const games = new Map();
export function registerGame(def) {
  const g = { kind: 'item', srs: 'full', cap: 5, slowMs: 6000, group: 'Другое', minItems: 1, ...def };
  games.set(g.id, g);
  return g;
}
export const getGame = (id) => games.get(id);
export const allGames = () => [...games.values()];
export const GROUPS = ['Основные', 'Письмо и сборка', 'Звук и картинки', 'Головоломки', 'Грамматика'];
