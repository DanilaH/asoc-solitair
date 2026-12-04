import { archivedCampaignCore, campaignDeals, campaignIssuance, findDeal } from '../../src/content/campaign';
import { release255Core } from '../../src/content/release255';
import { reminderSettings } from '../../src/domain/engagement';
import { profileAt } from './functional-audit-225';

export function treasureFixture() {
  const entry = release255Core(16, archivedCampaignCore(16)).byLevel.get(16)!.find(row => row.penalty === 0)!;
  const deal = findDeal(entry.deal.id + '-m1')!;
  const save = profileAt(deal, 'issue266');
  save.attempt.issuance = campaignIssuance(save, campaignDeals[15], deal);
  save.dailyReminder = { ...reminderSettings(), invited: true, entryAnswered: true };
  return save;
}
