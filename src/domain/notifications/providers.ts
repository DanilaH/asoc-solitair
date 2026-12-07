import { LIVES_PREVIEW, LIVES_RULES } from '../campaign-lives';
import { cozyCosmetics } from '../cozy-cosmetics';
import { dailyBonusState } from '../events/daily-bonus';
import { collectionView } from '../events/collection';
import { pendingTaskRewards, taskRewardState } from '../events/daily-tasks';
import { treasureAction, treasureWindow } from '../events/treasure';
import { streakStatus } from '../events/win-streak';
import { campaignCount, dayNumber, localDay } from '../meta';
import { dailyModeAvailable, dailyTasksAvailable } from '../progression';
import type { Save } from '../types';
import { DAY, giftRewards, type Category, type NotificationState } from './state';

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
}
type Options = Pick<NotificationFact, 'major' | 'repeat' | 'values' | 'art' | 'civilDay' | 'comeback'> &
  { available?: number; expires?: number };
const major = { major: true } as const, repeat = { repeat: true } as const;
const firstWins = (n: number) => n === 1 ? '1 первая победа' : '2 первые победы';

export function notificationFacts(save: Save, state: NotificationState, now: number): NotificationFact[] {
  if (!state.enabled || now < state.lastPlay) return [];
  const facts: NotificationFact[] = [], hour = 3_600_000;
  const day = localDay(new Date(now)), utc = new Date(now).toISOString().slice(0, 10);
  const activeUntil = state.lastPlay ? state.lastPlay + DAY : now + DAY;
  const endOfDay = (dayNumber(utc) + 1) * DAY;
  const add = (category: Category, reason: string, route: NotificationRoute, target: string, priority: number, options: Options = {}) => {
    if (!state.categories[category]) return;
    const { available = 0, expires = activeUntil, ...details } = options;
    if (expires <= now || available >= expires) return;
    const family = route === 'daily' ? 'daily' : reason === 'bonus.new' || reason === 'bonus.resume' ? 'bonus.round' :
      reason === 'tasks.current' || reason === 'tasks.near' ? 'tasks.day' : reason;
    facts.push({ category, reason, key: reason + ':' + target, dedup: family + ':' + target,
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
      add('daily', milestone ? 'daily.milestone' : inProgress ? 'daily.resume' : 'daily.new', 'daily', occurrence,
        state.explicitDaily ? 110 : milestone ? 80 : 60,
        { available: date.getTime(), expires: state.explicitDaily ? next : Math.min(next, activeUntil), civilDay: occurrence });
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
        { expires: Math.min(endOfDay, activeUntil) });
    if (tasks.clock !== 'future') {
      for (const kind of ['task', 'milestone'] as const) {
        const reward = pendingTaskRewards(save).find(row => row.kind === kind);
        if (reward) add('rewards', kind === 'task' ? 'tasks.ready' : 'tasks.weekly', 'tasks', reward.key, 90,
          { ...major, ...repeat, expires: now + 31 * DAY });
      }
      const chest = Object.keys(save.dailyTasks?.inventory.weeklyChests ?? {}).sort()[0];
      if (chest) add('rewards', 'tasks.chest', 'tasks', chest, 90,
        { ...major, ...repeat, expires: now + 31 * DAY });
      const next = tasks.nextWeekAt;
      if (next && tasks.clock === 'current' && outstanding > 0 && tasks.nextDayAt === next)
        add('rewards', 'tasks.rollover', 'tasks', `week:${tasks.week?.startUtc}`, 100,
          { ...major, available: next - 6 * hour, expires: Math.min(next, activeUntil) });
    }
  }

  const prefix = campaignCount(save), treasure = save.events?.treasure, period = treasure?.current;
  if (prefix >= 15 && now >= (save.events?.clocks.local ?? 0)) {
    const window = treasureWindow(now);
    if (window && (!period || period.start <= window.start)) {
      if (window.start > (state.treasureSeen ?? 0))
        add('timed', 'treasure.start', 'treasure', String(window.start), 70,
          { ...major, available: window.start, expires: Math.min(window.start + DAY, activeUntil) });
      const next = treasureWindow(window.end);
      if (next) add('timed', 'treasure.start', 'treasure', String(next.start), 70,
        { ...major, available: next.start, expires: Math.min(next.start + DAY, activeUntil) });
    }
    if (period) {
      const action = treasureAction(period, now, save.events?.clocks.local ?? 0);
      if (action?.kind === 'free' || action?.kind === 'gift') {
        const item = `${period.start}:${action.origin.item}`;
        add('timed', action.kind === 'gift' ? 'treasure.chest' : 'treasure.free', 'treasure', item, 90,
          { ...major, expires: action.kind === 'gift' ? now + 31 * DAY : period.end, ...(action.kind === 'gift' && repeat) });
        if (action.kind === 'free') add('timed', 'treasure.expiry', 'treasure', item, 100,
          { ...major, available: period.end - DAY, expires: period.end });
      }
    }
    const archived = treasure?.archive.find(row => row.kind === 'gift');
    if (archived?.kind === 'gift') add('timed', 'treasure.archive', 'treasure-archive',
      `${archived.origin.start}:${archived.origin.item}`, 90, { ...major, ...repeat, expires: now + 31 * DAY });
  }
  const streak = save.meta?.winStreak, stage = streakStatus(save);
  if (streak && stage.ready) add('rewards', 'streak.ready', 'streak', String(streak.claimed), 90,
    { ...major, ...repeat, expires: now + 31 * DAY });
  if (streak?.progress && stage.goal - stage.progress === 1)
    add('rewards', 'streak.near', 'streak', String(streak.earned), 80);

  if (state.categories.rewards && prefix >= 9) {
    const view = collectionView(save);
    if (view.claim) {
      const { kind, id } = view.claim;
      add('rewards', kind === 'final' ? 'collection.finale' : `collection.${kind}`, 'collection', id, 90,
        { ...major, ...repeat, expires: now + 31 * DAY, art: kind === 'final' ? 'collection.finale' :
          `collection.${id}${kind === 'album' ? '-G' : ''}` });
    } else if (view.readyToSpend && view.picture)
      add('rewards', 'collection.fragment', 'collection', `${view.picture.id}:${view.mask}`, 40, { art: `collection.${view.picture.id}` });
  }

  for (const cosmetic of cozyCosmetics) {
    const remaining = cosmetic.clears - prefix;
    const values = { cosmeticName: cosmetic.title };
    if (remaining <= 0 && cosmetic.clears > state.workshopSeen && save.settings.cozyCosmetic !== cosmetic.id)
      add('rewards', 'cosmetic.unlocked', 'workshop', cosmetic.id, 90, { ...major, values, art: `cosmetic.${cosmetic.id}` });
    if (remaining === 1 || remaining === 2)
      add('rewards', 'cosmetic.near', 'workshop', cosmetic.id, 80,
        { values: { ...values, winsPhrase: firstWins(remaining) }, art: `cosmetic.${cosmetic.id}` });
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
    add('return', `return.d${age}`, 'return', String(state.lastPlay), 20,
      { comeback: true, available, expires: available + DAY });
  }
  return facts;
}
