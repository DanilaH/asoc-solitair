/** Presentation-only resources. Published deal URLs, IDs and save data stay intact. */
import { campaignCoreDealId } from '../config/hitapps-r4';
import { picturePair } from '../domain/puzzle-pairs';
import type { Card, Deal } from '../domain/types';
import subjectsByText from './subject-art.json' with { type: 'json' };
export const UI_ART = ['card-face', 'card-category', 'card-back-classic', 'card-back-diamonds', 'slot-tableau', 'slot-foundation', 'hint', 'undo', 'joker', 'coin', 'daily', 'cycle', 'looks', 'milestone', 'key', 'lock', 'lock-open', 'spark', 'ribbon', 'card-frozen', 'card-golden', 'rope-special', 'scissors-special', 'magnet-special', 'hammer-special'] as const;
const boardMaterials: Record<string, string> = {
  key: 'special-v1/key', lock: 'special-v1/lock', 'lock-open': 'special-v1/lock-open', joker: 'special-v1/joker',
  'card-frozen': 'special-v1/card-frozen', 'card-golden': 'special-v1/card-golden', 'rope-special': 'special-v1/rope',
  'scissors-special': 'special-v1/scissors', 'magnet-special': 'special-v1/magnet', 'hammer-special': 'special-v1/hammer-special',
  'card-back-classic': 'card-back-classic-012', 'card-back-diamonds': 'card-back-diamonds-012',
  'slot-tableau': 'card-slot-tableau-012', 'slot-foundation': 'card-slot-foundation-012',
};
export const artUrl = (name: string) => `art/generated/${boardMaterials[name] ?? name}.webp`;
const subjects = new Set(['cat', 'owl', 'octopus', 'turtle', 'pike', 'spruce', 'tulip', 'apple', 'carrot', 'bagel', 'lollipop', 'tea', 'cup', 'shirt', 'boot', 'cap', 'wardrobe', 'candle', 'vacuum', 'keyboard', 'soap', 'brick', 'book', 'eraser', 'drum', 'rope', 'bus', 'sailboat', 'helicopter', 'storm', 'triangle', 'hammer', 'pear']);
/** Legacy fruit/bird/tool images represent pear/owl/hammer, respectively. */
export function illustrationUrl(original: string): string {
  const name = original.split('/').at(-1)!.replace(/\.svg$/, '');
  const subject = ({ fruit: 'pear', bird: 'owl', tool: 'hammer' } as Record<string, string>)[name] ?? name;
  return subjects.has(subject) ? artUrl(subject) : original;
}
const categoryArt = new WeakMap<Deal, Map<string, string>>();
/** Frozen memberships retain their original image metadata; the view is homogeneous. */
export function cardArtwork(card: Card, deal: Deal): string | undefined {
  const splitIllustration = picturePair(deal, card.id)?.illustration;
  if (splitIllustration) return splitIllustration;
  const assembly = deal.hitapps?.assemblies.find(pair => pair.halves.includes(card.id));
  const assembledImage = assembly && deal.cards[assembly.card]?.image;
  if (assembledImage) return illustrationUrl(assembledImage);
  if (campaignCoreDealId(deal.id) && (deal.campaignLevel ?? 0) <= 15)
    return card.image && illustrationUrl(card.image);
  if (deal.tags?.includes('content8-beyond80')) return !card.leader && card.image ? illustrationUrl(card.image) : undefined;
  let art = categoryArt.get(deal);
  if (!art) {
    art = new Map();
    const wordsOnly = new Set(['books', 'building', 'drinks', 'weather']);
    for (const category of new Set(Object.values(deal.cards).map(c => c.category))) {
      const members = Object.values(deal.cards).filter(c => c.category === category && !c.leader);
      if (wordsOnly.has(category) || !members.some(c => c.image) || !members.every(c => (subjectsByText as Record<string, string>)[c.text])) continue;
      for (const member of members) art.set(member.id, artUrl((subjectsByText as Record<string, string>)[member.text]));
    }
    categoryArt.set(deal, art);
  }
  return card.leader ? undefined : art.get(card.id);
}
