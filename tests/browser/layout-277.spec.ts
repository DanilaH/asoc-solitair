import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { releasePanels } from '../../src/app/release-panels';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { treasureFixture } from '../fixtures/treasure-266';
import { read } from './wallet-fixture';
import { visitHomeControl } from '../fixtures/home-controls';

test.skip(process.env.ASOC_ISSUE277 !== '1', 'Use the current consumer release profile');

async function load(page: Page, width: number, height: number, reserve: number, now = Date.UTC(2027, 1, 25, 12)) {
  const save = treasureFixture();
  save.profile.coins = 500;
  const treasure = observeTreasureSave(save, now);
  if (treasure) treasure.introSeen = true;
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(new Date(now));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(save => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(save)), save);
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  if (reserve) await page.locator('#banner-slot').evaluate((slot, h) => {
    slot.removeAttribute('hidden');
    slot.style.height = h + 'px';
    document.documentElement.setAttribute('data-banner-slot', '');
  }, reserve);
  await page.evaluate(() => document.fonts.ready);
}

for (const [width, height, reserve] of [[320, 480, 90], [768, 1024, 0]]) {
  test(`calendar keeps six rows and the same controls at ${width}×${height}`, async ({ page }, info) => {
    await load(page, width, height, reserve);
    await visitHomeControl(page, '#calendar-open');
    await page.locator('#calendar-open').tap();
    const month = page.locator('#calendar-month');
    const grid = page.locator('#calendar-grid');
    const play = page.locator('#cozy-calendar-play'), back = page.locator('#cozy-calendar-back');
    const previous = page.locator('#calendar-prev-month'), next = page.locator('#calendar-next-month');
    await expect(month).toContainText('февраль 2027');
    await expect(next).toBeDisabled();
    await expect(grid.locator('button.future')).toHaveCount(3);
    expect(await grid.locator('button.future:enabled').count()).toBe(0);
    const measurements = [];
    const snapshot = async () => {
      await expect(grid.locator(':scope > *')).toHaveCount(42);
      expect(await grid.locator(':scope > span:not([aria-hidden=true])').count()).toBe(0);
      const rows = await grid.evaluate(el => getComputedStyle(el).gridTemplateRows);
      expect(rows.split(' ')).toHaveLength(6);
      expect(new Set(rows.split(' ')).size).toBe(1);
      const hit = await play.evaluate(el => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
      expect(hit).toBe(true);
      return { rows, grid: await grid.boundingBox(), play: await play.boundingBox(), back: await back.boundingBox() };
    };
    const baseline = await snapshot();
    measurements.push({ month: await month.innerText(), ...baseline });
    for (let i = 1; i <= 10; i++) {
      await previous.tap();
      if (i === 6 || i === 10) {
        await expect(month).toContainText(i === 6 ? 'август 2026' : 'апрель 2026');
        const measured = await snapshot();
        expect(measured).toEqual(baseline);
        measurements.push({ month: await month.innerText(), ...measured });
        await page.screenshot({ path: info.outputPath(i === 6 ? 'august-six-weeks.png' : 'april-five-weeks.png') });
      }
    }
    await grid.locator('button').nth(10).tap();
    await expect(grid.locator('button[aria-pressed=true]')).toHaveAttribute('aria-label', '2026-04-11');
    await expect(play).toHaveText('К сегодняшней раздаче');
    expect(await snapshot()).toEqual(baseline);
    writeFileSync(info.outputPath('calendar-geometry.json'), JSON.stringify({ viewport: [width, height], reserve, measurements }, null, 2));
  });
}

test('production panel registration includes every dialog and normalizes the standard sheets', async ({ page }, info) => {
  await load(page, 390, 844, 0);
  const actual = await page.locator('dialog').evaluateAll(dialogs => dialogs.map(dialog => ({
    id: dialog.id, family: dialog.dataset.panelFamily, access: dialog.dataset.panelAccess,
    title: document.getElementById(dialog.getAttribute('aria-labelledby') ?? '')?.id,
    header: Boolean(dialog.querySelector(':scope > .sheet-heading')),
    body: Boolean(dialog.querySelector(':scope > .sheet-body')),
    footer: Boolean(dialog.querySelector(':scope > .sheet-actions')),
    full: dialog.classList.contains('collection-window'),
  })));
  expect(actual.map(({ id, family, access }) => [id, family, access]).sort()).toEqual([...releasePanels].sort());
  for (const panel of actual) {
    expect(panel.title, panel.id).toBeTruthy();
    if (!panel.full) expect([panel.header, panel.body, panel.footer], panel.id).toEqual([true, true, true]);
  }
  writeFileSync(info.outputPath('live-panel-inventory.json'), JSON.stringify(actual, null, 2));
});


test('a compact helper purchase accepts an initial raw tap without scrolling', async ({ page }, info) => {
  await load(page, 320, 480, 90);
  await page.locator('#menu').tap();
  await page.locator('#helpers-open').tap();
  const help = page.locator('#helpers[open]');
  await expect(help).toBeVisible();
  const buy = help.locator('#buy-hint');
  const body = help.locator('.sheet-body');
  const before = await read(page);
  const geometry = await buy.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const scroller = el.closest('.sheet-body')!;
    const view = scroller.getBoundingClientRect();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    return { x, y, rect: rect.toJSON(), inView: rect.top >= view.top && rect.bottom <= view.bottom,
      atStart: scroller.scrollTop === 0, hit: el.contains(document.elementFromPoint(x, y)) };
  });
  expect(geometry).toMatchObject({ atStart: true, inView: true, hit: true });
  await page.screenshot({ path: info.outputPath('compact-helper-purchase.png') });
  await page.touchscreen.tap(geometry.x, geometry.y);
  await expect.poll(async () => (await read(page)).profile.hints).toBeGreaterThan(before.profile.hints);
  const after = await read(page);
  expect(after.profile.coins).toBeLessThan(before.profile.coins);
  expect(after.attempt.board).toEqual(before.attempt.board);
  expect(await body.evaluate(el => el.scrollTop)).toBe(0);
  writeFileSync(info.outputPath('compact-helper-purchase.json'), JSON.stringify({
    geometry, before: { coins: before.profile.coins, hints: before.profile.hints },
    after: { coins: after.profile.coins, hints: after.profile.hints },
  }, null, 2));
});


