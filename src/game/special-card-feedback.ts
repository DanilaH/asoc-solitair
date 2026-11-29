import type { Board, Deal } from '../domain/types';
import { isBoundCard } from '../domain/bound-cards';
import { frozenLayers } from '../domain/frozen-cards';
import { isPictureJoined } from '../domain/puzzle-pairs';
import { activeLocker } from '../domain/hitapps-rules';

export type SpecialCardCue =
  | { kind: 'thaw' | 'join' | 'unlock' | 'key' | 'gold' | 'booster'; id: string }
  | { kind: 'cut'; id: string; underIce: boolean };

/** Only changes caused by a committed transfer are presented. */
export function specialCardCues(before: Board, after: Board, deal: Deal): SpecialCardCue[] {
  const cues: SpecialCardCue[] = [];
  for (const id of Object.keys(deal.frozen?.layers ?? {})) {
    if (after.faceUp.includes(id) && frozenLayers(after, deal, id) < frozenLayers(before, deal, id))
      cues.push({ kind: 'thaw', id });
  }
  for (const id of Object.keys(deal.bound?.scissorsByCard ?? {})) {
    if (after.faceUp.includes(id) && isBoundCard(before, deal, id) && !isBoundCard(after, deal, id))
      cues.push({ kind: 'cut', id, underIce: frozenLayers(before, deal, id) > 0 });
  }
  for (const pair of deal.puzzle?.pairs ?? []) {
    if (!isPictureJoined(before, pair) && isPictureJoined(after, pair))
      cues.push({ kind: 'join', id: pair.top });
  }
  // Ordinary Rules4 owns independent per-card modifiers. The legacy preview
  // projection above must not silently leave the shipped game without effects.
  if (before.hitapps && after.hitapps) {
    for (const [id, old] of Object.entries(before.hitapps.cards)) {
      const now = after.hitapps.cards[id];
      if (!now || !after.faceUp.includes(id) && !before.faceUp.includes(id)) continue;
      if (now.ice < old.ice) cues.push({ kind: 'thaw', id });
      if (old.bound === 2 && now.bound !== 2) cues.push({ kind: 'cut', id, underIce: old.ice > 0 });
      if (activeLocker(old) && !activeLocker(now)) cues.push({ kind: 'unlock', id });
      if (old.key && !old.key.used && now.key?.used) cues.push({ kind: 'key', id });
      if (old.gold && now.gold && !old.gold.activated && now.gold.activated) cues.push({ kind: 'gold', id });
      if ((old.kind === 5 || old.kind === 6) && !before.hitapps.spent.includes(id) && after.hitapps.spent.includes(id))
        cues.push({ kind: 'booster', id });
    }
    for (const assembly of deal.hitapps?.assemblies ?? []) {
      if (!before.hitapps.spent.includes(assembly.halves[0]) && after.hitapps.spent.includes(assembly.halves[0]))
        cues.push({ kind: 'join', id: assembly.card });
    }
  }
  for (const id of deal.golden?.ids ?? []) {
    if (!before.collected.includes(id) && after.collected.includes(id)) cues.push({ kind: 'gold', id });
  }
  return cues.filter((cue, index) => cues.findIndex(other => other.kind === cue.kind && other.id === cue.id) === index);
}
