import type { Card, Deal } from '../domain/types';

export const HERITAGE_POLICY = 'heritage-v1';
const suffix = /-heritage-v1(?=-m1$|$)/;
export const heritageSourceId = (id: string) => id.replace(suffix, '');
export const isHeritageDealId = (id: string) => /-heritage-v1(?=(?:-topics260-v1)?(?:-m1)?$)/.test(id);

type Subject = readonly [text: string, explanation: string, image?: string];
type Theme = {
  source: string;
  category: string;
  leader: Subject;
  members: readonly Subject[];
};

export const heritageThemes: Readonly<Partial<Record<number, Theme>>> = {
  6: {
    source: 'fruit', category: 'heritage-forest-mushrooms',
    leader: ['Лесные грибы', 'Грибы, которые встречаются в лесу.', 'porcini'],
    members: [
      ['Белый гриб', 'Боровик с плотной светлой ножкой и коричневой шляпкой.', 'porcini'],
      ['Лисичка', 'Жёлтый гриб с воронковидной шляпкой и волнистым краем.'],
      ['Опёнок', 'Небольшой гриб, который часто растёт группами на древесине.'],
      ['Маслёнок', 'Гриб с гладкой, часто маслянистой шляпкой.'],
    ],
  },
  7: {
    source: 'bath', category: 'heritage-russian-bath',
    leader: ['Русская баня', 'Место и предметы для мытья и парения.', 'birch-whisk'],
    members: [
      ['Веник', 'Связка веток с листьями, которой парятся в бане.', 'birch-whisk'],
      ['Парилка', 'Самое жаркое помещение в бане.'],
      ['Шайка', 'Небольшая банная ёмкость для воды.'],
      ['Ковш', 'Сосуд с ручкой, которым зачерпывают воду.'],
    ],
  },
  10: {
    source: 'music', category: 'heritage-folk-instruments',
    leader: ['Народные инструменты', 'Музыкальные инструменты народной традиции.', 'balalaika'],
    members: [
      ['Балалайка', 'Струнный инструмент с треугольным корпусом.', 'balalaika'],
      ['Гусли', 'Струнный инструмент, на котором играют, перебирая струны.', 'gusli'],
      ['Гармонь', 'Клавишно-язычковый инструмент с мехами.'],
      ['Домра', 'Струнный инструмент с округлым корпусом.'],
      ['Баян', 'Разновидность кнопочной гармони с хроматическим звукорядом.'],
    ],
  },
  13: {
    source: 'sweets', category: 'heritage-tea-sweets',
    leader: ['Сладости к чаю', 'Сладкие угощения, которые можно подать к чаю.', 'gingerbread'],
    members: [
      ['Пряник', 'Сладкая выпечка с ароматными пряностями.', 'gingerbread'],
      ['Пастила', 'Лакомство из взбитого или подсушенного фруктового пюре.'],
      ['Зефир', 'Воздушное сладкое лакомство, часто из двух половинок.', 'marshmallow'],
      ['Ириска', 'Тягучая конфета на основе молока и сахара.'],
      ['Варенье', 'Ягоды или фрукты, сваренные с сахаром.'],
    ],
  },
};

function replaceCard(card: Card, id: string, category: string, [text, explanation, art]: Subject): Card {
  if (card.image && !art) throw Error(`Missing heritage illustration for ${card.id}`);
  return { ...card, id, category, text, explanation, ...(card.image && { image: `art/heritage/${art}.svg` }) };
}

/** Only the newly issued definitions use new card IDs. The source bank and saved attempts stay addressable. */
export function heritageDeal(source: Deal): Deal {
  const theme = heritageThemes[source.campaignLevel ?? 0];
  if (!theme) return source;

  const { initial } = source;
  const state = initial.hitapps;
  const members = Object.values(source.cards).filter(card => card.category === theme.source);
  const replacements = [theme.leader, ...theme.members];
  if (!state || members.length !== replacements.length ||
      source.lock || source.frozen || source.bound || source.puzzle || source.golden || source.starter ||
      source.orderedSequences?.[theme.source] || source.hitapps?.assemblies.length || source.hitapps?.gold ||
      initial.keys?.length || initial.joker) {
    throw Error(`Unexpected heritage source contract: ${source.id}`);
  }

  const remap = new Map<string, Card>();
  for (const [index, subject] of replacements.entries()) {
    const oldId = index ? `${theme.source}_${index}` : theme.source;
    const newId = index ? `${theme.category}_${index}` : theme.category;
    const card = source.cards[oldId];
    const native = state.cards[oldId];
    if (!card || card.category !== theme.source || Boolean(card.leader) !== (index === 0) ||
        source.cards[newId] || card.keyId || card.ordered || card.rank ||
        !native || native.kind !== (index === 0 ? 0 : 1) || native.order || native.bound ||
        native.ice || native.puzzle || native.scissors || native.key || native.lock || native.gold) {
      throw Error(`Cannot replace heritage card ${oldId} in ${source.id}`);
    }
    remap.set(oldId, replaceCard(card, newId, theme.category, subject));
  }

  const remapId = (id: string) => remap.get(id)?.id ?? id;
  const remapIds = (ids: string[]) => ids.map(remapId);
  return {
    ...source,
    id: source.id.replace(/(-m1)?$/, `-${HERITAGE_POLICY}$1`),
    version: source.version + 1,
    editorialStatus: 'heritage-v1-isomorphic-player-replay',
    cards: Object.fromEntries(Object.entries(source.cards).map(([id, card]) => [remapId(id), remap.get(id) ?? card])),
    initial: {
      ...initial,
      tableau: initial.tableau.map(remapIds),
      foundations: initial.foundations.map(remapIds),
      stock: remapIds(initial.stock),
      waste: remapIds(initial.waste),
      faceUp: remapIds(initial.faceUp),
      collected: remapIds(initial.collected),
      hitapps: {
        ...state,
        cards: Object.fromEntries(Object.entries(state.cards).map(([id, card]) => [remapId(id), card])),
        spent: remapIds(state.spent),
      },
    },
  };
}
