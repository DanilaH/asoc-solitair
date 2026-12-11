import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { releasePanels } from '../../src/app/release-panels';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { treasureFixture } from '../fixtures/treasure-266';
import { read } from './wallet-fixture';
import { visitHomeControl } from '../fixtures/home-controls';

test.skip(process.env.ASOC_ISSUE277 !== '1', 'Use the current consumer release profile');

async function load(page: Page, width: number, height: number, reserve: number, now = Date.UTC(2027, 1, 25, 12), retainSaveOnReload = false) {
  const save = treasureFixture();
  save.profile.coins = 500;
  const treasure = observeTreasureSave(save, now);
  if (treasure) treasure.introSeen = true;
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(new Date(now));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(({save, retainSaveOnReload}) => {
    const key = 'asoc-solitaire.save.v1';
    if (!retainSaveOnReload || !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(save));
  }, {save, retainSaveOnReload});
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


// #277 A01: a real nested navigation regression, not a new product mode.
const navigationViewports = [[320,480,90],[320,568,60],[360,640,60],[360,780,0],[390,844,60],
  [412,915,60],[520,700,90],[768,1024,0],[640,360,0]];
for (const [width, height, reserve] of navigationViewports) {
  test(`nested helper wallet returns to its ancestor at ${width}x${height}+${reserve}`, async ({page}, info) => {
    test.setTimeout(90000);
    // 90px/short landscape are synthetic stress cases, not native SDK placement claims.
    await load(page, width, height, 0, Date.UTC(2026,11,10,12), true);
    await page.evaluate(h => {
      const root = document.documentElement;
      const slot = document.querySelector<HTMLElement>('#banner-slot')!;
      slot.hidden = !h;
      root.toggleAttribute('data-banner-slot', Boolean(h));
      if (h) root.style.setProperty('--banner-slot-height', h + 'px');
      else root.style.removeProperty('--banner-slot-height');
      slot.style.removeProperty('height');
    }, reserve);
    const trace: unknown[] = [];
    const rawTap = async (selector: string, optionalScroll = false) => {
      const target = page.locator(selector);
      await expect(target).toBeVisible();
      await expect(target).toBeEnabled();
      if (optionalScroll) await target.scrollIntoViewIfNeeded();
      const rect = await target.evaluate(el => {
        const r = el.getBoundingClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        const slot = document.querySelector<HTMLElement>('#banner-slot')!;
        const floor = slot.hidden ? innerHeight : slot.getBoundingClientRect().top;
        let clipped = false;
        for (let node = el.parentElement; node; node = node.parentElement) {
          const s = getComputedStyle(node), b = node.getBoundingClientRect();
          if (/auto|scroll|clip|hidden/.test(s.overflowY) && (r.top < b.top-1 || r.bottom > b.bottom+1)) clipped = true;
          if (/auto|scroll|clip|hidden/.test(s.overflowX) && (r.left < b.left-1 || r.right > b.right+1)) clipped = true;
        }
        return {x,y,rect:r.toJSON(),floor,hit:el.contains(document.elementFromPoint(x,y)),
          inside:!clipped && r.top>=-1 && r.left>=-1 && r.right<=innerWidth+1 && r.bottom<=floor+1};
      });
      trace.push({selector, optionalScroll, ...rect});
      expect(rect.hit, selector).toBe(true);
      expect(rect.inside, selector).toBe(true);
      await page.touchscreen.tap(rect.x,rect.y);
    };
    const expectOwner = async (id: string) => {
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await expect(page.locator('#'+id+'[open]')).toBeVisible();
    };
    const helperBody = page.locator('#helpers .sheet-body');
    const before = await read(page);
    let claimedDay: number | undefined;
    try {
      for (let pass = 0; pass < 2; pass++) {
        await rawTap('#menu');
        await expectOwner('settings');
        await rawTap('#helpers-open',true);
        await expectOwner('helpers');
        const opener = page.locator('#helpers-coins-open');
        // The secondary wallet entry is intentionally scrollable. Record the
        // real entry position, not an artificial zero-scroll expectation.
        await opener.scrollIntoViewIfNeeded();
        const scroll = await helperBody.evaluate(el=>el.scrollTop);
        const order = await page.locator('#helpers .helper-offer').evaluateAll(els=>els.map(el=>el.id));
        await rawTap('#helpers-coins-open');
        await expectOwner('coins-dialog');
        await expect(page.locator('#coins-return')).toHaveText('Назад');
        // Exercise actual durable free claim once at a normal portrait viewport.
        if (width === 390 && pass === 0) {
          await rawTap('#shop-free-claim');
          await expect.poll(async()=> (await read(page)).profile.coins).toBe(before.profile.coins+100);
          claimedDay = (await read(page)).rewardOffers?.shop?.freeDay;
          expect(claimedDay).toBeDefined();
        } else if (width === 390 && pass === 1) {
          await expect(page.locator('#shop-free-claim')).toBeHidden();
        }
        if (pass === 0) await rawTap('#coins-return');
        else await page.keyboard.press('Escape');
        await expectOwner('helpers');
        await expect(page.locator('#helper-return')).toHaveText('Назад');
        await expect(opener).toBeFocused();
        const restored = await helperBody.evaluate((el,old)=>({actual:el.scrollTop, expected:Math.min(old,Math.max(0,el.scrollHeight-el.clientHeight))}),scroll);
        trace.push({pass,scroll,restored});
        expect(Math.abs(restored.actual-restored.expected)).toBeLessThanOrEqual(1);
        expect(await page.locator('#helpers .helper-offer').evaluateAll(els=>els.map(el=>el.id))).toEqual(order);
        if (pass === 0) await rawTap('#helper-return');
        else await page.keyboard.press('Escape');
        await expectOwner('settings');
        await expect(page.locator('#helpers-open')).toBeFocused();
        await rawTap('#settings-done');
        await expect(page.locator('dialog[open]')).toHaveCount(0);
        await expect(page.locator('#app')).toHaveAttribute('data-screen','home');
      }
      const after = await read(page);
      expect(after.attempt.dealId).toBe(before.attempt.dealId);
      expect(after.attempt.board).toEqual(before.attempt.board);
      expect(after.attempt.undo).toEqual(before.attempt.undo);
      expect(after.profile.coins).toBe(before.profile.coins+(width===390?100:0));
      if (width===390) {
        await page.reload();
        await expect(page.locator('#app')).toHaveAttribute('data-ready','true');
        const saved = await read(page);
        expect(saved.profile.coins).toBe(after.profile.coins);
        expect(saved.rewardOffers?.shop?.freeDay).toBe(claimedDay);
        expect(saved.attempt.board).toEqual(after.attempt.board);
        await rawTap('#wallet-open');
        await expectOwner('coins-dialog');
        await expect(page.locator('#shop-free-claim')).toBeHidden();
        await rawTap('#coins-return');
        await expect(page.locator('dialog[open]')).toHaveCount(0);
      }
    } finally {
      writeFileSync(info.outputPath('nested-wallet-navigation.json'),JSON.stringify({width,height,reserve,trace},null,2));
      await page.screenshot({path:info.outputPath('nested-wallet-final.png'),scale:'css'}).catch(()=>{});
    }
  });
}
