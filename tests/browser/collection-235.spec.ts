import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { campaignDeals, archivedCampaignCore, campaignIssuance, findDeal } from '../../src/content/campaign';
import { release255Core } from '../../src/content/release255';
import { dailyForDay } from '../../src/content/daily';
import { campaignId } from '../../src/domain/progression';
import { dispatch } from '../../src/domain/engine';
import { COLLECTION_ALBUMS, initializeCollection, settleCollection } from '../../src/domain/events/collection';
import { recordTaskSignal, scheduleTasks } from '../../src/domain/events/daily-tasks';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { play, profileAt } from '../fixtures/functional-audit-225';
import { openingMove } from '../../tools/qa/issue261-opening';
import type { Save } from '../../src/domain/types';

const SAVE_KEY = 'asoc-solitaire.save.v1';
test.skip(process.env.ASOC_ISSUE235 !== '1', 'Run on the ordinary #235 RC profile');
test.use({video:{mode:'on',size:{width:393,height:851}}});
test.describe.configure({ timeout: 75_000 });

function collectionFixture() {
  const entry = release255Core(10, archivedCampaignCore(10)).byLevel.get(10)!.find(row => row.penalty === 0)!;
  const deal = findDeal(entry.deal.id + '-m1')!;
  let save = profileAt(deal, 'issue235-browser');
  save.settings.reducedMotion = false;
  save.attempt.issuance = campaignIssuance(save, campaignDeals[9], deal);
  save.campaign!.tutorials.push('intro:bonus-foundation', 'intro:bonus-tableau', 'learn:covered-waste', 'learn:ordered', 'ftue:shuffle-used:r1');
  save.attempt.teachingAds = { version: 1, ordinary: 2 };
  const index = deal.winningPath.length - 1;
  for (const move of deal.winningPath.slice(0,index)) {
    const result = dispatch(save, move, deal);
    if (!result.accepted) throw Error(result.reason);
    save = result.next;
  }
  save.attempt.telemetry = { started: true, finished: false, activeMs: 1000 };
  return { save, index };
}
function wonFixture() {
  const {save,index} = collectionFixture();
  const deal = findDeal(save.attempt.dealId)!;
  return play(save,deal,deal.winningPath.slice(index));
}
async function load(page: Page, save: Save) {
  // These tests enter Collection directly. Treasure has its own focused intro test.
  const treasure = observeTreasureSave(save, Date.now());
  if (treasure) treasure.introSeen = true;
  await page.addInitScript(({key, value}) => { if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(value)); }, {key:SAVE_KEY,value:save});
  await page.goto('/');
  const app = page.locator('#app[data-ready=true]');
  const fatal = page.locator('.fatal');
  await app.or(fatal).waitFor();
  expect(await fatal.locator('details p').allTextContents()).toEqual([]);
}
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as Save, SAVE_KEY);
async function inside(page: Page, container: string, selectors: string[]) {
  const geometry = await page.evaluate(({container,selectors}) => {
    const box = document.querySelector<HTMLElement>(container)!;
    const targets = selectors.map(selector => {
      const target=document.querySelector<HTMLElement>(selector)!;
      const r=target.getBoundingClientRect();
      return { selector, height:r.height, clip: r.top < 0 || r.bottom > innerHeight+1 || r.left < 0 || r.right > innerWidth + 1,
        hits: [[.5,.5],[.18,.2],[.82,.2],[.18,.8],[.82,.8]].every(([x,y]) =>
          target.contains(document.elementFromPoint(r.left+x*r.width,r.top+y*r.height))) };
    });
    return { client:box.clientHeight, scroll:box.scrollHeight, targets };
  },{container,selectors});
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.client+1);
  for(const item of geometry.targets) {
    expect(item.clip, item.selector).toBe(false);
    expect(item.hits, item.selector).toBe(true);
    expect(item.height,item.selector).toBeGreaterThanOrEqual(44);
  }
}

