import { campaignDeals, findDeal, selectCampaignDeal } from '../content/campaign';
import { dailyForCurriculum } from '../content/daily';
import { M2_WEEK_CATALOG, shouldScheduleTasks, taskBoardCapacity, updatePreviewTasks } from '../domain/events/daily-tasks';
import { localDay } from '../domain/meta';
import { completedLevels } from '../domain/progression';
import type { Save } from '../domain/types';
import { campaignAttempt, dailyAttempt } from './meta-ui';

export function scheduleCampaignTaskDay(save: Save, now: number) {
  if (!shouldScheduleTasks(save, now)) return;
  const date = localDay(new Date(now));
  const clears = completedLevels(save);
  const campaign = campaignAttempt(save);
  const current = campaign?.board.phase === 'playing' && findDeal(campaign.dealId);
  const base = campaignDeals[clears];
  const campaignDeal = current && current.campaignLevel === base?.campaignLevel ? current
    : base && selectCampaignDeal(save, base, campaign);
  const daily = dailyAttempt(save);
  const savedDaily = daily?.daily?.dayId === date ? findDeal(daily.dealId) : undefined;
  const dailyDeal = savedDaily ?? dailyForCurriculum(date, clears);
  const dailyAlreadyCleared = save.meta?.dailyDates.includes(date);
  const capacity = taskBoardCapacity(campaignDeal && dailyAlreadyCleared ? campaignDeal : dailyDeal);
  if (campaignDeal && !dailyAlreadyCleared) {
    const campaignCapacity = taskBoardCapacity(campaignDeal);
    capacity.groups = Math.min(capacity.groups, campaignCapacity.groups);
    capacity.actions = Math.min(capacity.actions, campaignCapacity.actions);
    capacity.draws = Math.min(capacity.draws, campaignCapacity.draws);
  }
  updatePreviewTasks(save, now, undefined, M2_WEEK_CATALOG, capacity);
}
