import { LIVES_PREVIEW, LIVES_RULES } from '../campaign-lives';
import { BALANCE } from '../balance';
import { cozyCosmetics } from '../cozy-cosmetics';
import { dailyBonusState } from '../events/daily-bonus';
import { collectionView } from '../events/collection';
import { pendingTaskRewards, taskRewardState, type TaskPrize } from '../events/daily-tasks';
import { observeTreasure, treasureAction, treasureWindow, type TreasureOrigin } from '../events/treasure';
import { streakStatus, WIN_STREAK } from '../events/win-streak';
import { campaignCount, dayNumber, localDay } from '../meta';
import { dailyModeAvailable, dailyTasksAvailable, completedLevels } from '../progression';
import type { Save } from '../types';
import { DAY, HOUR, giftRewards, returnGiftTierAt, type Category, type GiftTier, type NotificationState } from './state';

export type NotificationRoute = 'daily' | 'bonus' | 'tasks' | 'treasure' | 'treasure-archive' | 'streak' |
  'collection' | 'workshop' | 'resume' | 'return' | 'gift' | 'lives';
export interface NotificationFact {
  reason: string;
  key: string;
  dedup: string;
  category: Category;
  route: NotificationRoute;
  target: string;
  priority: number;
  available: number;
  expires: number;
  major?: true;
  repeat?: true;
  values?: Record<string, string>;
  art?: string;
  civilDay?: string;
  comeback?: true;
  forecastTier?: GiftTier;
  entryExpires?: number;
  delivery?: false;
}
type Options = Pick<NotificationFact, 'major' | 'repeat' | 'values' | 'art' | 'civilDay' | 'comeback' | 'forecastTier' | 'entryExpires' | 'delivery'> &
  { available?: number; expires?: number; dedup?: string };
const major = { major: true } as const, repeat = { repeat: true } as const;
const plural = new Intl.PluralRules('ru');
export function notificationCount(n: number, one: string, few: string, many: string) {
  return `${n} ${{ one, few, many, other: many }[plural.select(n) as 'one' | 'few' | 'many' | 'other']}`;
}
const coins = (n: number) => notificationCount(n, 'монета', 'монеты', 'монет');
const hints = (n: number) => notificationCount(n, 'подсказка', 'подсказки', 'подсказок');
const undos = (n: number) => notificationCount(n, 'отмена', 'отмены', 'отмен');
const tasksLeft = (n: number) => notificationCount(n, 'задание', 'задания', 'заданий');
const prizeQuantity = {
  Coins: coins, MoveHint: hints, Undo: undos,
  Definition: (n: number) => notificationCount(n, 'определение', 'определения', 'определений'),
  Shuffle: (n: number) => notificationCount(n, 'перемешивание', 'перемешивания', 'перемешиваний'),
  Joker: (n: number) => notificationCount(n, 'джокер', 'джокера', 'джокеров'),
  Medals: (n: number) => notificationCount(n, 'медаль', 'медали', 'медалей'),
};
const rewardPhrase = (prizes: TaskPrize[]) => prizes.map(prize =>
  prize.kind === 'RandomBoostersChest' ? 'сундук' : prize.kind === 'CardBack' ? 'рубашка карт' :
    prizeQuantity[prize.kind](prize.quantity)).join(' + ');

export const treasureNotificationTarget = (origin: TreasureOrigin) => `${origin.start}:${origin.version}:${origin.item}`;
const treasureLegacyTarget = (origin: TreasureOrigin) => `${origin.start}:${origin.item}`;

// A legacy signed entry lacks the config version. Resolve it only when the
// saved right makes the old identity unambiguous.
export function matchTreasureNotification(origins: TreasureOrigin[], target: string) {
  const matches = origins.filter(origin =>
    target === treasureNotificationTarget(origin) || target === treasureLegacyTarget(origin));
  return matches.length === 1 ? matches[0] : undefined;
}