test('home, actual winning move, committed album reveal and exact outcome return', async ({ page }, info) => {
  const {save,index} = collectionFixture();
  await load(page,save);
  await expect(page.locator('#home[data-collection-shell]')).toBeVisible();
  await inside(page,'#home',['#home-play','#menu-events','#menu-collection']);
  await page.screenshot({path:info.outputPath('01-home.png')});
  await page.locator('#menu-events').tap();
  await inside(page,'#home',['#events-inbox','#events-view-all']);
  await page.screenshot({path:info.outputPath('02-events.png')});
  await page.locator('#menu-collection').tap();
  await inside(page,'#home',['#collection-open','#collection-gallery-open']);
  await page.locator('#collection-open').tap();
  await inside(page,'#collection-album',['#collection-part-0','#collection-album .secondary']);
  await expect(page.locator('#collection-balance b')).toHaveText('18');
  await page.screenshot({path:info.outputPath('03-before-fragment.png')});
  await page.locator('#collection-album .secondary').tap();
  await page.locator('#menu-home').tap();
  await page.locator('#home-play').tap();
  await page.waitForSelector('#game-root[data-dealing="0"]');
  const before = await saved(page);
  const p = openingMove(before,(await page.locator('#game-root').boundingBox())!,index);
  for(const point of p.points) await page.touchscreen.tap(point.x,point.y);
  await expect(page.locator('#result[data-larets][open]')).toBeVisible();
  await expect.poll(async ()=>(await saved(page)).attempt.board.phase).toBe('won');
  await expect(page.locator('#result .result-star > img')).toHaveAttribute('src', 'art/rewards269/larets-open.webp');
  await inside(page,'#result',['#next-level','#larets-puzzles']);
  await page.screenshot({path:info.outputPath('04-larets.png'),animations:'disabled'});
  const won = await saved(page);
  await expect(page.locator('#larets-puzzles')).toHaveText('+2');
  await page.getByRole('button',{name:'Открыть альбом',exact:true}).tap();
  await expect(page.locator('#collection-balance b')).toHaveText('20');
  await page.locator('#collection-part-0').tap();
  await expect(page.locator('#collection-balance b')).toHaveText('19');
  await expect(page.locator('#collection-part-0')).toHaveAttribute('data-open','true');
  await page.waitForTimeout(690);
  await page.screenshot({path:info.outputPath('05-open-fragment.png')});
  await page.locator('#collection-album .secondary').tap();
  await expect(page.locator('#result[data-larets][open]')).toBeVisible();
  const returned = await saved(page);
  expect(returned.attempt.id).toBe(won.attempt.id);
  expect(returned.profile.coins).toBe(won.profile.coins);
  expect(returned.events?.collections?.campaign?.wins).toEqual(won.events?.collections?.campaign?.wins);
  await page.locator('#next-level').tap();
  await expect.poll(async ()=>(await saved(page)).attempt.id).not.toBe(won.attempt.id);
  await expect(page.locator('#level-number')).toHaveText('Уровень 11');
  await expect(page.locator('#home')).toBeHidden();
});

test('actual grand claim and superfinal settle once with reload', async ({ page }, info) => {
  const {save} = collectionFixture();
  save.platform!.completedCampaign=Array.from({length:200},(_,i)=>campaignId(i+1));
  initializeCollection(save);
  for(const album of COLLECTION_ALBUMS) {
    for(const picture of album.pictures) {
      for(let part=0;part<6;part++) expect(settleCollection(save,{kind:'fragment',id:picture.id,part})).toBe(true);
      expect(settleCollection(save,{kind:'picture',id:picture.id})).toBe(true);
    }
    if (album.id !== 'A11') expect(settleCollection(save,{kind:'album',id:album.id})).toBe(true);
  }
  await load(page,save);
  await page.locator('#menu-collection').tap();
  await page.locator('#collection-open').tap();
  await expect(page.locator('#collection-frame')).toHaveAttribute('data-phase','grand');
  await page.locator('#collection-action').tap();
  await expect(page.locator('#collection-action')).toHaveText('Дальше');
  await page.screenshot({path:info.outputPath('grand-A11.png'),animations:'disabled'});
  await page.locator('#collection-album .secondary').tap();
  await page.locator('#menu-events').tap();
  await page.locator('#events-inbox').tap();
  await expect(page.locator('#collection-inbox-collection')).toHaveText('Суперфинал коллекции');
  await page.locator('#collection-inbox-collection').tap();
  await expect(page.locator('#collection-frame')).toHaveAttribute('data-phase','final');
  await expect(page.locator('#collection-balance b')).toHaveText('4');
  await page.locator('#collection-action').tap();
  await expect(page.locator('#collection-action')).toHaveText('Дальше');
  expect((await saved(page)).profile.coins).toBe(save.profile.coins+200);
  expect((await saved(page)).profile.hints).toBe(save.profile.hints+1);
  await page.screenshot({path:info.outputPath('superfinal-A00-G.png'),animations:'disabled'});
  await page.reload();
  await page.locator('#menu-collection').tap();
  await page.locator('#collection-open').tap();
  await expect(page.locator('#collection-frame')).toHaveAttribute('data-phase','finished');
  expect((await saved(page)).events?.collections?.campaign?.final).toBe(true);
});

