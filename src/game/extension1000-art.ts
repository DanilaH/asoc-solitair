import type { Card } from '../domain/types';
import raw from './extension1000-art.json' with { type: 'json' };
export const extensionArtRows = raw as readonly {
  category: string; title: string; text: string; asset: string;
  presentation: 'board' | 'reader'; affectedLevels: number[];
}[];
const key = (category: string, text: string) => category + '|' + text;
const assets = new Map(extensionArtRows.map(row => [key(row.category,row.text), 'art/extension1000-r2/' + row.asset + '.svg']));
const readerOnly = new Set(extensionArtRows.filter(row => row.presentation === 'reader').map(row => row.category));
export const extensionReaderOnly = (category: string) => readerOnly.has(category);
export function extensionSubjectArt(card: Card) {
  return card.leader ? undefined : assets.get(key(card.category, card.text));
}
