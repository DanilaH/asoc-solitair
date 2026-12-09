import { expect, test } from '@playwright/test';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { treasureFixture } from '../fixtures/treasure-266';

test.skip(process.env.ASOC_ISSUE276 !== '1', 'Use the current issue276 release profile');

const sizes = [[320, 480], [320, 568], [360, 640], [390, 844], [412, 915]];
for (const [width, height] of sizes) {
  test(`Home reserve and full-height calendar share their actual edge paint at ${width}×${height}`, async ({ page }, info) => {
    const now = Date.UTC(2026, 11, 6, 12);
    const save = treasureFixture();
    const treasure = observeTreasureSave(save, now);
    if (treasure) treasure.introSeen = true;
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date(now));
    await page.addInitScript(save => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(save)), save);
    await page.goto('/');
    await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true', { timeout: 25_000 });
    const nav = page.locator('.home-v5-nav');
    await expect(nav).toBeVisible();

    // Browser coverage of the same CSS layout contract with a measured band.
    // The native recorder independently verifies the physical SDK and SystemUI.
    await page.evaluate(() => {
      document.body.classList.add('platform-native');
      const root = document.documentElement;
      root.style.setProperty('--native-safe-top', '24px');
      root.style.setProperty('--native-safe-bottom', '24px');
    });
    const floor = () => page.evaluate(() => [
      parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--edge-floor')),
      document.querySelector<HTMLElement>('#banner-slot')!.hidden
        ? document.querySelector('.home-v5-nav')!.getBoundingClientRect().bottom
        : document.querySelector('#banner-slot')!.getBoundingClientRect().top,
    ]);
    await expect.poll(async () => {
      const [paint, layout] = await floor();
      return Math.abs(paint - layout);
    }).toBeLessThan(.5);
    expect(await page.locator('#banner-slot').boundingBox()).toBeNull();
    const navColor = await nav.evaluate(el => getComputedStyle(el).backgroundColor);
    expect(await page.locator('#app').evaluate(el => getComputedStyle(el).backgroundImage)).toContain(navColor);

    await page.locator('#banner-slot').evaluate((slot: HTMLElement) => {
      slot.hidden = false;
      document.documentElement.setAttribute('data-banner-slot', '');
    });
    const band = await page.locator('#banner-slot').boundingBox();
    expect(band?.height).toBe(60);
    const navBefore = await nav.boundingBox();
    await page.locator('#menu-events').tap();
    expect(await nav.boundingBox()).toEqual(navBefore);
    await page.locator('#calendar-open').tap();
    const calendar = page.locator('#calendar[open]');
    await expect(calendar).toBeVisible();
    const panel = await calendar.boundingBox();
    expect(Math.abs(panel!.y + panel!.height - band!.y)).toBeLessThan(.5);
    const paint = await calendar.evaluate(el => ({
      surface: getComputedStyle(el).backgroundColor,
      image: getComputedStyle(el, '::backdrop').backgroundImage,
      topPadding: getComputedStyle(el, '::backdrop').paddingTop,
    }));
    expect(paint.surface).toBe('rgba(0, 0, 0, 0)');
    expect(paint.image).toContain('/art/cozy271/scenes/');
    expect(paint.image).toContain('84px');
    expect(paint.topPadding).toBe('0px');
    if (width === 390) await page.screenshot({ path: info.outputPath('calendar-reserved.png') });
    await calendar.locator('.close').tap();
    await expect(calendar).toBeHidden();
    expect(await nav.boundingBox()).toEqual(navBefore);
  });
}
