import { expect, test } from '@playwright/test';
import { giftRewards, notificationState, DAY } from '../../src/domain/notifications/state';
import type { Save } from '../../src/domain/types';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { treasureFixture } from '../fixtures/treasure-266';

test.skip(process.env.ASOC_ISSUE274 !== '1', 'Run with the production notification profile');
test('return gift persists across dismiss and reload and pays once without notification consent', async ({ page }, info) => {
  const now = Date.UTC(2026, 11, 7, 12), key = 'asoc-solitaire.save.v1';
  const save = treasureFixture();
  const treasure = observeTreasureSave(save, now);
  if (treasure) treasure.introSeen = true;
  const tier = info.project.name === 'compact' ? 7 : 14;
  const expected = giftRewards[tier];
  notificationState(save).lastPlay = now - tier * DAY;
  if (info.project.name === 'compact') await page.setViewportSize({ width: 320, height: 480 });
  await page.clock.setFixedTime(new Date(now));
  await page.addInitScript(({ key, save }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
  }, { key, save });
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as Save, key);
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true', { timeout: 25_000 });
  const gift = page.locator('#notification-return');
  const intro = page.locator('#treasure-intro[open]');
  await gift.or(intro).waitFor({ state: 'visible' });
  if (await intro.isVisible()) await intro.locator('[data-close]').last().tap();
  await expect(gift).toBeVisible();
  await expect(gift.locator('#notification-return-prize')).toHaveAttribute('aria-label', expected.label);
  await expect.poll(() => gift.locator('.notification-hero').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const before = await read(), initial = before.profile;
  expect(initial.rewards.some(key => key.startsWith('return-gift:'))).toBe(false);
  await page.screenshot({ path: info.outputPath('return-gift.png') });
  if (info.project.name === 'compact') {
    await page.locator('#banner-slot').evaluate(banner => {
      banner.removeAttribute('hidden');
      banner.style.height = '90px';
      document.documentElement.dataset.bannerSlot = '';
      document.documentElement.style.setProperty('--dialog-bottom-available', '90px');
    });
    await gift.locator('h2, p, strong, button').evaluateAll(elements => {
      const sizes = elements.map(element => parseFloat(getComputedStyle(element).fontSize));
      elements.forEach((element, i) => (element as HTMLElement).style.setProperty('font-size', sizes[i] * 1.5 + 'px'));
    });
    const actualTarget = await gift.locator('#notification-return-claim').evaluate(button => {
      const { x, y, width, height, bottom } = button.getBoundingClientRect();
      return bottom <= innerHeight - 90 && button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    });
    expect(actualTarget).toBe(true);
    await page.screenshot({ path: info.outputPath('return-gift-text150-with-banner-reserve.png') });
  }
  await gift.locator('[data-close]').tap();
  expect((await read()).profile).toEqual(initial);
  await page.reload();
  await expect(gift).toBeVisible();
  await gift.locator('#notification-return-claim').tap();
  await expect(gift.locator('#notification-return-status')).toHaveText('Подарок получен');
  await expect(gift.locator('#notification-return-claim')).toBeHidden();
  await expect(gift.locator('#notification-return-copy')).toBeHidden();
  await expect(gift.locator('#notification-return-resume')).toBeEnabled();
  await page.screenshot({ path: info.outputPath('return-gift-claimed.png') });
  const after = await read();
  expect(after.profile.coins).toBe(initial.coins + expected.coins);
  expect(after.profile.hints).toBe(initial.hints + expected.hints);
  expect(after.profile.undos).toBe(initial.undos + expected.undos);
  expect(after.attempt.board).toEqual(before.attempt.board);
  expect(after.notifications?.enabled).toBe(false);
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  await expect(gift).toBeHidden();
  expect((await read()).profile).toEqual(after.profile);
});