export function resolveTreasureEntry(save: Save, state: NotificationState, now: number,
    entry: Pick<NotificationFact, 'key' | 'reason' | 'target' | 'route' | 'expires'>) {
  if (!state.enabled || !state.categories.timed || now < state.lastPlay || now >= entry.expires ||
      now < (save.events?.clocks.local ?? 0) || entry.key !== entry.reason + ':' + entry.target ||
      !(entry.reason === 'treasure.chest' && entry.route === 'treasure' ||
        entry.reason === 'treasure.archive' && entry.route === 'treasure-archive')) return;
  const progress = observeTreasure(save.events?.treasure ?? { archive: [] }, now,
    save.events?.clocks.local ?? 0, completedLevels(save));
  const period = progress.current;
  const current = period && treasureAction(period, now, save.events?.clocks.local ?? 0);
  const archived = progress.archive.flatMap(row => row.kind === 'gift' ? [row.origin] : []);
  const origin = matchTreasureNotification(current?.kind === 'gift' ? [current.origin, ...archived] : archived, entry.target);
  if (!origin) return;
  const isCurrent = current?.kind === 'gift' && origin === current.origin;
  if (isCurrent && entry.reason === 'treasure.archive') return;
  const target = treasureNotificationTarget(origin);
  const reason = isCurrent ? 'treasure.chest' : 'treasure.archive';
  const route = isCurrent ? 'treasure' : 'treasure-archive';
  return { ...entry, reason, route, key: reason + ':' + target, target, category: 'timed',
    priority: 90, major: true, repeat: true, available: 0, dedup: 'treasure.chest:' + treasureLegacyTarget(origin) } satisfies NotificationFact;
}

