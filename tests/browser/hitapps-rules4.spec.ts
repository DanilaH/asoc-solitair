import { visitHomeControl } from '../fixtures/home-controls';
import { extendedRecords } from '../../src/content/campaign-meta-bank';
import { expect, test, type Page } from '@playwright/test';
import { campaignDeals, findDeal, hitappsR4Deals, selectCampaignDeal } from '../../src/content/campaign';
import { dailyForDay } from '../../src/content/daily';
import { localDay } from '../../src/domain/meta';
import { switchMode } from '../../src/domain/sessions';
import { applyBoard, dispatch, freshSave, sourceCards } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { campaignMilestones } from '../../src/domain/campaign-curriculum';
import { issue267AuthoredEntries } from '../../src/content/issue267-bank';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import type { BoardCommand, Deal, Save } from '../../src/domain/types';
import { boardFrame, layout } from '../../src/game/layout';
import { read } from './wallet-fixture';
import { writeFile } from 'node:fs/promises';

test.skip(process.env.VITE_ASOC_PROFILE !== 'c8-release-v1', 'Requires the ordinary C8 release profile');
const fixtureBuild = process.env.VITE_HITAPPS_FIXTURES === '1';
if (process.env.ASOC_ISSUE269 === '1') test.use({ video: 'on' });

function profile(deal: Deal, id: string) {
  const save = freshSave(deal, id);
  save.contentVersion = 8;
  save.settings.reducedMotion = true;
  save.campaign = { version: 1, tutorials: ['intro:ordered', 'intro:keys', 'intro:joker'] };
  save.platform = { receipts: [], continuedAttempts: [], continueCredits: 0, winsSinceInterstitial: 0, lastFullscreenAt: 0,
    completedCampaign: Array.from({ length: 32 }, (_, index) => campaignId(index + 1)) };
  return save;
}
async function launch(page: Page, save: Save, route = '/') {
  await page.addInitScript(value => {
    if (!localStorage.getItem('asoc-solitaire.save.v1')) localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(value));
  }, save);
  await page.goto(route);
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
}

async function touch(page: Page, deal: Deal, command: BoardCommand) {
  const save = await read(page), { board } = save.attempt;
  const game = (await page.locator('#game-root').boundingBox())!;
  const frame = boardFrame(game.width, game.height, save.settings.deckPosition, deal);
  const tiles = layout(board, deal, frame, save.settings.deckSide, save.settings.deckPosition);
  const tap = ({ x, y }: {x:number;y:number}) => page.touchscreen.tap(game.x + frame.offsetX + x * frame.unit, game.y + y * frame.unit);
  if (command.type !== 'transfer') await tap(tiles.stock);
  else {
    const ids = sourceCards(board, command.from, deal, command.root), id = ids[0];
    const origin = tiles.poses.find(tile => tile.id === id)!;
    const next = tiles.poses.find(tile => tile.id === ids[1]);
    const point = next && next.y > origin.y ? { x: origin.x, y: origin.y - 83 + (next.y - origin.y) / 2 } : origin;
    await tap(point);
    await tap(tiles.targets.find(tile => tile.location.kind === command.to.kind && tile.location.index === command.to.index)!);
  }
  if (board.movesLeft === null) {
    await expect.poll(async () => (await read(page)).revision).toBeGreaterThan(save.revision);
  } else await expect.poll(async () => (await read(page)).attempt.board.movesLeft).toBe(board.movesLeft - 1);
  // The durable command lands before the visible stock animation releases its
  // real touch guard (280 ms for draw, 370 ms for recycle). Do not synthesize
  // the next player input while that native-equivalent guard is still active.
  if (command.type === 'draw') await page.waitForTimeout(300);
  if (command.type === 'recycle') await page.waitForTimeout(390);
}

