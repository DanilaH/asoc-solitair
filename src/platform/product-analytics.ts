import { collectionBalance } from '../domain/events/collection';
import { boardRules } from '../domain/engine';
import { definitionCount } from '../domain/reward-offers';
import { LIVES_RULES } from '../domain/campaign-lives';
import type { Attempt, Deal, Save } from '../domain/types';
import type { ProductEvent } from './analytics';
import { stageCommitted, type CommittedEvent } from './committed-analytics';

type Params = CommittedEvent['params'];
export const emptyAttemptCounts = () => ({
  transfers: 0, draws: 0, recycles: 0, rejected: 0, helpers: 0, continues: 0, restarts: 0,
  failures: 0, wins: 0, partial: false,
});
export type AttemptCounts = ReturnType<typeof emptyAttemptCounts>;
export function attemptCounts(attempt: Attempt): AttemptCounts {
  const telemetry = attempt.telemetry ??= { started: false, finished: false, activeMs: 0 };
  return telemetry.counts ??= { ...emptyAttemptCounts(), partial: telemetry.started };
}
export function analyticsContext(save: Save, deal: Deal | undefined, sessionId: string, activeMs: number, attempt = save.attempt): Params {
  const policy = attempt.issuance?.policy ?? deal?.issuance255?.policy;
  return {
    schema: 2, mode: attempt.daily ? 'daily' : 'campaign', attemptId: attempt.id, dealId: attempt.dealId, sessionId,
    rulesVersion: boardRules(attempt.board), contentVersion: attempt.daily?.contentVersion ?? deal?.version ?? save.contentVersion,
    balanceVersion: attempt.victory?.balanceVersion ?? save.balanceVersion, movesLeft: attempt.board.movesLeft ?? -1, activeMs,
    difficulty: deal?.difficultyTier ?? 'normal',
    ...(!attempt.daily && deal?.campaignLevel !== undefined && { level: deal.campaignLevel }),
    ...(attempt.daily && { dayId: attempt.daily.dayId }),
    ...(policy && { issuancePolicy: policy }),
  };
}
export function attemptSummary(attempt: Attempt, deal: Deal | undefined, rejected = 0): Params {
  const { transfers, draws, recycles, helpers, continues, restarts, partial, rejected: savedRejected } =
    attempt.telemetry?.counts ?? { ...emptyAttemptCounts(), partial: Boolean(attempt.telemetry?.started) };
  const budget = deal?.initial.movesLeft;
  return { transfers, draws, recycles, helpers, continues, restarts, partial, rejected: savedRejected + rejected,
    ...(budget !== null && budget !== undefined && { initialBudget: budget }) };
}
export function issuanceDetails(attempt: Attempt, deal: Deal, reason: 'first' | 'daily' | 'replay' | 'retry' | 'redeal'): Params {
  const issuance = attempt.issuance, base = issuance?.baseBudget ?? deal.issuance255?.baseBudget;
  const effective = issuance?.effectiveBudget ?? deal.initial.movesLeft;
  return { reason, variant: deal.id,
    ...(issuance && { baseId: issuance.baseId, source: issuance.source }),
    ...(base !== undefined && base !== null && { baseBudget: base }),
    ...(effective !== null && { effectiveBudget: effective }),
    ...(deal.campaignProfile ? { adaptation: deal.campaignProfile } : deal.adaptive ? { adaptation: deal.adaptive.direction } : base !== null && base !== undefined && effective !== base ?
      { adaptation: 'budget_adjusted' } : {}),
    ...(attempt.director && { attemptIndex: attempt.director.restarts + 1 }),
  };
}
export type ResourceMethod = 'free' | 'coins' | 'rewarded' | 'earned' | 'legacy';
export type Account = ReturnType<typeof balances>;
export function balances(save: Save) {
  return {
    puzzles: collectionBalance(save), coins: save.profile.coins, hints: save.profile.hints, undos: save.profile.undos, jokers: save.profile.jokers,
    lives: save.campaignLives?.remaining ?? LIVES_RULES.max,
    life_credits: save.campaignLives?.earnedCredits ?? 0,
    continue_credits: (save.platform?.continueCredits ?? 0) +
      (save.platform?.continueVideos?.quotes.filter(quote => quote.status === 'credit').length ?? 0),
    foundation_credits: save.platform?.bonusSlotCredits?.foundation ?? 0,
    tableau_credits: save.platform?.bonusSlotCredits?.tableau ?? 0,
    definition: definitionCount(save),
    shuffle: save.dailyTasks?.inventory.shuffles ?? 0,
    chest_keys: save.dailyTasks?.inventory.chestKeys.length ?? 0,
    random_joker_right: save.randomJokers?.grants.filter(grant => !grant.consumed).length ?? 0,
    unlimited_right: [save.attempt, ...Object.values(save.parked ?? {})].filter(attempt =>
      attempt?.unlimitedAccess && !attempt.unlimitedAccess.consumed && !attempt.unlimitedAccess.expired).length,
  };
}
export type Split = { resource: keyof Account; source: string; delta: number; method?: ResourceMethod };
export function resourceChanges(before: Account, after: Account, transactionId: string, source: string, method: ResourceMethod,
    split: readonly Split[] = []): Params[] {
  const rows: Params[] = [];
  for (const resource of Object.keys(before) as (keyof Account)[]) {
    let balance = before[resource];
    const emit = (delta: number, reason: string, channel: ResourceMethod) => {
      if (!delta) return;
      rows.push({ resource, source: reason, delta, balanceBefore: balance, balanceAfter: balance + delta, method: channel, transactionId });
      balance += delta;
    };
    for (const item of split) if (item.resource === resource) emit(item.delta, item.source, item.method ?? method);
    emit(after[resource] - balance, source, method);
  }
  return rows;
}
export function hasCommittedReward(changes: readonly Params[], openedSlot = false, grantedTheme = false): boolean {
  return openedSlot || grantedTheme || changes.some(row => Number(row.delta) > 0);
}
export function stageProduct(save: Save, event: ProductEvent, context: Params, extra: Params, id: string) {
  stageCommitted(save, event, { ...context, ...extra }, id);
}