export function notificationFacts(save: Save, state: NotificationState, now: number): NotificationFact[] {
  if (!state.enabled || now < state.lastPlay) return [];
  const facts: NotificationFact[] = [];
  const utc = new Date(now).toISOString().slice(0, 10);
  const activeUntil = state.lastPlay ? state.lastPlay + DAY : now + DAY;
  const endOfDay = (dayNumber(utc) + 1) * DAY;
  const add = (category: Category, reason: string, route: NotificationRoute, target: string, priority: number, options: Options = {}) => {
    if (!state.categories[category]) return;
    const { available = 0, expires = activeUntil, dedup, ...details } = options;
    if (expires <= now || available >= expires) return;
    const family = route === 'daily' ? 'daily' : reason === 'bonus.new' || reason === 'bonus.resume' ? 'bonus.round' :
      reason === 'tasks.current' || reason === 'tasks.near' ? 'tasks.day' : reason;
    facts.push({ category, reason, key: reason + ':' + target, dedup: dedup ?? family + ':' + target,
      route, target, priority, available, expires, ...details });
  };
  if (dailyModeAvailable(save) && state.categories.daily) {
    const daily = save.attempt.daily ? save.attempt : save.parked?.daily;
    const current = new Date(now);
    for (let offset = 0; offset < (state.explicitDaily ? 31 : 1); offset++) {
      const date = new Date(current.getFullYear(), current.getMonth(), current.getDate() + offset);
      const occurrence = localDay(date);
      if (save.meta?.dailyDates.includes(occurrence) || (save.meta?.lastDaily ?? '') >= occurrence) continue;
      const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
      const inProgress = daily?.daily?.dayId === occurrence && daily.board.phase === 'playing' && daily.telemetry?.started;
      const streak = save.meta?.lastDaily && dayNumber(occurrence) - dayNumber(save.meta.lastDaily) === 1 ? save.meta.dailyStreak + 1 : 0;
      const milestone = streak === 3 || streak > 0 && streak % 7 === 0;
      const milestoneValues = milestone ? {
        milestoneDay: String(streak),
        rewardPhrase: streak === 3 ? coins(BALANCE.meta.day3Coins) :
          coins(BALANCE.meta.day7Coins) + ' + ' + undos(BALANCE.meta.day7Undos),
      } : undefined;
      add('daily', milestone ? 'daily.milestone' : inProgress ? 'daily.resume' : 'daily.new', 'daily', occurrence,
        state.explicitDaily ? 110 : milestone ? 80 : 60,
        { available: date.getTime(), expires: state.explicitDaily ? next : Math.min(next, activeUntil),
          civilDay: occurrence, ...(milestoneValues && { values: milestoneValues }) });
    }
  }
  const bonus = dailyBonusState(save, now);
  if (bonus.canClaim && bonus.roundId) add('daily', 'bonus.ready', 'bonus', bonus.roundId, 90,
    { ...major, ...repeat, expires: now + 31 * DAY });
  else if (bonus.canStartRound || bonus.canReveal) add('daily', bonus.canReveal ? 'bonus.resume' : 'bonus.new', 'bonus', utc, 60,
    { expires: Math.min(endOfDay, activeUntil) });

  if (dailyTasksAvailable(save)) {
    const tasks = taskRewardState(save, now);
    const outstanding = (tasks.todayTotal ?? 0) - (tasks.todayCompleted ?? 0);
    if (tasks.clock === 'current' && outstanding > 0)
      add('rewards', outstanding === 1 ? 'tasks.near' : 'tasks.current', 'tasks', utc, outstanding === 1 ? 80 : 60,
        { expires: Math.min(endOfDay, activeUntil), values: { tasksLeft: tasksLeft(outstanding) } });
    if (tasks.clock !== 'future' && tasks.clock !== 'invalid') {
      for (const kind of ['task', 'milestone'] as const) {
        const reward = pendingTaskRewards(save).find(row => row.kind === kind);
        if (reward) add('rewards', kind === 'task' ? 'tasks.ready' : 'tasks.weekly', 'tasks', reward.key, 90,
          { ...major, ...repeat, expires: now + 31 * DAY, values: { rewardPhrase: rewardPhrase(reward.prizes) } });
      }
      const chest = Object.keys(save.dailyTasks?.inventory.weeklyChests ?? {}).sort()[0];
      if (chest) add('rewards', 'tasks.chest', 'tasks', chest, 90,
        { ...major, ...repeat, expires: now + 31 * DAY });
      const next = tasks.nextWeekAt;
      if (next && tasks.clock === 'current' && outstanding > 0 && tasks.nextDayAt === next)
        add('rewards', 'tasks.rollover', 'tasks', `week:${tasks.week?.startUtc}`, 100,
          { ...major, available: next - 6 * HOUR, expires: Math.min(next, activeUntil),
            values: { tasksLeft: tasksLeft(outstanding) } });
      if (next && tasks.nextDayAt === next && tasks.week?.days.length)
        add('rewards', 'tasks.weekstart', 'tasks', `week:${new Date(next).toISOString().slice(0, 10)}`, 80,
          { available: next, expires: Math.min(next + DAY, activeUntil) });
      const weekStart = next === undefined ? undefined : next - 7 * DAY;
      if (weekStart !== undefined && now < weekStart + DAY && save.dailyTasks?.weeks.some(week =>
        week.startUtc < utc && week.days.length))
        add('rewards', 'tasks.weekstart', 'tasks', `week:${utc}`, 80,
          { available: weekStart, expires: Math.min(weekStart + DAY, activeUntil) });
    }
  }

  const prefix = campaignCount(save), highWater = save.events?.clocks.local ?? 0;
  if (prefix >= 15 && now >= highWater) {
    const treasure = observeTreasure(save.events?.treasure ?? { archive: [] }, now, highWater, completedLevels(save));
    const period = treasure.current, window = treasureWindow(now), horizon = now + 31 * DAY;
    if (window && (!period || period.start <= window.start)) {
      if (window.start > (state.treasureSeen ?? 0))
        add('timed', 'treasure.start', 'treasure', String(window.start), 70,
          { ...major, available: window.start, expires: Math.min(window.start + DAY, activeUntil) });
      const next = treasureWindow(window.end);
      if (next) add('timed', 'treasure.start', 'treasure', String(next.start), 70,
        { ...major, available: next.start, expires: Math.min(next.start + DAY, activeUntil) });
    }
    const archived = treasure.archive.filter(row => row.kind === 'gift');
    const addArchived = (origin: TreasureOrigin, delivery: boolean, available?: number) =>
      add('timed', 'treasure.archive', 'treasure-archive', treasureNotificationTarget(origin), 90,
        { ...major, ...repeat, available, expires: horizon, dedup: 'treasure.chest:' + treasureLegacyTarget(origin),
          ...(!delivery && { delivery: false }) });
    const action = period && treasureAction(period, now, highWater);
    if (period && action?.kind === 'gift') {
      add('timed', 'treasure.chest', 'treasure', treasureNotificationTarget(action.origin), 90,
        { ...major, ...repeat, expires: period.end, entryExpires: horizon, dedup: 'treasure.chest:' + treasureLegacyTarget(action.origin) });
      // The native receiver can change phase while the WebView is closed.
      addArchived(action.origin, !archived.length, period.end);
    } else if (period && action?.kind === 'free') {
      const item = treasureNotificationTarget(action.origin);
      add('timed', 'treasure.free', 'treasure', item, 90, { ...major, expires: period.end });
      add('timed', 'treasure.expiry', 'treasure', item, 100,
        { ...major, available: period.end - DAY, expires: period.end });
    }
    // Only the oldest archive right is a delivery candidate. Other occurrences
    // validate live signed cards that were posted before that right rolled over.
    for (const [index, right] of archived.slice(0, 24).entries()) addArchived(right.origin, index === 0);
  }
  const streak = save.meta?.winStreak, stage = streakStatus(save);
  if (streak && stage.ready) {
    const prize = WIN_STREAK[streak.claimed % WIN_STREAK.length];
    const values = stage.ready === 1 ? { rewardPhrase: [coins(prize.coins), ...(prize.hints ? [hints(prize.hints)] : [])].join(' + ') } :
      { rewardPhrase: notificationCount(stage.ready, 'награда', 'награды', 'наград') + ' за серию' };
    add('rewards', 'streak.ready', 'streak', String(streak.claimed), 90, { ...major, ...repeat, expires: now + 31 * DAY, values });
  }
  if (streak?.progress && stage.goal - stage.progress === 1)
    add('rewards', 'streak.near', 'streak', String(streak.earned), 80);

  if (state.categories.rewards && prefix >= 9) {
    const view = collectionView(save);
    if (view.claim) {
      const { kind, id } = view.claim;
      add('rewards', kind === 'final' ? 'collection.finale' : `collection.${kind}`, 'collection', id, 90,
        { ...major, ...repeat, expires: now + 31 * DAY, art: kind === 'final' ? 'collection.finale' :
          `collection.${id}${kind === 'album' ? '-G' : ''}`,
          ...(kind !== 'final' && { values: { workName: (kind === 'picture' ? view.picture : view.album)?.title ?? '' } }) });
    } else if (view.readyToSpend && view.picture)
      add('rewards', 'collection.fragment', 'collection', `${view.picture.id}:${view.mask}`, 40,
        { art: `collection.${view.picture.id}`, values: { workName: view.picture.title } });
  }

  for (const cosmetic of cozyCosmetics) {
    const remaining = cosmetic.clears - prefix;
    const values = { cosmeticName: cosmetic.title };
    if (remaining <= 0 && cosmetic.clears > state.workshopSeen && save.settings.cozyCosmetic !== cosmetic.id)
      add('rewards', 'cosmetic.unlocked', 'workshop', cosmetic.id, 90, { ...major, values, art: `cosmetic.${cosmetic.id}` });
    if (remaining === 1 || remaining === 2)
      add('rewards', 'cosmetic.near', 'workshop', cosmetic.id, 80,
        { values: { ...values, winsPhrase: remaining === 1 ? 'одна первая победа' : 'две первые победы' }, art: `cosmetic.${cosmetic.id}` });
  }

  const lives = save.campaignLives, refill = state.lifeCycle;
  if (LIVES_PREVIEW && lives && refill && !lives.pending) {
    const forecast = lives.refillAt === undefined ? lives.remaining === LIVES_RULES.max :
      lives.refillAt + (LIVES_RULES.max - lives.remaining - 1) * LIVES_RULES.refillMs === refill.fullAt;
    if (forecast) add('rewards', 'lives.refill', 'lives', String(refill.fullAt), 60,
      { available: refill.fullAt, expires: Math.min(refill.fullAt + DAY, activeUntil) });
  }

  const resumed = [save.attempt, save.parked?.campaign, save.parked?.daily].find(item =>
    item?.board.phase === 'playing' && item.telemetry?.started);
  if (resumed && state.lastPlay) add('return', 'resume.saved', 'resume', resumed.id, 40);
  if (state.gift) add('return', 'return.gift', 'gift', String(state.gift.episode), 85,
    { comeback: true, expires: now + 31 * DAY, values: { giftContents: giftRewards[state.gift.tier].label } });
  else if (state.lastPlay) for (const age of [1, 3, 7, 14, 30] as const) {
    const available = state.lastPlay + age * DAY;
    const forecastTier = state.playClock && returnGiftTierAt(save, state, available);
    add('return', `return.d${age}`, 'return', String(state.lastPlay), 20,
      { comeback: true, available, expires: available + DAY,
        ...(forecastTier && { forecastTier, values: { giftContents: giftRewards[forecastTier].label } }) });
  }
  return facts;
}