for (const [earned, claimed, progress, label] of [
  [0, 0, 1, 'Серия побед · 1/2'], [1, 1, 2, 'Серия побед · 2/3'],
  [2, 2, 4, 'Серия побед · 4/5'], [2, 1, 1, 'Серия побед · наград готово 1'],
  [0, 0, 0, 'Пять побед · 5/5'],
] as const) {
  test(`the result and details agree on ${label}`, async ({page}) => {
    const save = wonFixture();
    if (label.startsWith('Пять')) {
      delete save.meta!.winStreak;
      save.attempt.payout!.push({key:'legacy-cycle',label:'Подарок',reason:'campaign_win_cycle',coins:100});
    } else {
      save.meta!.winCycle = 0;
      save.meta!.winStreak = {version:1,earned,claimed,progress};
    }
    await load(page,save);
    await page.locator('#home-play').tap();
    await expect(page.locator('#larets-details')).toContainText(label);
    await page.locator('#larets-details').tap();
    await expect(page.locator('#collection-details-copy')).toContainText(label.startsWith('Пять') ? 'Пять побед: 5 из 5' : label);
    await page.locator('#collection-details [aria-label="Назад"]').tap();
    await expect(page.locator('#larets-details')).toContainText(label);
    expect((await saved(page)).attempt.id).toBe(save.attempt.id);
  });
}

test('Daily clears the prior campaign result accessibility label', async ({page}) => {
  await page.clock.setFixedTime(new Date(2026,11,3,12));
  const save = wonFixture();
  const daily = dailyForDay('2026-12-03');
  const dailySave = play(profileAt(daily,'audit235-daily'),daily,daily.winningPath);
  save.parked = {...save.parked,daily:dailySave.attempt};
  delete save.meta!.winStreak;
  save.meta!.winCycle = 4;
  save.meta!.dailyDates = ['2026-12-03'];
  save.meta!.lastDaily = '2026-12-03';
  save.meta!.dailyStreak = 1;
  await load(page,save);
  await page.locator('#home-play').tap();
  await expect(page.locator('#result[open]')).toBeVisible();
  await expect(page.locator('#result-meta')).toHaveAttribute('aria-label', 'Пять побед: 4 из 5');
  await page.keyboard.press('Escape');
  await page.locator('#menu').tap();
  await page.locator('#levels-open').tap();
  await page.locator('#menu-events').tap();
  await page.locator('#daily-play').tap();
  await expect(page.locator('#larets-details')).toContainText('Серия дней · 1');
  await expect(page.locator('#result-meta')).not.toHaveAttribute('aria-label', /.+/);
  await page.locator('#larets-details').tap();
  await expect(page.locator('#collection-details-copy')).toContainText('Серия дней · 1');
});

