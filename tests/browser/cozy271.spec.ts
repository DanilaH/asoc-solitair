import { expect, test, type Page } from '@playwright/test';
import { campaignDeals, campaignIssuance, selectCampaignDeal } from '../../src/content/campaign';
import { profileAt } from '../fixtures/functional-audit-225';
import { campaignId } from '../../src/domain/progression';
import { cozyCosmetics } from '../../src/domain/cozy-cosmetics';
import type { Save } from '../../src/domain/types';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';

test.skip(process.env.ASOC_ISSUE271 !== '1', 'Target the production issue271 candidate');
test.use({ video: 'on' });
test.setTimeout(90_000);
const key = 'asoc-solitaire.save.v1';

function fixture(clears: number) {
  const baseline = campaignDeals[8];
  const deal = selectCampaignDeal(profileAt(baseline), baseline);
  const save = profileAt(deal, 'cozy271-browser');
  save.platform!.completedCampaign = Array.from({ length: clears }, (_, index) => campaignId(index + 1));
  save.attempt.issuance = campaignIssuance(save, baseline, deal);
  save.dailyReminder = { enabled: false, time: '19:00', invited: true, entryAnswered: true };
  const treasure = observeTreasureSave(save, Date.parse('2026-11-30T12:00:00Z'));
  if (treasure) treasure.introSeen = true;
  return save;
}

const read = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as Save, key);
async function open(page: Page, save: Save) {
  await page.clock.setFixedTime(new Date('2026-11-30T12:00:00Z'));
  await page.addInitScript(({ key, save }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save)); }, { key, save });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true', { timeout: 25_000 });
  if (await page.locator('#treasure-intro[open]').count()) await page.locator('#treasure-intro [data-close]').last().tap();
}

async function workshop(page: Page) {
  await page.locator('#menu-collection').tap();
  await page.locator('#appearance-open').tap();
  await expect(page.locator('#appearance')).toBeVisible();
}

test('workshop previews a locked deck, cancels without persistence, then applies all owned decks', async ({ page }, info) => {
  const count = info.project.name === 'compact' ? 5 : 150;
  const save = fixture(count);
  await open(page, save);
  await workshop(page);
  const originalState = await read(page);
  const original = originalState.settings;
  const apply = page.locator('#cozy-workshop-apply');
  for (const theme of cozyCosmetics) {
    const button = page.locator('[data-cosmetic="' + theme.id + '"]');
    await button.tap();
    await expect(page.locator('#appearance-preview')).toHaveAttribute('data-cozy', theme.id);
    if (count < theme.clears) {
      await expect(button).toHaveAttribute('data-locked', '');
      await expect(apply).toBeDisabled();
    } else await expect(apply).toBeEnabled();
  }
  await page.locator('#appearance-done').tap();
  expect((await read(page)).settings).toEqual(original);
  await workshop(page);
  for (const theme of cozyCosmetics.filter(theme => count >= theme.clears)) {
    await page.locator('[data-cosmetic="' + theme.id + '"]').tap();
    await apply.tap();
    await expect.poll(async () => (await read(page)).settings.cozyCosmetic).toBe(theme.id);
    await expect(page.locator('#app')).toHaveAttribute('data-cozy', theme.id);
    await page.screenshot({ path: info.outputPath('workshop-' + theme.id + '.png') });
  }
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-cozy', count === 5 ? 'linen' : 'palekh');
  expect((await read(page)).profile).toEqual(originalState.profile);
});

test('the five screens use actual state, with a committed Treasure free step and bonus reveal/claim', async ({ page }, info) => {
  await open(page, fixture(19));
  await page.locator('#menu-events').tap();
  await page.locator('#events-view-all').tap();
  await page.locator('#events-treasure').tap();
  await expect(page.locator('#treasure-path[open] .treasure-stop')).toHaveCount(9);
  const coins = (await read(page)).profile.coins;
  await page.locator('#treasure-claim').tap();
  await expect.poll(async () => (await read(page)).profile.coins).toBe(coins + 50);
  await page.screenshot({ path: info.outputPath('treasure.png') });
  await page.locator('#treasure-path [data-close]').tap();
  await page.locator('#daily-bonus-open').tap();
  const bonusCards = page.locator('#daily-bonus-cards button');
  await expect(bonusCards).toHaveCount(12);
  for (let i = 0; i < 12; i++) {
    const next = page.locator('#daily-bonus-cards button:not(:disabled)').first();
    if (!await next.count()) break;
    await next.tap();
    await expect(bonusCards.filter({ has: page.locator('[data-reward-counter]') })).toHaveCount(0);
  }
  const claim = page.locator('#daily-bonus-claim');
  await expect(claim).toBeEnabled();
  await page.screenshot({ path: info.outputPath('bonus-won.png') });
  await claim.tap();
  await expect.poll(async () => (await read(page)).dailyBonus?.claimed).toBeTruthy();
  await page.locator('#daily-bonus-dialog .close').tap();
  for (const [entry, panel, name] of [
    ['#daily-tasks-open', '#daily-tasks-dialog', 'tasks'],
    ['#win-cycle-open', '#cycle-info', 'series'],
    ['#calendar-open', '#calendar', 'daily'],
  ]) {
    if (!await page.locator(entry).isVisible()) await page.locator('#events-view-all').tap();
    await page.locator(entry).tap();
    const dialog = page.locator(panel);
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate(node => getComputedStyle(node).backgroundImage)).toContain('/art/cozy271/scenes/');
    await page.screenshot({ path: info.outputPath(name + '.png') });
    await dialog.locator('.close').tap();
  }
});
