/** Immutable text-only overlay, exact Code99 editorial package. No gameplay or asset changes. */
import type { Card } from '../domain/types';
import type { ExtensionRevision } from './campaign1000-codec';
import rawChanges from './campaign1000-data/editorial-r2.json' with { type: 'json' };
import rawHashes from './campaign1000-data/editorial-population-r2.json' with { type: 'json' };

type Editorial = { oldTitle: string; newTitle: string; members: Record<string, { text: string; explanation: string; oldExplanation: string }> };
const changes = rawChanges as Record<string, Editorial>;
type PopulationProof = readonly [original: string, editorial: string, changedCards: number];
const hashes = rawHashes as unknown as Readonly<Record<number, PopulationProof>>;
export function editorialPopulation(level: number): PopulationProof {
  const row = hashes[level];
  if (!row || !/^[a-f0-9]{64}$/.test(row[0]) || !/^[a-f0-9]{64}$/.test(row[1]) ||
      !Number.isSafeInteger(row[2]) || row[2] < 0 || Boolean(row[2]) !== (row[0] !== row[1]))
    throw Error('Missing editorial population proof L' + level);
  return row;
}
export const currentExtensionRevision = (level: number): ExtensionRevision => editorialPopulation(level)[2] ? 'r2' : 'r1';
export function editorialCards(level: number, original: Record<string, Card>, populationHash: string): Record<string, Card> {
  const [before, , expected] = editorialPopulation(level);
  if (before !== populationHash) throw Error('Original population mismatch L' + level);
  let changed = 0;
  const result = Object.fromEntries(Object.entries(original).map(([id, card]) => {
    const e = changes[card.category];
    let next = card;
    if (e) {
      if (card.leader) {
        if (card.text !== e.oldTitle) throw Error('Editorial leader mismatch ' + id);
        if (card.text !== e.newTitle) next = { ...card, text: e.newTitle };
      } else if (Object.hasOwn(e.members, card.text)) {
        const member = e.members[card.text];
        if (card.explanation !== member.oldExplanation) throw Error('Editorial member mismatch ' + id);
        next = { ...card, text: member.text, explanation: member.explanation };
      }
    }
    if (next !== card && (next.text !== card.text || next.explanation !== card.explanation)) changed++;
    return [id, next];
  }));
  if (changed !== expected) throw Error('Editorial change count mismatch L' + level);
  return result;
}
