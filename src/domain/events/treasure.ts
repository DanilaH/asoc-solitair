import type { EventReward } from './ledger';

export const TREASURE_VERSION = 3;
export const TREASURE_UNLOCK_WINS = 15;
export const TREASURE_EPOCH = Date.UTC(2026, 10, 30);
export const TREASURE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const stepGains = [1, 2, 1, 2, 1, 2, 1] as const;
const giftTargets = [4, 6] as const;
const rewardKeys = ['coins', 'hints', 'undos', 'jokers'] as const;
const coins = (amount: number) => ({ coins: amount });

export interface TreasureConfig {
  id: string;
  name: string;
  version: number;
  bundleLimit: 3 | 5;
  steps: readonly { id: string; kind: 'free' | 'rewarded'; gain: number; reward: Readonly<EventReward> }[];
  gifts: readonly { id: string; target: number; reward: Readonly<EventReward> }[];
}

function config(id: string, name: string, steps: readonly EventReward[], gifts: readonly EventReward[]): TreasureConfig {
  return {
    id, name, version: TREASURE_VERSION, bundleLimit: 3,
    steps: stepGains.map((gain, position) => ({
      id: `${id}-s${position + 1}`, kind: position % 2 ? 'rewarded' : 'free', gain, reward: steps[position],
    })),
    gifts: giftTargets.map((target, position) => ({ id: `${id}-g${position + 1}`, target, reward: gifts[position] })),
  };
}

export const TREASURE_CONFIGS: readonly TreasureConfig[] = [
  config('coins', 'Золотая тропа', [coins(50), coins(300), coins(50), coins(400), coins(50), coins(250), coins(50)],
    [coins(100), { coins: 200, undos: 1 }]),
  config('helpers', 'Дары мастера', [coins(25), { hints: 1 }, coins(25), { coins: 175, undos: 1 }, coins(25), coins(100), coins(25)],
    [coins(100), { jokers: 1 }]),
  config('mixed', 'Богатый клад', [coins(50), { coins: 150, undos: 1 }, coins(50), { coins: 150, hints: 1 }, coins(50), coins(200), coins(100)],
    [coins(100), { coins: 100, hints: 1 }]),
];

const positiveSafe = (value: number) => Number.isSafeInteger(value) && value > 0;
const validTime = (value: number) => Number.isSafeInteger(value) && value >= 0 && value <= 8.64e15 - TREASURE_WEEK_MS;

export function validTreasureConfig(config: TreasureConfig): boolean {
  if (!config?.id || !config.name || !positiveSafe(config.version) || (config.bundleLimit !== 3 && config.bundleLimit !== 5) ||
    !Array.isArray(config.steps) || !config.steps.length || !Array.isArray(config.gifts) || !config.gifts.length) return false;
  const identities = new Set<string>();
  const totals = new Map<string, number>();
  for (const row of [...config.steps, ...config.gifts]) {
    if (!row?.id || identities.has(row.id) || !row.reward) return false;
    identities.add(row.id);
    const entries = Object.entries(row.reward);
    if (!entries.length || entries.length > config.bundleLimit) return false;
    for (const [key, amount] of entries) {
      if (!rewardKeys.some(resource => resource === key) || !positiveSafe(amount)) return false;
      const total = (totals.get(key) ?? 0) + amount;
      if (!positiveSafe(total)) return false;
      totals.set(key, total);
    }
  }
  if (config.gifts.some(gift => !positiveSafe(gift.target))) return false;
  let progress = 0;
  let giftIndex = 0;
  for (const step of config.steps) {
    if (!positiveSafe(step.gain) || (step.kind !== 'free' && step.kind !== 'rewarded')) return false;
    progress += step.gain;
    const target = config.gifts[giftIndex]?.target;
    if (target === undefined || !positiveSafe(progress) || progress > target) return false;
    if (progress === target) {
      progress = 0;
      giftIndex++;
    }
  }
  return giftIndex === config.gifts.length;
}

export interface TreasureWindow {
  start: number;
  end: number;
  config: TreasureConfig;
}

export function treasureWindow(now: number): TreasureWindow | undefined {
  if (!validTime(now)) return;
  const week = Math.floor((now - TREASURE_EPOCH) / TREASURE_WEEK_MS);
  const start = TREASURE_EPOCH + week * TREASURE_WEEK_MS;
  const index = ((week % TREASURE_CONFIGS.length) + TREASURE_CONFIGS.length) % TREASURE_CONFIGS.length;
  return { start, end: start + TREASURE_WEEK_MS, config: TREASURE_CONFIGS[index] };
}

export interface TreasureOrigin {
  start: number;
  version: number;
  item: string;
}

interface TreasureRequest extends TreasureOrigin { opportunity: string }

export interface TreasurePeriod extends TreasureWindow {
  step: number;
  gift: number;
  progress: number;
  pending?: TreasureRequest;
}

export interface TreasureProgress {
  current?: TreasurePeriod;
  archive: readonly TreasurePeriod[];
}

