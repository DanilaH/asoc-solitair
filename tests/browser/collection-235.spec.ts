import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { campaignDeals, archivedCampaignCore, campaignIssuance, findDeal } from '../../src/content/campaign';
import { release255Core } from '../../src/content/release255';
import { campaignId } from '../../src/domain/progression';
import { dispatch } from '../../src/domain/engine';
import { COLLECTION_ALBUMS, initializeCollection, settleCollection } from '../../src/domain/events/collection';
import { profileAt } from '../fixtures/functional-audit-225';
import { openingMove } from '../../tools/qa/issue261-opening';
import type { Save } from '../../src/domain/types';

const SAVE_KEY = 'asoc-solitaire.save.v1';
test.skip(process.env.ASOC_ISSUE235 !== '1', 'Run on the ordinary #235 RC profile');
test.use({video:{mode:'on',size:{width:393,height:851}}});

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
async function load(page: Page, save: Save) {
  await page.addInitScript(({key, value}) => { if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(value)); }, {key:SAVE_KEY,value:save});
  await page.goto('/');
  await page.locator('#app[data-ready=true]').waitFor();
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
  await expect(page.locator('#result .chest-lid')).toHaveCSS('animation-name', 'larets-hinge');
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
  await page.locator('#collection-action').tap();
  await expect(page.locator('#collection-frame')).toHaveAttribute('data-phase','final');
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
