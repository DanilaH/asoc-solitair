import { archivedCampaignCore, campaignDeals, campaignIssuance, findDeal } from '../../src/content/campaign';
import { release255Core } from '../../src/content/release255';
import { reminderSettings } from '../../src/domain/engagement';
import { profileAt } from './functional-audit-225';

export function treasureFixture(level = 16) {
  const entry = release255Core(level, archivedCampaignCore(level)).byLevel.get(level)!.find(row => row.penalty === 0)!;
  const deal = findDeal(entry.deal.id + '-m1')!;
  const save = profileAt(deal, 'issue266');
  save.attempt.issuance = campaignIssuance(save, campaignDeals[level - 1], deal);
  save.dailyReminder = { ...reminderSettings(), invited: true, entryAnswered: true };
  return save;
}