export type TreasureAction =
  | { kind: 'free' | 'rewarded'; origin: TreasureOrigin; reward: Readonly<EventReward> }
  | { kind: 'gift'; origin: TreasureOrigin; reward: Readonly<EventReward> };

export interface TreasureSettlement {
  progress: TreasureProgress;
  origin: TreasureOrigin;
  reward: Readonly<EventReward>;
}

const originFor = (period: TreasurePeriod, item: string): TreasureOrigin =>
  ({ start: period.start, version: period.config.version, item });
const sameOrigin = (left: TreasureOrigin, right: TreasureOrigin) =>
  left.start === right.start && left.version === right.version && left.item === right.item;

function readyGift(period: TreasurePeriod) {
  const gift = period.config.gifts[period.gift];
  return gift && period.progress === gift.target ? gift : undefined;
}

function outstanding(period: TreasurePeriod): boolean {
  return Boolean(readyGift(period) || period.pending);
}

// The caller supplies the shared event clock's persisted high-water mark.
export function observeTreasure(progress: TreasureProgress, now: number, highWater: number, campaignWins: number): TreasureProgress {
  if (!validTime(highWater) || !validTime(now) || now < highWater) return progress;
  const window = treasureWindow(now);
  if (!window || (progress.current && progress.current.start >= window.start)) return progress;
  const eligible = Number.isSafeInteger(campaignWins) && campaignWins >= TREASURE_UNLOCK_WINS;
  if (!progress.current && !eligible) return progress;
  const archive = progress.current && outstanding(progress.current) ? [...progress.archive, progress.current] : progress.archive;
  return { archive, current: eligible ? { ...window, config: structuredClone(window.config), step: 0, gift: 0, progress: 0 } : undefined };
}

export function treasureAction(period: TreasurePeriod, now: number, highWater: number): TreasureAction | undefined {
  const gift = readyGift(period);
  if (gift) return { kind: 'gift', origin: originFor(period, gift.id), reward: gift.reward };
  const next = period.config.steps[period.step];
  if (!next || period.pending || !validTime(now) || !validTime(highWater) ||
      now < highWater || now < period.start || now >= period.end) return;
  return { kind: next.kind, origin: originFor(period, next.id), reward: next.reward };
}

export function requestTreasureAd(progress: TreasureProgress, origin: TreasureOrigin, opportunity: string, now: number,
  highWater: number): TreasureProgress {
  const period = progress.current;
  if (!period || !opportunity) return progress;
  const action = treasureAction(period, now, highWater);
  if (action?.kind !== 'rewarded' || !sameOrigin(origin, action.origin)) return progress;
  return { ...progress, current: { ...period, pending: { ...action.origin, opportunity } } };
}

function updatePeriod(progress: TreasureProgress, period: TreasurePeriod, update: TreasurePeriod): TreasureProgress {
  if (progress.current === period) return { ...progress, current: update };
  return { ...progress, archive: outstanding(update)
    ? progress.archive.map(row => row === period ? update : row)
    : progress.archive.filter(row => row !== period) };
}

function settleStep(period: TreasurePeriod): TreasurePeriod {
  return { ...period, pending: undefined, step: period.step + 1, progress: period.progress + period.config.steps[period.step].gain };
}

export function claimTreasure(progress: TreasureProgress, origin: TreasureOrigin, now: number, highWater: number): TreasureSettlement | undefined {
  const period = [progress.current, ...progress.archive].find(row => row?.start === origin.start);
  if (!period) return;
  const action = treasureAction(period, now, highWater);
  if (!action || !sameOrigin(action.origin, origin) || action.kind === 'rewarded') return;
  if (action.kind === 'free' && period !== progress.current) return;
  const result = action.kind === 'gift' ? { ...period, progress: 0, gift: period.gift + 1 } : settleStep(period);
  return { progress: updatePeriod(progress, period, result), origin: action.origin, reward: action.reward };
}

// Only the existing native journal may construct an earned receipt for this command.
export function settleEarnedTreasureAd(progress: TreasureProgress, receipt: TreasureOrigin & { opportunity: string }): TreasureSettlement | undefined {
  const period = [progress.current, ...progress.archive].find(row => row?.start === receipt.start);
  if (!period?.pending || !sameOrigin(period.pending, receipt) || period.pending.opportunity !== receipt.opportunity) return;
  const step = period.config.steps[period.step];
  if (step?.kind !== 'rewarded' || !sameOrigin(originFor(period, step.id), receipt)) return;
  const origin = originFor(period, step.id);
  return { progress: updatePeriod(progress, period, settleStep(period)), origin, reward: step.reward };
}

// A definitive SDK no-earn outcome is distinct from an elapsed callback wait.
export function discardUnfulfilledTreasureRequest(progress: TreasureProgress, request: TreasureOrigin & { opportunity: string }): TreasureProgress {
  const period = [progress.current, ...progress.archive].find(row => row?.start === request.start);
  if (!period?.pending || !sameOrigin(period.pending, request) || period.pending.opportunity !== request.opportunity) return progress;
  return updatePeriod(progress, period, { ...period, pending: undefined });
}
