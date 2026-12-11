import { cozySubjectArt, cozyTopics } from '../content/cozy-topics';
/** Presentation-only resources. Published deal URLs, IDs and save data stay intact. */
import { picturePair } from '../domain/puzzle-pairs';
import type { Card, Deal } from '../domain/types';
import subjectsByText from './subject-art.json' with { type: 'json' };
import { extensionReaderOnly, extensionSubjectArt } from './extension1000-art';
export const UI_ART = ['card-face', 'card-category', 'card-back-classic', 'card-back-diamonds', 'slot-tableau', 'slot-foundation', 'hint', 'undo', 'joker', 'coin', 'daily', 'cycle', 'looks', 'milestone', 'key', 'lock', 'lock-open', 'spark', 'ribbon', 'card-frozen', 'card-golden', 'rope-special', 'scissors-special', 'magnet-special', 'hammer-special'] as const;
const boardMaterials: Record<string, string> = {
  key: 'special-v1/key', lock: 'special-v1/lock', 'lock-open': 'special-v1/lock-open', joker: 'special-v1/joker',
  'card-frozen': 'special-v1/card-frozen', 'card-golden': 'special-v1/card-golden', 'rope-special': 'special-v1/rope',
  'scissors-special': 'special-v1/scissors', 'magnet-special': 'special-v1/magnet', 'hammer-special': 'special-v1/hammer-special',
  'card-back-classic': 'card-back-classic-012', 'card-back-diamonds': 'card-back-diamonds-012',
  'slot-tableau': 'card-slot-tableau-012', 'slot-foundation': 'card-slot-foundation-012',
};
export const artUrl = (name: string) => name.startsWith('cozy-')
  ? `art/cozy271/tables/${name.slice(5)}-back.webp` : `art/generated/${boardMaterials[name] ?? name}.webp`;
const subjects = new Set(['cat', 'owl', 'octopus', 'turtle', 'pike', 'spruce', 'tulip', 'apple', 'carrot', 'bagel', 'lollipop', 'tea', 'cup', 'shirt', 'boot', 'cap', 'wardrobe', 'candle', 'vacuum', 'keyboard', 'soap', 'brick', 'book', 'eraser', 'drum', 'rope', 'bus', 'sailboat', 'helicopter', 'storm', 'triangle', 'hammer', 'pear']);
/** Legacy fruit/bird/tool images represent pear/owl/hammer, respectively. */
export function illustrationUrl(original: string): string {
  const name = original.split('/').at(-1)!.replace(/\.svg$/, '');
  const subject = ({ fruit: 'pear', bird: 'owl', tool: 'hammer' } as Record<string, string>)[name] ?? name;
  return subjects.has(subject) ? artUrl(subject) : original;
}
const heritageSubjects: Readonly<Record<string, string>> = {
  'Белый гриб': 'porcini', 'Лисичка': 'chanterelle', 'Опёнок': 'honey-fungus', 'Маслёнок': 'slippery-jack',
  'Веник': 'birch-whisk', 'Парилка': 'steam-room', 'Шайка': 'sauna-tub', 'Ковш': 'sauna-ladle',
  'Балалайка': 'balalaika', 'Гусли': 'gusli', 'Гармонь': 'garmon', 'Домра': 'domra', 'Баян': 'bayan',
  'Пряник': 'gingerbread', 'Пастила': 'pastila', 'Зефир': 'zefir', 'Ириска': 'toffee', 'Варенье': 'preserves',
};
const cozyArt = new Map(Object.values(cozyTopics).flatMap(topic => topic?.subjects.map(([text, name]) => [text, name] as const) ?? []));
export function themedSubjectArt(card: Card) {
  const name = card.category.startsWith('heritage-') ? heritageSubjects[card.text]
    : card.category.startsWith('cozy-') ? cozyArt.get(card.text) : undefined;
  return name ? cozySubjectArt(name) : undefined;
}
const categoryArt = new WeakMap<Deal, Map<string, string>>();
const subjectArt: Readonly<Record<string, string>> = subjectsByText;
const textThemes = new Set(['books', 'building', 'drinks', 'weather']);
export function subjectIllustration(card: Card | undefined) {
  const subject = card && Object.hasOwn(subjectArt, card.text) && subjectArt[card.text];
  return card && (extensionSubjectArt(card) ?? themedSubjectArt(card) ?? (subject ? artUrl(subject) : undefined));
}

/** Ambiguous subjects keep readable words on the board, with illustration in Aa. */
export function extensionReaderArtwork(card: Card): string | undefined {
  return extensionSubjectArt(card) ?? (!card.leader && extensionReaderOnly(card.category) ? subjectIllustration(card) : undefined);
}

function splitArtwork(card: Card, deal: Deal) {
  const pair = picturePair(deal, card.id);
  if (pair) return pair.illustration;
  const assembly = deal.hitapps?.assemblies.find(entry => entry.halves.includes(card.id));
  const image = assembly && deal.cards[assembly.card]?.image;
  return image ? illustrationUrl(image) : undefined;
}

/** Frozen memberships retain their original image metadata; the view is homogeneous. */
export function cardArtwork(card: Card, deal: Deal): string | undefined {
  const splitIllustration = splitArtwork(card, deal);
  if (splitIllustration) return splitIllustration;
  let art = categoryArt.get(deal);
  if (!art) {
    art = new Map();
    const themes = new Map<string, Card[]>();
    for (const member of Object.values(deal.cards)) {
      if (member.leader || textThemes.has(member.category) || extensionReaderOnly(member.category) || splitArtwork(member, deal)) continue;
      const group = themes.get(member.category) ?? [];
      group.push(member);
      themes.set(member.category, group);
    }
    for (const members of themes.values()) {
      const pictures = members.map(member => {
        const themed = themedSubjectArt(member);
        if (themed && !member.image) return undefined;
        return subjectIllustration(member);
      });
      if (!members.some(member => member.image) || !pictures.every((image): image is string => Boolean(image)) ||
          new Set(pictures).size !== pictures.length) continue;
      for (const [index, member] of members.entries()) art.set(member.id, pictures[index]);
    }
    categoryArt.set(deal, art);
  }
  return card.leader ? undefined : art.get(card.id);
}
