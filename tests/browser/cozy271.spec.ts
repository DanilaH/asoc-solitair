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

test('compact titles and reward controls keep whole words and a real hit target at 150%', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await open(page, fixture(19));
  await page.locator('#banner-slot').evaluate(slot => {
    slot.removeAttribute('hidden');
    slot.style.height = '90px';
    document.documentElement.dataset.bannerSlot = '';
    document.documentElement.style.setProperty('--dialog-bottom-available', '90px');
  });
  const enlarge = async (selector: string) => page.locator(selector).evaluate(root => {
    const text = [root, ...root.querySelectorAll<HTMLElement>('*')].filter(node => [...node.childNodes].some(child =>
      child.nodeType === Node.TEXT_NODE && child.textContent?.trim())) as HTMLElement[];
    const sizes = text.map(node => parseFloat(getComputedStyle(node).fontSize));
    text.forEach((node, index) => node.style.setProperty('font-size', sizes[index] * 1.5 + 'px', 'important'));
  });
  const wholeWords = async (selector: string) => expect(await page.locator(selector).evaluateAll(elements => {
    return elements.flatMap(element => [...element.childNodes].flatMap(node => {
      if (node.nodeType !== Node.TEXT_NODE) return [];
      return [...(node.textContent ?? '').matchAll(/[\p{L}\d]+/gu)].flatMap(match => {
        const range = document.createRange();
        range.setStart(node, match.index!);
        range.setEnd(node, match.index! + match[0].length);
        const fragments = [...range.getClientRects()].filter(rect => rect.width > 0);
        return fragments.length > 1 || fragments.some(rect => rect.left < 0 || rect.right > innerWidth) ? [match[0]] : [];
      });
    }));
  })).toEqual([]);
  const rawTap = async (selector: string) => {
    const buttons = page.locator(selector);
    const point = await buttons.evaluateAll(elements => {
      for (const element of elements) {
        const r = element.getBoundingClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        if (r.width && r.height && y < 390 && element.contains(document.elementFromPoint(x, y))) return { x, y };
      }
      return undefined;
    });
    expect(point, selector).toBeDefined();
    await page.touchscreen.tap(point!.x, point!.y);
  };
  await enlarge('#home');
  await wholeWords('#home h1 span, #home h1 small, .home-v5-shortcut strong');
  await page.screenshot({ path: info.outputPath('home-text150.png') });
  await page.locator('#menu-events').tap();
  await page.locator('#events-view-all').tap();
  for (const [entry, panel, selectors] of [
    ['#daily-tasks-open', '#daily-tasks-dialog', 'h2, .weekscore span'],
    ['#calendar-open', '#calendar', 'h2, .calendar-day'],
  ]) {
    await page.locator(entry).tap();
    await expect(page.locator(panel + '[open]')).toBeVisible();
    await enlarge(panel);
    await wholeWords(selectors.split(', ').map(s => panel + ' ' + s).join(', '));
    if (panel === '#daily-tasks-dialog') await rawTap('#daily-tasks-primary:not([hidden]):enabled, #daily-tasks-dialog .sheet-actions [data-close]');
    if (await page.locator(panel + '[open]').count()) await rawTap(panel + ' .close');
  }
  await workshop(page);
  await enlarge('#appearance');
  await wholeWords('#cozy-workshop-grid button strong, #cozy-workshop-apply');
  await expect(page.locator('#appearance-preview .workshop-card').first()).toBeAttached();
});
