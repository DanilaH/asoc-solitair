import { expect, test } from '@playwright/test';
import { archivedCampaignCore, campaignDeals, campaignIssuance, findDeal } from '../../src/content/campaign';
import { release255Core } from '../../src/content/release255';
import { profileAt } from '../fixtures/functional-audit-225';
import type { Save } from '../../src/domain/types';

test.skip(process.env.ASOC_ISSUE266 !== '1', 'Run on the ordinary RC profile');
test.use({ video: 'on' });
const key = 'asoc-solitaire.save.v1';

test('intro, map and reward inbox share the same durable free right', async ({ page }) => {
  const entry = release255Core(16, archivedCampaignCore(16)).byLevel.get(16)!.find(row => row.penalty === 0)!;
  const deal = findDeal(entry.deal.id + '-m1')!;
  const save = profileAt(deal, 'issue266-browser');
  save.attempt.issuance = campaignIssuance(save, campaignDeals[15], deal);
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.addInitScript(({ saveKey, value }) => {
    if (!localStorage.getItem(saveKey)) localStorage.setItem(saveKey, JSON.stringify(value));
  }, { saveKey: key, value: save });
  await page.goto('/');
  const ready = page.locator('#app[data-ready=true]'), fatal = page.locator('.fatal');
  await ready.or(fatal).waitFor({ timeout: 25_000 });
  expect(await fatal.locator('details p').allTextContents()).toEqual([]);
  await expect(page.locator('#home[data-collection-shell]')).toBeVisible();
  await expect(page.locator('#treasure-intro[open]')).toBeVisible();
  await page.locator('#treasure-intro-open').tap();
  await expect(page.locator('#treasure-path[open] .treasure-stop')).toHaveCount(9);
  await expect(page.locator('#treasure-week')).toHaveText('Золотая тропа');
  const read = () => page.evaluate(saveKey => JSON.parse(localStorage.getItem(saveKey)!) as Save, key);
  const before = await read();
  await page.locator('#treasure-claim').tap();
  await expect.poll(async () => (await read()).profile.coins).toBe(before.profile.coins + 50);
  await expect(page.locator('#treasure-claim')).toBeDisabled();
  await page.locator('#treasure-path [data-close]').tap();
  await page.locator('#menu-events').tap();
  await page.locator('#events-inbox').tap();
  await expect(page.locator('#collection-inbox-treasure')).toBeHidden();
  await page.reload();
  await expect(page.locator('#app[data-ready=true]')).toBeVisible();
  await expect(page.locator('#treasure-intro')).not.toBeVisible();
  await expect.poll(async () => (await read()).events?.treasure?.current?.step).toBe(1);
});