test.describe('calendar uses the game’s local civil date', () => {
  test.use({ timezoneId: 'America/New_York' });
  test('leap day and midnight keep the existing disabled dates and fixed grid', async ({ page }) => {
    const leapDay = Date.UTC(2028, 2, 1, 4, 59);
    await load(page, 360, 640, 0, leapDay);
    await visitHomeControl(page, '#calendar-open');
    await page.locator('#calendar-open').tap();
    const days = page.locator('#calendar-grid');
    await expect(page.locator('#calendar-month')).toHaveText('февраль 2028');
    await expect(days.locator('button.today')).toHaveAttribute('aria-label', '2028-02-29, сегодня');
    await expect(days.locator('button')).toHaveCount(29);
    const footprint = (await days.boundingBox())?.height;
    await page.locator('#cozy-calendar-back').tap();
    await page.clock.setFixedTime(new Date(leapDay + 61_000));
    await page.locator('#calendar-open').tap();
    const next = page.locator('#calendar-next-month');
    if (await next.isEnabled()) await next.tap();
    await expect(page.locator('#calendar-month')).toHaveText('март 2028');
    await expect(days.locator('button.today')).toHaveAttribute('aria-label', '2028-03-01, сегодня');
    await expect(days.locator('button.future:disabled')).toHaveCount(30);
    expect((await days.boundingBox())?.height).toBe(footprint);
  });
});