for (const ambiguous of [false,true]) {
  test(`the result exposes the ${ambiguous?'ambiguous':'failed'} transition without moving Next`, async ({page}) => {
    const save = wonFixture();
    await load(page,save);
    await page.locator('#home-play').tap();
    const next = page.locator('#next-level');
    await expect(next).toBeVisible();
    const geometry = await next.boundingBox();
    await page.evaluate(({key, id, ambiguous}) => {
      const write = Storage.prototype.setItem, read = Storage.prototype.getItem;
      let failRead = false;
      Storage.prototype.setItem = function (name, value) {
        if (name !== key || JSON.parse(value).attempt.id === id) return write.call(this,name,value);
        Storage.prototype.setItem = write;
        if (ambiguous) { write.call(this,name,value); failRead = true; }
        throw Error('Injected transition write failure');
      };
      Storage.prototype.getItem = function (name) {
        if (name === key && failRead) {
          failRead = false;
          Storage.prototype.getItem = read;
          throw Error('Injected read-back failure');
        }
        return read.call(this,name);
      };
    },{key:SAVE_KEY,id:save.attempt.id,ambiguous});
    await next.tap();
    const error = page.locator('#result-continue-error');
    await expect(error).toBeVisible();
    await expect(error).toBeInViewport();
    await expect(error).toContainText(ambiguous?'Проверьте, сохранился':'Не удалось сохранить переход');
    expect(await next.boundingBox()).toEqual(geometry);
    const disk = await saved(page);
    expect(disk.attempt.id === save.attempt.id).toBe(!ambiguous);
    expect(disk.profile.coins).toBe(save.profile.coins);
    if (ambiguous) {
      await inside(page,'#result',['#result-save-retry','#next-level']);
      await page.locator('#result-save-retry').tap();
    } else {
      await page.locator('#larets-details').tap();
      await page.locator('#collection-details [aria-label="Назад"]').tap();
      await expect(error).toBeVisible();
      await next.tap();
    }
    await expect(page.locator('#level-number')).toHaveText('Уровень 11');
    await expect(page.locator('#result')).toBeHidden();
    expect((await saved(page)).profile.coins).toBe(save.profile.coins);
    if (ambiguous) expect((await saved(page)).attempt.id).toBe(disk.attempt.id);
  });
}

test('the inbox separates spendable puzzles and a zero-balance picture and album claim', async ({page}) => {
  const {save} = collectionFixture();
  save.platform!.completedCampaign = Array.from({length:18},(_,i)=>campaignId(i+1));
  save.meta!.winStreak = {version:1,earned:1,claimed:0,progress:0};
  const now = Date.now();
  expect(scheduleTasks(save, now, [{ id: 'inbox-first-win', kind: 'CompleteLevels', target: 1,
    prize: { kind: 'Coins', quantity: 15 } }])).toBe(true);
  expect(recordTaskSignal(save, now, { id: 'inbox-win', kind: 'CompleteLevels', channel: 'board', amount: 1 })).toBe(true);
  initializeCollection(save);
  for (const picture of COLLECTION_ALBUMS[0].pictures) {
    for (let part=0;part<6;part++) expect(settleCollection(save,{kind:'fragment',id:picture.id,part})).toBe(true);
    if (picture.id !== COLLECTION_ALBUMS[0].pictures[2].id) expect(settleCollection(save,{kind:'picture',id:picture.id})).toBe(true);
  }
  await load(page,save);
  await expect(page.locator('#menu-collection')).toHaveAttribute('data-ready','');
  await page.locator('#menu-events').tap();
  await page.locator('#events-inbox').tap();
  const copy=page.locator('#collection-details-copy');
  await expect(copy).toContainText('Доступно наград: 4');
  const route=page.locator('#collection-inbox-collection');
  await expect(route).toHaveText('Готовая картина');
  await page.locator('#collection-inbox-cycle').waitFor({state:'visible'});
  await expect(page.locator('#collection-inbox-tasks')).toBeVisible();
  await route.tap();
  await expect(page.locator('#collection-balance b')).toHaveText('0');
  await expect(page.locator('#collection-frame')).toHaveAttribute('data-phase','complete');
  await page.locator('#collection-action').tap();
  await page.locator('#collection-album .secondary').tap();
  await expect(copy).toContainText('Доступно наград: 4');
  await expect(route).toHaveText('Готовый альбом');
  await route.tap();
  await expect(page.locator('#collection-balance b')).toHaveText('0');
  await expect(page.locator('#collection-frame')).toHaveAttribute('data-phase','grand');
  await page.locator('#collection-action').tap();
  await page.locator('#collection-album .secondary').tap();
  await expect(copy).toContainText('Доступно наград: 3');
  await expect(route).toBeHidden();
  await expect(page.locator('#menu-collection')).not.toHaveAttribute('data-ready','');
  const after=await saved(page);
  expect(after.profile.coins-save.profile.coins).toBe(300);
  expect(after.profile.hints-save.profile.hints).toBe(1);
  expect(after.platform?.receipts).toEqual(save.platform?.receipts);
});
