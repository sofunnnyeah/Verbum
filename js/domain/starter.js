// Стартовые тематические наборы: базовая лексика уровня A1, написанная вручную (не сгенерированная ИИ).
// Включены только самые общеупотребительные слова и формы, в которых нет сомнений. Ошибки всё равно возможны —
// поэтому у слов этих наборов стоит пометка источника, а «Проверка качества» умеет их перепроверить.
export const STARTER = {
  'de>ru': [
    { key: 'family', name: 'Семья', emoji: '👨‍👩‍👧', level: 'A1', lines: ['die Familie, -n = семья', 'die Mutter, ¨ = мать, мама', 'der Vater, ¨ = отец, папа', 'die Schwester, -n = сестра', 'der Bruder, ¨ = брат', 'die Tochter, ¨ = дочь', 'der Sohn, ¨e = сын', 'die Oma, -s = бабушка', 'der Opa, -s = дедушка', 'das Kind, -er = ребёнок'] },
    { key: 'colors', name: 'Цвета', emoji: '🎨', level: 'A1', lines: ['rot = красный', 'blau = синий, голубой', 'grün = зелёный', 'gelb = жёлтый', 'schwarz = чёрный', 'weiß = белый', 'braun = коричневый', 'grau = серый', 'orange = оранжевый', 'rosa = розовый'] },
    { key: 'numbers', name: 'Числа 1–10', emoji: '🔢', level: 'A1', lines: ['eins = один', 'zwei = два', 'drei = три', 'vier = четыре', 'fünf = пять', 'sechs = шесть', 'sieben = семь', 'acht = восемь', 'neun = девять', 'zehn = десять'] },
    { key: 'days', name: 'Дни недели', emoji: '📅', level: 'A1', lines: ['der Montag, -e = понедельник', 'der Dienstag, -e = вторник', 'der Mittwoch, -e = среда', 'der Donnerstag, -e = четверг', 'der Freitag, -e = пятница', 'der Samstag, -e = суббота', 'der Sonntag, -e = воскресенье'] },
    { key: 'body', name: 'Тело', emoji: '🧍', level: 'A1', lines: ['der Kopf, ¨e = голова', 'das Auge, -n = глаз', 'das Ohr, -en = ухо', 'die Nase, -n = нос', 'der Mund, ¨er = рот', 'die Hand, ¨e = рука (кисть)', 'der Arm, -e = рука (от плеча)', 'das Bein, -e = нога', 'der Fuß, ¨e = ступня, нога', 'das Herz, -en = сердце'] },
    { key: 'transport', name: 'Транспорт', emoji: '🚆', level: 'A1', lines: ['das Auto, -s = автомобиль, машина', 'der Bus, -se = автобус', 'der Zug, ¨e = поезд', 'das Fahrrad, ¨er = велосипед', 'das Flugzeug, -e = самолёт', 'das Schiff, -e = корабль', 'die Straße, -n = улица', 'der Bahnhof, ¨e = вокзал', 'die U-Bahn, -en = метро', 'das Taxi, -s = такси'] },
  ],
  'en>ru': [
    { key: 'family', name: 'Семья', emoji: '👨‍👩‍👧', level: 'A1', lines: ['family = семья', 'mother = мать, мама', 'father = отец, папа', 'sister = сестра', 'brother = брат', 'daughter = дочь', 'son = сын', 'grandmother = бабушка', 'grandfather = дедушка', 'child = ребёнок', 'parents = родители'] },
    { key: 'colors', name: 'Цвета', emoji: '🎨', level: 'A1', lines: ['red = красный', 'blue = синий, голубой', 'green = зелёный', 'yellow = жёлтый', 'black = чёрный', 'white = белый', 'brown = коричневый', 'grey = серый', 'orange = оранжевый', 'pink = розовый'] },
    { key: 'numbers', name: 'Числа 1–10', emoji: '🔢', level: 'A1', lines: ['one = один', 'two = два', 'three = три', 'four = четыре', 'five = пять', 'six = шесть', 'seven = семь', 'eight = восемь', 'nine = девять', 'ten = десять'] },
    { key: 'days', name: 'Дни недели', emoji: '📅', level: 'A1', lines: ['Monday = понедельник', 'Tuesday = вторник', 'Wednesday = среда', 'Thursday = четверг', 'Friday = пятница', 'Saturday = суббота', 'Sunday = воскресенье'] },
    { key: 'body', name: 'Тело', emoji: '🧍', level: 'A1', lines: ['head = голова', 'eye = глаз', 'ear = ухо', 'nose = нос', 'mouth = рот', 'hand = рука (кисть)', 'arm = рука (от плеча)', 'leg = нога', 'foot = ступня', 'heart = сердце'] },
    { key: 'transport', name: 'Транспорт', emoji: '🚆', level: 'A1', lines: ['car = автомобиль, машина', 'bus = автобус', 'train = поезд', 'bicycle = велосипед', 'plane = самолёт', 'ship = корабль', 'street = улица', 'station = вокзал, станция', 'taxi = такси', 'ticket = билет'] },
  ],
};
export const starterFor = (learn, trans) => STARTER[`${learn}>${trans}`] || [];
