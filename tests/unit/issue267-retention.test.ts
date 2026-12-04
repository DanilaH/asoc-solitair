import { expect, it } from 'vitest';
import { scheduleCampaignTaskDay } from '../../src/app/campaign-task-day';
import { campaignDeals, selectCampaignDeal } from '../../src/content/campaign';
import { CAMPAIGN_META } from '../../src/config/campaign-meta';
import { dailyForCurriculum } from '../../src/content/daily';
import { beginDeal } from '../../src/domain/campaign';
import { dispatch, freshSave } from '../../src/domain/engine';
import { M2_BONUS_CATALOG, claimDailyBonus, openDailyBonusRound, revealDailyBonusCard, validDailyBonus } from '../../src/domain/events/daily-bonus';
import { M2_WEEK_CATALOG, acceptedTaskSignals, claimTask, claimTaskMilestone, recordTaskSignal, updatePreviewTasks, validDailyTasks } from '../../src/domain/events/daily-tasks';
import { CAMPAIGN_LENGTH, campaignId, completedLevels } from '../../src/domain/progression';
import { platformState } from '../../src/domain/services';
import { switchMode } from '../../src/domain/sessions';

const DAY = 86_400_000;
const monday = Date.UTC(2026, 10, 30, 12);
const initial = (clears: number) => {
  const save = freshSave(campaignDeals[0], 'm2-opening');
  platformState(save).completedCampaign = Array.from({ length: clears }, (_, i) => campaignId(i + 1));
  return save;
};
const first = () => 0;

it('uses four distinct L4 prizes and holds frozen bonus rounds through policy changes', () => {
  const opening = initial(2);
  expect(openDailyBonusRound(opening, monday, 'locked', first, M2_BONUS_CATALOG)).toBeUndefined();
  const save = initial(3);
  const round = openDailyBonusRound(save, monday, 'early-m2', first, M2_BONUS_CATALOG)!;
  expect(round.columns).toEqual([
    { kind: 'Coins', quantity: 50 }, { kind: 'Coins', quantity: 100 },
    { kind: 'Coins', quantity: 250 }, { kind: 'MoveHint', quantity: 1 },
  ]);
  expect(validDailyBonus(round)).toBe(true);
  const old = initial(29);
  const m1 = openDailyBonusRound(old, monday, 'm1-existing', first, 'azur-compiled-r1')!;
  for (let i = 0; i < 12 && m1.won === undefined; i++) revealDailyBonusCard(old, m1.roundId, i, monday);
  const oldPrize = { ...m1.columns[m1.won!] };
  old.platform!.completedCampaign = [campaignId(1)];
  expect(openDailyBonusRound(old, monday + DAY, 'new-policy', first, M2_BONUS_CATALOG)).toEqual(m1);
  expect(claimDailyBonus(old, m1.roundId, monday + DAY)).toEqual(oldPrize);
  expect(claimDailyBonus(old, m1.roundId, monday + DAY)).toBeUndefined();
});

it.skipIf(!CAMPAIGN_META)('retains the frozen M1 week and uses M2 for the next scheduled week', () => {
  const save = initial(30);
  updatePreviewTasks(save, monday);
  const previous = structuredClone(save.dailyTasks!.weeks[0]);
  updatePreviewTasks(save, monday + DAY, undefined, M2_WEEK_CATALOG);
  const [current] = save.dailyTasks!.weeks;
  expect(current.catalog).toBe(previous.catalog);
  expect(current.days[0]).toEqual(previous.days[0]);
  expect(current.milestones).toEqual(previous.milestones);
  updatePreviewTasks(save, monday + 7 * DAY, undefined, M2_WEEK_CATALOG);
  expect(save.dailyTasks!.weeks[1].catalog).toBe(M2_WEEK_CATALOG);
  expect(validDailyTasks(save.dailyTasks!)).toBe(true);
});

it.skipIf(!CAMPAIGN_META)('measures one natural clear per active day on issued campaign and Daily boards', () => {
  const results = [];
  for (const source of ['campaign', 'early-daily', 'postgame-daily'] as const) for (let miss = 0; miss < 7; miss++) {
    let save = initial(source === 'postgame-daily' ? CAMPAIGN_LENGTH : 18);
    const dates = [];
    let current = campaignDeals[0];
    let weekStart = '';
    for (let day = 0; day < 7; day++) {
      if (day === miss) continue;
      const now = monday + day * DAY;
      const utc = new Date(now).toISOString().slice(0, 10);
      if (source === 'campaign') {
        const level = completedLevels(save) + 1;
        const base = campaignDeals[level - 1];
        const deal = selectCampaignDeal(save, base, save.attempt);
        beginDeal(save, deal, 'm2-campaign-' + day, current);
        current = deal;
      } else {
        current = dailyForCurriculum(utc, completedLevels(save));
        switchMode(save, 'daily', current, 'm2-daily-' + day);
      }
      scheduleCampaignTaskDay(save, now);
      recordTaskSignal(save, now, { id: 'login', kind: 'DailyLogin', channel: 'login', amount: 1 });
      expect(save.dailyTasks!.weeks[0].catalog).toBe(M2_WEEK_CATALOG);
      weekStart = save.dailyTasks!.weeks[0].startUtc;
      for (const action of current.winningPath) {
        const next = dispatch(save, action, current, utc);
        expect(next.accepted, current.id + ': ' + next.reason).toBe(true);
        for (const signal of acceptedTaskSignals(save, next, action, current)) recordTaskSignal(next.next, now, signal);
        save = next.next;
      }
      expect(save.attempt.board.phase).toBe('won');
      const scheduled = save.dailyTasks!.weeks[0].days.at(-1)!;
      for (const goal of scheduled.tasks) {
        if (goal.progress === goal.target) expect(claimTask(save, utc, goal.id)).toBe(true);
      }
      dates.push({ utc, deal: current.id, stock: current.initial.stock.length,
        goals: scheduled.tasks.map(task => [task.kind, task.progress, task.target]) });
    }
    const week = save.dailyTasks!.weeks[0];
    const final = claimTaskMilestone(save, weekStart, 'm1-week-1000');
    expect(final).toBe(week.totalMedals >= 1000);
    expect(validDailyTasks(save.dailyTasks!)).toBe(true);
    results.push({ source, miss, medals: week.totalMedals, final, dates });
  }
  console.log('M2 weekly scenarios', JSON.stringify(results.map(({ source, miss, medals, final }) => ({ source, miss, medals, final }))));
  expect(results).toHaveLength(21);
  expect(results.filter(result => !result.final)).toEqual([]);
}, 45_000);
