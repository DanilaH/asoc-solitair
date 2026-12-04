import { completedLevels } from '../progression';
import type { Save } from '../types';
import { creditEventReward, observeEvents } from './ledger';
import {
  claimTreasure, discardUnfulfilledTreasureRequest, observeTreasure, requestTreasureAd, settleEarnedTreasureAd,
  treasureRequest, type TreasureOrigin, type TreasureProgress, type TreasureSettlement,
} from './treasure';

export function observeTreasureSave(save: Save, now: number): TreasureProgress | undefined {
  const previous = save.events?.treasure;
  const progress = observeTreasure(previous ?? { archive: [] }, now, save.events?.clocks.local ?? 0, completedLevels(save));
  if (!previous && !progress.current) return;
  save.events ??= { schema: 1, events: [], clocks: {} };
  observeEvents(save, [], { localMs: now });
  save.events.treasure = progress;
  return progress;
}

function creditTreasure(save: Save, result: TreasureSettlement | undefined): TreasureSettlement | undefined {
  if (!save.events || !result) return;
  if (!creditEventReward(save, result.reward)) throw Error('Переполнен запас наград');
  save.events.treasure = result.progress;
  return result;
}

export function claimTreasureOnSave(save: Save, origin: TreasureOrigin, now: number): TreasureSettlement | undefined {
  const progress = observeTreasureSave(save, now);
  if (!progress) return;
  return creditTreasure(save, claimTreasure(progress, origin, now, save.events?.clocks.local ?? 0));
}

export function reserveTreasureOnSave(save: Save, origin: TreasureOrigin, opportunity: string, now: number): boolean {
  const progress = observeTreasureSave(save, now);
  if (!progress || !save.events) return false;
  const proposed = requestTreasureAd(progress, origin, opportunity, now, save.events.clocks.local ?? 0);
  if (proposed === progress) return false;
  save.events.treasure = proposed;
  return true;
}

export function settleTreasureOnSave(save: Save, opportunity: string, now: number): TreasureSettlement | undefined {
  const progress = observeTreasureSave(save, now);
  if (!progress) return;
  const request = treasureRequest(progress, opportunity);
  return request ? creditTreasure(save, settleEarnedTreasureAd(progress, request)) : undefined;
}

export function discardTreasureOnSave(save: Save, opportunity: string): boolean {
  const progress = save.events?.treasure;
  if (!progress || !save.events) return false;
  const request = treasureRequest(progress, opportunity);
  if (!request) return false;
  save.events.treasure = discardUnfulfilledTreasureRequest(progress, request);
  return true;
}