test('a signed-candidate deal restores the same layout and Undo across reload', async ({ page }, info) => {
  const entry = [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 &&
    row.deal.campaignLevel === 23 && row.deal.winningPath[0].type === 'draw') ??
    [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 && row.deal.winningPath[0].type === 'draw')!;
  const { deal } = entry;
  const save = profile(deal, 'hitapps-r4-restore-touch');
  await launch(page, save);
  await visitHomeControl(page, '#home-play');
  await page.locator('#home-play').tap();
  await expect(page.locator('#app')).toHaveAttribute('data-presented-deal', deal.id);
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
  await page.waitForTimeout(350);
  await touch(page, deal, deal.winningPath[0]);
  const moved = (await read(page)).attempt;
  expect(moved.board.rulesVersion).toBe(4);
  expect(moved.board.hitapps?.move).toBe(1);
  await page.reload();
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  expect((await read(page)).attempt.board).toEqual(moved.board);
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  await page.locator('#undo').tap();
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(save.attempt.board);
  await page.screenshot({ path: info.outputPath('hitapps-r4-board.png'), scale: 'css' });
});

test('the candidate picker issues a certified special board through the campaign SaveStore', async ({ page }, info) => {
  test.skip(!fixtureBuild, 'Requires the separate fixture web build');
  const base = campaignDeals.find(deal => deal.campaignLevel === 18)!;
  await launch(page, profile(base, 'hitapps-old-rule-save'));
  await page.locator('#level-picker-open').tap();
  const fixture = page.locator('#source-deal-list').getByRole('button', { name: '18 · Замок и ключи' }).first();
  await expect(fixture).toBeEnabled();
  await fixture.tap();
  await expect.poll(async () => (await read(page)).attempt.board.rulesVersion).toBe(4);
  const after = (await read(page)).attempt;
  expect(after.issuance).toMatchObject({ policy: 'hitapps-r4-bank-v1', dealId: after.dealId, source: 'certified-seed' });
  expect(Object.values(after.board.hitapps!.cards).some(card => card.lock?.type === 1)).toBe(true);
  await expect(page.locator('#app')).toHaveAttribute('data-presented-deal', after.dealId);
  await page.screenshot({ path: info.outputPath('hitapps-r4-locker.png'), scale: 'css' });
});

test('the Rules4 retry replaces geometry and settles one life with the new passport', async ({ page }) => {
  const { deal } = [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 && row.deal.campaignLevel === 23)!;
  const save = profile(deal, 'hitapps-r4-exhausted-touch');
  save.attempt.board.phase = 'exhausted';
  save.attempt.board.movesLeft = 0;
  await launch(page, save);
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  await expect(page.locator('#result')).toBeVisible();
  await page.locator('#replay').tap();
  await expect.poll(async () => (await read(page)).attempt.dealId).not.toBe(deal.id);
  const after = await read(page);
  expect(after.attempt.board.rulesVersion).toBe(4);
  expect([after.attempt.board.tableau, after.attempt.board.stock, after.attempt.board.faceUp])
    .not.toEqual([deal.initial.tableau, deal.initial.stock, deal.initial.faceUp]);
  expect(after.attempt.issuance?.dealId).toBe(after.attempt.dealId);
  expect(after.campaignLives?.remaining).toBe(4);
});

test('an ordinary L66 retry changes the layout and preserves the three-key lock', async ({ page }) => {
  const { deal } = [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 && row.deal.campaignLevel === 66)!;
  const save = profile(deal, 'hitapps-r4-lock-retry-touch');
  save.platform!.completedCampaign = Array.from({ length: 65 }, (_, index) => campaignId(index + 1));
  save.attempt.board.phase = 'exhausted';
  save.attempt.board.movesLeft = 0;
  await launch(page, save);
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  await expect(page.locator('#result')).toBeVisible();
  await page.locator('#replay').tap();
  await expect.poll(async () => (await read(page)).attempt.dealId).not.toBe(deal.id);
  const after = await read(page);
  expect(after.attempt.board.rulesVersion).toBe(4);
  expect([after.attempt.board.tableau, after.attempt.board.stock]).not.toEqual([deal.initial.tableau, deal.initial.stock]);
  const states = Object.values(after.attempt.board.hitapps!.cards);
  expect(states.filter(card => card.lock).map(card => card.lock?.required)).toEqual([3]);
  expect(states.filter(card => card.key)).toHaveLength(3);
  expect(after.attempt.issuance?.dealId).toBe(after.attempt.dealId);
  expect(after.campaignLives?.remaining).toBe(4);
});

