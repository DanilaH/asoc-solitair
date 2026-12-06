import type { Deal } from '../domain/types';

export const cozyTopicVersion = 'cozy271-v1';
const suffix = /-cozy271-v1(?=-m1$|$)/;
export const isCozyTopicDeal = (id: string) => suffix.test(id);
export const cozyTopicSourceId = (id: string) => id.replace(suffix, '');
type Subject = readonly [text: string, asset: string, explanation: string];
type Topic = { source: string; category: string; title: string; subjects: readonly Subject[] };

export const cozyTopics: Readonly<Partial<Record<number, Topic>>> = {
  23: {
    source: 'kitchen', category: 'cozy-home-cooking', title: 'Домашняя кухня',
    subjects: [
      ['Пельмени', 'pelmeni', 'Мясная начинка в небольших защипнутых кусочках теста.'],
      ['Блины', 'blini', 'Тонкие лепёшки из жидкого теста, испечённые на сковороде.'],
      ['Чугунок', 'chugunok', 'Тяжёлый круглый горшок для приготовления еды в печи.'],
      ['Кулич', 'kulich', 'Высокая сладкая выпечка, которую традиционно готовят к Пасхе.'],
    ],
  },
  37: {
    source: 'flowers', category: 'cozy-field-flowers', title: 'Полевые цветы',
    subjects: [
      ['Ромашка', 'daisy', 'Белые лепестки вокруг жёлтой сердцевины.'],
      ['Василёк', 'cornflower', 'Дикий цветок с синими бахромчатыми лепестками.'],
      ['Клевер', 'clover', 'Луговое растение с тройчатыми листьями и округлыми соцветиями.'],
      ['Одуванчик', 'dandelion', 'Жёлтый луговой цветок с зубчатыми листьями.'],
    ],
  },
  45: {
    source: 'islands', category: 'cozy-winter-games', title: 'Зимние забавы',
    subjects: [
      ['Санки', 'sled', 'На полозьях спускаются со снежной горки.'],
      ['Коньки', 'skates', 'Ботинки с лезвиями для катания по льду.'],
      ['Лыжи', 'skis', 'Две длинные планки для скольжения по снегу.'],
      ['Снеговик', 'snowman', 'Фигура из нескольких больших снежных комьев.'],
    ],
  },
  47: {
    source: 'berries', category: 'cozy-forest-berries', title: 'Лесные ягоды',
    subjects: [
      ['Черника', 'bilberry', 'Тёмно-синие ягоды низкого лесного кустарника.'],
      ['Брусника', 'lingonberry', 'Красные лесные ягоды с кислинкой и плотными листьями.'],
      ['Морошка', 'cloudberry', 'Янтарная сборная ягода северных болот.'],
      ['Земляника', 'wild-strawberry', 'Небольшая ароматная красная ягода с видимыми зёрнышками.'],
    ],
  },
  38: {
    source: 'waterbodies', category: 'cozy-dacha', title: 'Дача',
    subjects: [
      ['Наличник', 'dacha-window', 'Резная рамка вокруг окна деревянного дома.'],
      ['Лейка', 'watering-can', 'Сосуд с носиком-рассеивателем для полива растений.'],
      ['Ящик яблок', 'apple-crate', 'Деревянный ящик для хранения собранных яблок.'],
      ['Скамейка', 'garden-bench', 'На ней отдыхают возле дома или в саду.'],
    ],
  },
  54: {
    source: 'nuts', category: 'cozy-tea-table', title: 'Чаепитие',
    subjects: [
      ['Самовар', 'samovar', 'Сосуд с краном для кипячения и разлива воды.'],
      ['Подстаканник', 'tea-glass', 'Металлическая оправа с ручкой для стакана с горячим чаем.'],
      ['Чайная чашка', 'tea-cup', 'Небольшая чашка с ручкой и блюдцем.'],
      ['Чайная ложка', 'teaspoon', 'Небольшая ложка для размешивания сахара.'],
    ],
  },
  56: {
    source: 'books', category: 'cozy-folktales', title: 'Русские сказки',
    subjects: [
      ['Избушка на курьих ножках', 'hut', 'Сказочная избушка, которая поворачивается по просьбе героя.'],
      ['Перо Жар-птицы', 'firebird-feather', 'Светящееся перо чудесной птицы.'],
      ['Наливное яблочко', 'magic-apple', 'В сказке его катают по волшебному блюдечку.'],
      ['Летучий корабль', 'flying-ship', 'Сказочное судно, способное лететь по воздуху.'],
    ],
  },
  60: {
    source: 'city', category: 'cozy-garden', title: 'Сад и огород',
    subjects: [
      ['Редис', 'radish', 'Небольшой красный корнеплод с сочной белой мякотью.'],
      ['Огурец', 'cucumber', 'Зелёный продолговатый плод с бугорками.'],
      ['Подсолнух', 'sunflower', 'Высокое растение с крупным жёлтым соцветием и семечками.'],
      ['Тыква', 'pumpkin', 'Крупный округлый плод с плотной оранжевой мякотью.'],
    ],
  },
};