export function metaTransitions(before: Save, after: Save, source: string): Params[] {
  const result: Params[] = [];
  const add = (feature: string, action: string, itemId: string) => result.push({ feature, action, itemId });
  const bonus = after.dailyBonus;
  if (bonus && bonus.roundId !== before.dailyBonus?.roundId) add('daily_bonus', 'started', bonus.roundId);
  if (bonus?.claimed && !before.dailyBonus?.claimed) add('daily_bonus', 'claimed', bonus.roundId);
  for (const week of after.dailyTasks?.weeks ?? []) {
    const previous = before.dailyTasks?.weeks.find(item => item.startUtc === week.startUtc);
    for (const day of week.days) {
      const previousDay = previous?.days.find(item => item.utc === day.utc);
      for (const task of day.tasks) {
        const old = previousDay?.tasks.find(item => item.id === task.id);
        if (task.progress >= task.target && (old?.progress ?? 0) < task.target) add('daily_task', 'completed', `${day.utc}:${task.id}`);
        if (task.claimed && !old?.claimed) add('daily_task', 'claimed', `${day.utc}:${task.id}`);
      }
    }
    for (const id of week.claimedMilestones) if (!previous?.claimedMilestones.includes(id))
      add('weekly_milestone', 'claimed', `${week.startUtc}:${id}`);
  }
  if (source === 'weekly_chest') {
    for (const id of Object.keys(before.dailyTasks?.inventory.weeklyChests ?? {}))
      if (!after.dailyTasks?.inventory.weeklyChests?.[id]) add('weekly_chest', 'claimed', id);
  }
  const streak = after.meta?.winStreak;
  if (streak && streak.claimed > (before.meta?.winStreak?.claimed ?? 0))
    add('win_streak', 'claimed', String(streak.claimed));
  if ((after.meta?.cycles ?? 0) > (before.meta?.cycles ?? 0)) add('win_cycle', 'completed', String(after.meta?.cycles));
  for (const prize of after.attempt.id === before.attempt.id && before.attempt.board.phase !== 'won'
    && after.attempt.board.phase === 'won' ? after.attempt.payout ?? [] : []) {
    if (['campaign_milestone', 'daily_streak_milestone', 'campaign_win_cycle'].includes(prize.reason))
      add(prize.reason, 'claimed', prize.key);
  }
  for (const key of ['palette', 'cardBack'] as const) if (before.settings[key] !== after.settings[key] && after.settings[key])
    add('cosmetics', 'selected', after.settings[key]);
  return result;
}