test('Next from the archived L65 issues Rules4 L66 through the normal campaign route', async ({ page }) => {
  const previous = findDeal('campaign-c8-wave-065')!;
  let save = profile(previous, 'hitapps-r4-next-66');
  save.platform!.completedCampaign = Array.from({ length: 64 }, (_, index) => campaignId(index + 1));
  for (const action of previous.winningPath) {
    const step = dispatch(save, action, previous);
    expect(step.accepted).toBe(true);
    save = step.next;
  }
  expect(save.attempt.board.phase).toBe('won');
  await launch(page, save);
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  await page.locator('#next-level').tap();
  if (await page.locator('#difficulty-play').isVisible()) await page.locator('#difficulty-play').tap();
  await expect.poll(async () => (await read(page)).attempt.issuance?.baseId).toBe('campaign-c8-special-066');
  const after = (await read(page)).attempt;
  expect(after.board.rulesVersion).toBe(4);
  expect(Object.values(after.board.hitapps!.cards).filter(card => card.key)).toHaveLength(3);
  await expect(page.locator('#app')).toHaveAttribute('data-presented-deal', after.dealId);
});

test('a URL cannot enable fixture controls in the release build', async ({ page }) => {
  test.skip(fixtureBuild, 'Requires the ordinary release build');
  const { deal } = [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 && row.deal.campaignLevel === 23)!;
  const save = profile(deal, 'hitapps-production-query');
  save.attempt.board.phase = 'exhausted';
  save.attempt.board.movesLeft = 0;
  await launch(page, save, '/?qa-levels=1');
  const manifest = await page.request.get('/release-manifest.json');
  expect(await manifest.json()).toMatchObject({ fixtureNavigation: false, campaignBoardRulesVersion: 4 });
  await expect(page.locator('#level-picker-open')).toBeHidden();
  await expect(page.locator('#source-deal-list button')).toHaveCount(0);
  await visitHomeControl(page, '#home-play');
  await page.locator('#home-play').tap();
  await expect(page.locator('#result')).toBeVisible();
  await expect(page.locator('#result-redeal')).toBeHidden();
  await expect(page.locator('#replay')).toBeVisible();
});

test('the finished campaign keeps Daily accessible and never opens the level picker', async ({ page }, info) => {
  test.skip(fixtureBuild, 'Requires the ordinary release build');
  const archived = process.env.VITE_ASOC_ARCHIVE_227 === '1' || process.env.VITE_ASOC_ARCHIVE_229 === '1' ||
    process.env.VITE_ASOC_ARCHIVE_230 === '1';
  const deal = archived ? [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 && row.deal.campaignLevel === 80)!.deal
    : findDeal(extendedRecords(200)[0].deal.id + '-core-stage1-v1-m1')!;
  let save = profile(deal, 'hitapps-production-completed');
  save.events = { schema: 1, clocks: {}, events: [], treasure: { archive: [], introSeen: true } };
  save.platform!.completedCampaign = Array.from({ length: deal.campaignLevel! - 1 }, (_, index) => campaignId(index + 1));
  for (const action of deal.winningPath) {
    const step = dispatch(save, action, deal);
    expect(step.accepted).toBe(true);
    save = step.next;
  }
  expect(save.attempt.board.phase).toBe('won');
  await launch(page, save);
  await visitHomeControl(page, '#home-play');
  await page.locator('#home-play').tap();
  const next = page.locator('#result[open] #next-level');
  await expect(next).toBeVisible();
  await next.tap();
  if (await next.isVisible()) await next.tap();
  const home = page.locator('#home-play');
  await expect(home).toContainText('Кампания пройдена');
  if (archived) await expect(home).toBeDisabled();
  else {
    await expect(home).toBeEnabled();
    await expect(home).toContainText('Ежедневная раздача');
  }
  await visitHomeControl(page, '#daily-play');
  await expect(page.locator('#daily-play')).toBeVisible();
  await expect(page.locator('#level-picker')).toBeHidden();
  await expect(page.locator('#level-picker-open')).toBeHidden();
  await expect(page.locator('#level-grid button')).toHaveCount(0);
  expect((await read(page)).attempt.id).toBe(save.attempt.id);
  await visitHomeControl(page, '#home-play');
  await page.screenshot({ path: info.outputPath('completed-campaign.png'), scale: 'css' });
  if (!archived) {
    await home.tap();
    await expect.poll(async () => Boolean((await read(page)).attempt.daily)).toBe(true);
    const after = await read(page);
    expect(after.parked?.campaign?.id).toBe(save.attempt.id);
    expect(after.profile.coins).toBe(save.profile.coins);
    await expect(page.locator('#level-picker')).toBeHidden();
  }
});

