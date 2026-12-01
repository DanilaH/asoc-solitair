import type { Card, Deal } from '../domain/types';
import { subjectIllustration } from '../game/art';
import { content8Cards, type Content8TopicSelection } from './content8-words';
import plan from './early-topics260.json' with { type: 'json' };

export const EARLY_TOPICS_POLICY = 'topics260-v1';
const suffix = /-topics260-v1(?=-m1$|$)/;
export const earlyTopicsSourceId = (id: string) => id.replace(suffix, '');
export const isEarlyTopicsDeal = (id: string) => suffix.test(id);
type TopicPlan = Readonly<Partial<Record<number, Readonly<Record<string, Content8TopicSelection['id']>>>>>;
export const earlyTopicsPlan = plan as TopicPlan;

/** New exact definitions share the physical seed and positional commands. */
export function earlyTopicsDeal(source: Deal): Deal {
  const replacements = earlyTopicsPlan[source.campaignLevel ?? 0];
  if (!replacements || !source.issuance255) return source;
  const state = source.initial.hitapps;
  if (!state) throw Error('Early topic source has no certified board: ' + source.id);
  const cards = { ...source.cards };
  for (const [current, replacement] of Object.entries(replacements)) {
    const group = Object.values(source.cards).filter(card => card.category === current);
    const members = group.filter(card => !card.leader);
    if (group.length !== members.length + 1 || !members.length || source.orderedSequences?.[current] ||
        Object.values(cards).some(card => card.category === replacement) ||
        group.some(card => {
          const native = state.cards[card.id];
          return !native || card.keyId || card.ordered || card.rank || native.kind !== (card.leader ? 0 : 1) ||
            native.order || native.bound || native.ice || native.puzzle || native.scissors || native.key || native.lock || native.gold ||
            source.hitapps?.assemblies.some(entry => entry.card === card.id || entry.halves.includes(card.id));
        })) throw Error('Cannot change certified theme ' + current + ' in ' + source.id);

    const authored = content8Cards([{ id: replacement, count: members.length }]);
    const artwork = members.map((_, index) => subjectIllustration(authored[replacement + '_' + (index + 1)]));
    const pictures = artwork.every(Boolean) && new Set(artwork).size === artwork.length;
    for (const [index, card] of members.entries()) {
      const next: Card = authored[replacement + '_' + (index + 1)];
      cards[card.id] = { ...next, id: card.id, ...(pictures && { image: artwork[index] }) };
    }
    const leader = group.find(card => card.leader)!;
    cards[leader.id] = { ...authored[replacement], id: leader.id };
  }
  return {
    ...source, id: source.id.replace(/(-m1)?$/, '-' + EARLY_TOPICS_POLICY + '$1'),
    version: source.version + 1, editorialStatus: 'topics260-v1-isomorphic-player-replay', cards,
  };
}