export const cozySubjectArt = (name: string) => `art/cozy271/subjects/${name}.webp`;
const normalized = (text: string) => text.toLowerCase().replaceAll('ё', 'е');

/** Authored memberships replace one ordinary group on independently replayed physical layouts. */
export function cozyTopicDeal(source: Deal): Deal {
  const theme = cozyTopics[source.campaignLevel ?? 0];
  const state = source.initial.hitapps;
  if (!theme || !state || !source.issuance255 || !source.id.endsWith('-m1')) return source;
  const group = Object.values(source.cards).filter(card => card.category === theme.source);
  const leader = group.find(card => card.leader);
  const members = group.filter(card => !card.leader);
  const used = new Set(Object.values(source.cards).filter(card => card.category !== theme.source).map(card => normalized(card.text)));
  if (!leader || members.length !== theme.subjects.length || source.orderedSequences?.[theme.source] ||
      [theme.title, ...theme.subjects.map(([text]) => text)].some(text => used.has(normalized(text))) ||
      group.some(card => {
        const native = state.cards[card.id];
        return !native || card.keyId || card.ordered || card.rank || native.kind !== (card.leader ? 0 : 1) ||
          native.order || native.bound || native.ice || native.puzzle || native.scissors || native.key || native.lock || native.gold ||
          source.hitapps?.assemblies.some(entry => entry.card === card.id || entry.halves.includes(card.id));
      })) throw Error('Cozy topic cannot replace ' + theme.source + ' in ' + source.id + ': ' + JSON.stringify({ group: group.length, conflicts: theme.subjects.filter(([text]) => used.has(normalized(text))), ordered: source.orderedSequences?.[theme.source] }));
  const ids = new Map([[leader.id, theme.category], ...members.map((card, index) => [card.id, `${theme.category}_${index + 1}`] as const)]);
  const remap = (id: string) => ids.get(id) ?? id;
  const collection = (cards: string[]) => cards.map(remap);
  const cards = { ...source.cards };
  for (const card of group) delete cards[card.id];
  cards[theme.category] = { ...leader, id: theme.category, category: theme.category, text: theme.title,
    explanation: `Предметы и образы темы «${theme.title}».`, image: leader.image ? cozySubjectArt(theme.subjects[0][1]) : undefined };
  for (const [index, card] of members.entries()) {
    const id = remap(card.id), [text, art, explanation] = theme.subjects[index];
    cards[id] = { ...card, id, category: theme.category, text, explanation, image: card.image ? cozySubjectArt(art) : undefined };
  }
  const board = source.initial;
  return {
    ...source, cards, id: source.id.replace(/(-m1)?$/, `-${cozyTopicVersion}$1`),
    version: source.version + 1, editorialStatus: 'cozy271-v1-isomorphic-player-replay',
    initial: {
      ...board, tableau: board.tableau.map(collection), foundations: board.foundations.map(collection),
      stock: collection(board.stock), waste: collection(board.waste), faceUp: collection(board.faceUp), collected: collection(board.collected),
      hitapps: { ...state, spent: collection(state.spent),
        cards: Object.fromEntries(Object.entries(state.cards).map(([id, card]) => [remap(id), card])) },
    },
  };
}