test('the finished campaign resumes the saved Daily in place', async ({ page }) => {
  test.skip(fixtureBuild || ['227', '229', '230'].some(archive => process.env['VITE_ASOC_ARCHIVE_' + archive] === '1'), 'Requires the current ordinary release build');
  const day = localDay();
  const end = findDeal(extendedRecords(200)[0].deal.id + '-core-stage1-v1-m1')!;
  let save = profile(end, 'issue267-completed-campaign');
  save.events = { schema: 1, clocks: {}, events: [], treasure: { archive: [], introSeen: true } };
  save.platform!.completedCampaign = Array.from({ length: 199 }, (_, index) => campaignId(index + 1));
  for (const action of end.winningPath) {
    const step = dispatch(save, action, end);
    expect(step.accepted).toBe(true);
    save = step.next;
  }
  const daily = dailyForDay(day);
  const finishedCampaignId = save.attempt.id;
  switchMode(save, 'daily', daily, 'issue267-daily-resume');
  const first = dispatch(save, daily.winningPath[0], daily);
  expect(first.accepted).toBe(true);
  save = first.next;
  save.attempt.telemetry = { started: true, finished: false, activeMs: 1234 };
  await launch(page, save);
  const primary = page.locator('#home-play');
  await expect(primary).toContainText('Продолжить ежедневную раздачу');
  await expect(page.locator('#shortcut-daily')).toHaveAttribute('data-resume', '');
  await primary.tap();
  await expect(page.locator('#app')).toHaveAttribute('data-presented-deal', daily.id);
  const restored = await read(page);
  expect(restored.attempt.id).toBe(save.attempt.id);
  expect(restored.attempt.board).toEqual(save.attempt.board);
  expect(restored.parked?.campaign?.id).toBe(finishedCampaignId);
});

test('the finished campaign points to the calendar when today has already been cleared', async ({ page }) => {
  test.skip(fixtureBuild || ['227', '229', '230'].some(archive => process.env['VITE_ASOC_ARCHIVE_' + archive] === '1'), 'Requires the current ordinary release build');
  const daily = dailyForDay(localDay());
  let save = profile(daily, 'issue267-calendar-after-daily');
  save.events = { schema: 1, clocks: {}, events: [], treasure: { archive: [], introSeen: true } };
  save.platform!.completedCampaign = Array.from({ length: 200 }, (_, index) => campaignId(index + 1));
  for (const action of daily.winningPath) {
    const step = dispatch(save, action, daily, daily.daily!.dayId);
    expect(step.accepted).toBe(true);
    save = step.next;
  }
  expect(save.meta?.dailyDates).toContain(daily.daily?.dayId);
  await launch(page, save);
  const home = page.locator('#home-play');
  await expect(home).toContainText('Календарь раздач');
  await home.tap();
  await expect(page.locator('#calendar')).toBeVisible();
  expect((await read(page)).attempt.id).toBe(save.attempt.id);
});

test('the curriculum path stays in the victory hero with Next reachable', async ({ page }, info) => {
  test.setTimeout(60_000);
  test.skip(!fixtureBuild, 'Requires the separate curriculum fixture');
  page.on('console', message => {
    if (message.type() === 'error') console.log('Curriculum fixture:', message.text());
  });
  const saved = await page.goto('/');
  expect(saved?.ok()).toBe(true);
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#home #home-unlock-track')).toBeHidden();
  const homePlay = page.locator('#home-play');
  if (await homePlay.isVisible()) {
    await visitHomeControl(page, '#home-play');
    await homePlay.tap();
  }
  const initial = await read(page);
  const deal = findDeal(initial.attempt.dealId);
  expect(deal?.campaignLevel).toBe(1);
  await expect(page.locator('#app')).toHaveAttribute('data-presented-deal', initial.attempt.dealId);
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
  for (const action of deal!.winningPath) await touch(page, deal!, action);
  const path = page.locator('#curriculum-victory');
  const next = page.locator('#next-level');
  await expect(path).toBeVisible();
  await expect(path).toContainText('Подсказка');
  await expect(path).toContainText('Побед до открытия: 1');
  await expect(next).toBeVisible();
  await expect(next).toBeEnabled();
  const heading = await page.locator('#result-title').boundingBox();
  const track = await path.boundingBox(), cta = await next.boundingBox();
  expect(track!.y).toBeGreaterThanOrEqual(heading!.y + heading!.height - 1);
  expect(track!.y + track!.height).toBeLessThan(cta!.y);
  await page.screenshot({ path: info.outputPath('actual-larets-curriculum.png'), scale: 'css' });

  await next.tap();
  await expect.poll(async () => findDeal((await read(page)).attempt.dealId)?.campaignLevel).toBe(2);
  const second = findDeal((await read(page)).attempt.dealId)!;
  await expect(page.locator('#app')).toHaveAttribute('data-presented-deal', second.id);
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
  for (const action of second.winningPath) await touch(page, second, action);
  const earned = path.locator('[data-motion="earned"]');
  await expect(earned).toBeVisible();
  await expect(earned).toContainText('Подсказка');
  await expect(next).toBeEnabled();
  const nextBounds = await next.boundingBox();
  await page.touchscreen.tap(nextBounds!.x + nextBounds!.width / 2, nextBounds!.y + nextBounds!.height / 2);
  await expect.poll(async () => findDeal((await read(page)).attempt.dealId)?.campaignLevel).toBe(3);
  await expect(page.locator('#result')).toBeHidden();
});

test('the curriculum path shows the last earned milestone with reduced motion', async ({ page }, info) => {
  test.skip(!fixtureBuild, 'Requires the separate curriculum fixture');
  const deal = [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 &&
    row.deal.campaignLevel === 79)!.deal;
  const save = profile(deal, 'curriculum-reduced-motion-final');
  save.platform!.completedCampaign = Array.from({ length: 78 }, (_, index) => campaignId(index + 1));
  observeTreasureSave(save, Date.now())!.introSeen = true;
  for (const action of deal.winningPath.slice(0, -1)) {
    const next = applyBoard(save.attempt.board, action, deal);
    if (typeof next === 'string') throw Error(next);
    save.attempt.board = next.board;
  }
  await launch(page, save);
  const homePlay = page.locator('#home-play');
  if (await homePlay.isVisible()) {
    await visitHomeControl(page, '#home-play');
    await homePlay.tap();
  }
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
  await touch(page, deal, deal.winningPath.at(-1)!);
  const path = page.locator('#curriculum-victory');
  await expect(path.locator('[data-earned]')).toContainText('Молоток');
  await expect(path.locator('[data-motion]')).toHaveCount(0);
  await expect(page.locator('#next-level')).toBeEnabled();
  await page.screenshot({ path: info.outputPath('curriculum-final-reduced-motion.png'), scale: 'css' });
});

test.describe('post-playtest victory and first gesture', () => {
  test('authored gesture matrix records each applied special-rule action', async ({ page }, info) => {
    test.skip(process.env.ASOC_ISSUE269 !== '1', 'Run the scoped teaching matrix');
    test.setTimeout(120_000);
    const lessons = [...issue267AuthoredEntries()].filter(({ deal, profile }) => deal.curriculumLesson && profile === 'standard');
    expect(lessons).toHaveLength(9);
    await page.goto('/');
    for (const { deal } of lessons) {
      const level = deal.campaignLevel!;
      const { rule, focusIndex } = deal.curriculumLesson!;
      let save = profile(deal, 'gesture-matrix-' + rule);
      save.platform!.completedCampaign = Array.from({ length: level - 1 }, (_, index) => campaignId(index + 1));
      const treasure = observeTreasureSave(save, Date.now());
      if (treasure) treasure.introSeen = true;
      for (const action of deal.winningPath.slice(0, focusIndex)) {
        const result = dispatch(save, action, deal);
        if (!result.accepted) throw Error(result.reason);
        save = result.next;
      }
      const action = deal.winningPath[focusIndex];
      await page.evaluate(value => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(value)), save);
      await page.reload();
      await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
      if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
      await expect(page.locator('#game-root')).toHaveAttribute('data-teaching-gesture', action.type === 'transfer' ? 'drag' : 'tap');
      await expect(page.locator('#lesson-note')).toBeVisible();
      expect((await read(page)).campaign?.tutorials).not.toContain('curriculum-r1:' + rule);
      expect((await read(page)).attempt.board).toEqual(save.attempt.board);
      await page.screenshot({ path: info.outputPath('lesson-' + rule + '.png'), scale: 'css' });
      await touch(page, deal, action);
      const applied = await read(page);
      expect(applied.campaign?.tutorials).toContain('curriculum-r1:' + rule);
      expect(applied.profile.hints).toBe(save.profile.hints);
      expect(applied.profile.undos).toBe(save.profile.undos);
      expect(applied.profile.jokers).toBe(save.profile.jokers);
    }
  });

  test('milestone sheet shows each of the fourteen real next targets', async ({ page }, info) => {
    test.skip(process.env.ASOC_ISSUE269 !== '1', 'Run the scoped visual matrix');
    test.setTimeout(150_000);
    await page.goto('/');
    for (const goal of campaignMilestones) {
      const level = goal.level - 2;
      const base = campaignDeals[level - 1];
      const seed = profile(base, 'milestone-selection-' + level);
      seed.platform!.completedCampaign = Array.from({ length: level - 1 }, (_, index) => campaignId(index + 1));
      const deal = selectCampaignDeal(seed, base);
      let save = profile(deal, 'milestone-sheet-' + level);
      save.platform!.completedCampaign = [...seed.platform!.completedCampaign];
      const treasure = observeTreasureSave(save, Date.now());
      if (treasure) treasure.introSeen = true;
      for (const command of deal.winningPath.slice(0, -1)) {
        const result = dispatch(save, command, deal);
        if (!result.accepted) throw Error(result.reason);
        save = result.next;
      }
      await page.evaluate(value => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(value)), save);
      await page.reload();
      await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
      if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
      await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
      await touch(page, deal, deal.winningPath.at(-1)!);
      const path = page.locator('#curriculum-victory');
      await expect(path).toContainText(goal.title);
      await expect(path).toContainText('Побед до открытия: 1');
      await expect(page.locator('#next-level')).toBeEnabled();
      await expect.poll(() => path.locator('img').evaluate((icon: HTMLImageElement) => icon.complete && icon.naturalWidth > 0)).toBe(true);
      await page.screenshot({ path: info.outputPath('goal-' + goal.level + '.png'), scale: 'css' });
    }
  });

  for (const caseSize of [{ width: 320, height: 480 }, { width: 412, height: 915 }]) {
    test(`fresh L1 hand, raw drag and two durable payout contacts at ${caseSize.width}×${caseSize.height}`, async ({ page, context }, info) => {
      test.setTimeout(60_000);
      await page.setViewportSize(caseSize);
      await page.goto('/');
      await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
      if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
      const before = await read(page);
      const deal = findDeal(before.attempt.dealId)!;
      expect(deal.campaignLevel).toBe(1);
      const root = page.locator('#game-root');
      await expect(root).toHaveAttribute('data-teaching-gesture', 'drag');
      await page.waitForTimeout(250);
      await page.screenshot({ path: info.outputPath('initial-hand.png') });
      expect((await read(page)).attempt.board).toEqual(before.attempt.board);
      const command = deal.winningPath[0];
      if (command.type !== 'transfer') throw Error('Expected initial category transfer');
      const bounds = (await root.boundingBox())!;
      const frame = boardFrame(bounds.width, bounds.height, before.settings.deckPosition, deal);
      const geometry = layout(before.attempt.board, deal, frame, before.settings.deckSide, before.settings.deckPosition);
      const id = sourceCards(before.attempt.board, command.from, deal, command.root).at(-1);
      const origin = geometry.poses.find(point => point.id === id)!;
      const destination = geometry.targets.find(point => point.location.kind === command.to.kind && point.location.index === command.to.index)!;
      const point = (p: { x: number; y: number }) => ({ x: bounds.x + frame.offsetX + p.x * frame.unit, y: bounds.y + p.y * frame.unit });
      const a = point(origin), b = point(destination);
      const cdp = await context.newCDPSession(page);
      try {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
        for (let i = 1; i <= 12; i++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [
            { x: a.x + (b.x - a.x) * i / 12, y: a.y + (b.y - a.y) * i / 12 },
          ] });
          await page.waitForTimeout(16);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally { await cdp.detach(); }
      await expect.poll(async () => (await read(page)).campaign?.tutorials).toContain('learn:category');
      expect((await read(page)).profile).toEqual(before.profile);
      for (const action of deal.winningPath.slice(1)) await touch(page, deal, action);
      const sheet = page.locator('#result');
      await expect(sheet).toHaveAttribute('data-victory', 'running');
      await expect(page.locator('#win-video-panel')).toBeHidden();
      await expect(page.locator('#result-redeal')).toBeHidden();
      const contacts = await page.evaluate(async () => {
        const result = document.querySelector<HTMLElement>('#result')!;
        const centers = (elem: Element) => {
          const r = elem.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        };
        const distances = { reward: Infinity, wallet: Infinity };
        const counts = { reward: 0, wallet: 0 };
        const start = performance.now();
        const button = document.querySelector<HTMLElement>('#next-level')!;
        const first = centers(button);
        let maxShift = 0, blocked = 0;
        while (result.hasAttribute('data-victory') && performance.now() - start < 3500) {
          const next = centers(button);
          maxShift = Math.max(maxShift, Math.hypot(next.x - first.x, next.y - first.y));
          if (!button.contains(document.elementFromPoint(next.x, next.y))) blocked++;
          for (const kind of ['reward', 'wallet'] as const) {
            const target = document.querySelector(kind === 'reward' ? '#result-earnings .casual-icon' : '#wallet-open .coin-icon')!;
            const finish = centers(target);
            for (const token of result.querySelectorAll(`[data-flight=${kind}]:not([hidden])`)) {
              const moving = centers(token);
              distances[kind] = Math.min(distances[kind], Math.hypot(moving.x - finish.x, moving.y - finish.y));
              counts[kind]++;
            }
          }
          await new Promise(requestAnimationFrame);
        }
        return { distances, counts, maxShift, blocked, longestFrame: Number(result.dataset.victoryMaxFrameMs) };
      });
      const evidence = info.outputPath('contacts-and-geometry.json');
      await writeFile(evidence, JSON.stringify(contacts, null, 2));
      await info.attach('contacts-and-geometry', { path: evidence, contentType: 'application/json' });
      for (const leg of ['reward', 'wallet'] as const) {
        expect(contacts.counts[leg]).toBeGreaterThan(3);
        expect(contacts.distances[leg]).toBeLessThan(7);
      }
      expect(contacts.maxShift).toBeLessThan(1);
      expect(contacts.blocked).toBe(0);
      const won = await read(page);
      expect(won.attempt.board.phase).toBe('won');
      await expect(page.locator('#coins')).toHaveText(String(won.profile.coins));
      await page.screenshot({ path: info.outputPath('actual-victory-final.png') });
      const next = (await page.locator('#next-level').boundingBox())!;
      await page.touchscreen.tap(next.x + next.width / 2, next.y + next.height / 2);
      await expect.poll(async () => findDeal((await read(page)).attempt.dealId)?.campaignLevel).toBe(2);
      expect((await read(page)).profile.coins).toBe(won.profile.coins);
      await expect(page.locator('.victory-effects img')).toHaveCount(0);
    });
  }
});

test('the exact replay still keeps the same Rules4 layout and only charges one life', async ({ page }) => {
  test.skip(!fixtureBuild, 'Requires the separate fixture web build');
  const { deal } = [...hitappsR4Deals()].find(row => row.record.use === 'campaign' && row.penalty === 0 && row.deal.campaignLevel === 31)!;
  const save = profile(deal, 'hitapps-r4-exact-replay-touch');
  save.attempt.board.phase = 'exhausted';
  save.attempt.board.movesLeft = 0;
  await launch(page, save);
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  await expect(page.locator('#result')).toBeVisible();
  await page.locator('#result-redeal').tap();
  await expect.poll(async () => (await read(page)).attempt.id).not.toBe(save.attempt.id);
  const after = await read(page);
  expect(after.attempt.dealId).toBe(deal.id);
  expect(after.attempt.board).toEqual(deal.initial);
  expect(after.campaignLives?.remaining).toBe(4);
});
