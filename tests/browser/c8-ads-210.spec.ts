import { inspectInitialActions } from '../../tools/qa/critical-actions-check.mjs';
import { expect, test, type Page } from '@playwright/test';
import { dailyForDay } from '../../src/content/daily';
import type { Save } from '../../src/domain/types';
import { findDeal } from '../../src/content/campaign';
import { freshSave } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { move, read } from './wallet-fixture';
import { mkdirSync, readFileSync } from 'node:fs';

test.skip(process.env.VITE_ASOC_PROFILE !== 'c8-release-v1', 'Requires the ordinary C8 release profile');

async function installBridge(page: Page, save: Save, filled = false, clip?: { ready: boolean; loading: boolean }) {
  const at = Date.UTC(2026, 10, 25, 12);
  await page.clock.install({ time: new Date(at) });
  await page.addInitScript(({ value, filled, clip }) => {
    let sequence = 0, shown: object | null = null;
    let generation=0,loaded=true,onAd:((event:object)=>void)|undefined;
    let lease:{token:string;generation:number;expires:number;request:Record<string,string>}|undefined;
    const coffee: { phase: string; reason?: string; now: number }[] = [];
    document.addEventListener('solitaire:coffee', event => coffee.push((event as CustomEvent).detail));
    const record: { method: string; options: Record<string, string> }[] = [];
    const method = (name:string) => ({ name,rtype:'promise' });
    const headers = (name: string, list:string[], events=false) => ({
      name,methods:[...list.map(method),...events?[{name:'addListener',rtype:'callback'}, {name:'removeListener',rtype:'callback'}]:[]],
    });
    const key = 'asoc-solitaire.save.v1';
    localStorage.setItem(key, JSON.stringify(value));
    Object.assign(window,{
      androidBridge:{}, p0AdsTrace:record, p0CoffeeTrace: coffee,
      Capacitor: {
        PluginHeaders:[
          headers('App',['getState'],true),
          headers('SolitaireStorage',['get','set','remove','readRecoveryClock']),
          headers('SolitaireAudio',['configure'],true),headers('SolitaireFeedback',['pulse','cancel']),
          headers('SolitaireAnalytics',['report']),
          headers('SolitaireAds',['status','prepareInterstitial','reserveInterstitial','releaseInterstitialReservation','discardInterstitial','show','pending','acknowledge',
            'pendingShown','acknowledgeShown','fullscreenState','hideBanner','measureBanner','placeBanner','dispose'],true),
        ],
        async nativeCallback(plugin:string, _method:string,_options:object,callback:(event:object)=>void){if(plugin==='SolitaireAds')onAd=callback;return 'listener';},
        async nativePromise(plugin:string, method:string, options:Record<string,string>){
          if (plugin==='App') return {isActive:true};
          if (plugin==='SolitaireAudio') return {focused:true};
          if (plugin==='SolitaireStorage') {
            if (method==='get') return {value:localStorage.getItem(options.key)};
            if (method==='set') localStorage.setItem(options.key,options.value);
            if (method==='readRecoveryClock') return { boot:1,elapsed:performance.now() };
            return {};
          }
          if (plugin==='SolitaireAds') {
            record.push({ method, options });
            if(method==='status')return {ready:true,mode:'test',banner:true,interstitial:true,interstitialLoaded:loaded,rewarded:true,
              rewardedLoaded:clip?.ready,rewardedLoading:clip?.loading};
            if(method==='prepareInterstitial'&&!lease){loaded=true;generation++;onAd?.({kind:'interstitial',phase:'loaded'});return {};}
            if(method==='discardInterstitial'){loaded=false;lease=undefined;return {};}
            if(method==='reserveInterstitial'){
              if(!loaded||lease)return {ready:false,reason:lease?'busy':'not_loaded'};
              lease={token:'c8-lease-'+generation,generation,expires:performance.now()+5000,request:{...options}};loaded=false;
              return {ready:true,token:lease.token,generation,expiresInMs:5000};
            }
            if(method==='releaseInterstitialReservation'&&lease?.token===options.token){lease=undefined;loaded=true;return {};}
            if(method==='fullscreenState')return {foreground:true,session:'idle',shown:false};
            if(method==='pending')return {receipts:[],activeLife:null};
            if (method === 'pendingShown') return { shown };
            if (method === 'acknowledgeShown') { shown = null; return {}; }
            if (method === 'show') {
              if(options.reservationToken){
                if(!lease||lease.token!==options.reservationToken||lease.generation!==Number(options.reservationGeneration)||performance.now()>=lease.expires||
                  ['attempt','dealId','mode','placement'].some(key=>lease!.request[key]!==options[key]))return {shown:false,outcome:'unavailable'};
                lease=undefined;
              }
              if (!filled) return { shown: false, outcome: 'unavailable' };
              shown = { ...options, schema: 1, id: 'transport-show-' + ++sequence, shownAt: Date.now() };
              return { shown: true, outcome: 'dismissed' };
            }
            if (method === 'measureBanner') {
              const width = Number(options.viewportWidth), height = innerHeight;
              return { webView: { x: 0, y: 0, width, height }, root: { width, height }, adHeight: 50 };
            }
          }
          return {};
        },
      },
    });
  }, { value: save, filled, clip });
  const actions = (method:string) => page.evaluate(method => (window as unknown as { p0AdsTrace: { method:string; options:Record<string,string> }[] }).p0AdsTrace.filter(call => call.method === method), method);
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready','true');
  return actions;
}

for (const [phase, factor] of [['ready',3], ['ready',5], ['loading',5], ['unavailable',3]] as const) {
  test(`compact victory video ${phase} ×${factor} and free Next`, async ({ page }) => {
    test.skip(process.env.ASOC_Q260_UI !== '1', 'Uses the exact RC audit fixture');
    await page.setViewportSize({ width: 320, height: 480 });
    const { victory: save } = JSON.parse(readFileSync('.recording/issue260/browser-fixtures.json', 'utf8')) as { victory: Save };
    const milestone = save.attempt.victory!;
    save.rewardOffers!.multiplier!.selected[`win-${milestone.balanceVersion}-6`] = factor === 3 ? 'win-triple' : 'win-fivefold';
    await installBridge(page, save, false, { ready: phase === 'ready', loading: phase === 'loading' });
    await page.addStyleTag({ content: ':root{--panel-banner-space:90px!important} #banner-slot{display:block!important;height:90px!important;min-height:90px!important}' });
    await page.locator('#home-play').tap();
    const result = page.locator('#result'), clip = page.locator('#win-video-claim');
    const expected = save.attempt.payout!.reduce((sum, item) => sum + item.coins, milestone.tierBase * (factor - 1));
    await expect(clip).toHaveAccessibleName(`Видео · всего ${expected} монет, ×${factor} к базовой награде`);
    await expect(result).toHaveCSS('opacity', '1');
    if (phase === 'ready') await expect(clip).toBeEnabled(); else {
      await expect(clip).toBeDisabled();
      await expect(page.locator('#win-video-availability')).toContainText(phase === 'loading' ? 'Видео загружается' : 'Видео недоступно'.toLowerCase());
    }
    const selectors = phase === 'ready' ? ['#win-video-claim','#next-level'] : ['#next-level'];
    const actions = await inspectInitialActions(page, selectors, { minimumCssSize: 44, interiorOnly: true });
    expect(actions.map(action=>action.passed), JSON.stringify(actions)).toEqual(selectors.map(() => true));
    const panel=(await result.boundingBox())!, banner=(await page.locator('#banner-slot').boundingBox())!;
    expect(panel.y + panel.height).toBeLessThanOrEqual(banner.y + .5);
    mkdirSync('.recording/issue260/browser', { recursive: true });
    await page.screenshot({path:`.recording/issue260/browser/video-${phase}-x${factor}.png`});
  });
}

/** Observe the JS-to-native boundary. A no-fill response never counts as a display. */
test('one banner slot survives Home to game and closing a modal cannot authorize Coffee', async ({ page }) => {
  const deal = findDeal('campaign-c8-wave-016-c8-core-r1-rights-r1')!;
  const save = freshSave(deal, 'asoc-ads-checkpoint');
  save.contentVersion = 8; save.settings.reducedMotion = true;
  save.platform = { receipts: [], continuedAttempts: [], continueCredits: 0, lastFullscreenAt: 0,
    winsSinceInterstitial: 0, completedCampaign: Array.from({ length: 15 }, (_, i) => campaignId(i + 1)) };
  const actions = await installBridge(page, save);
  await expect(page.locator('#home')).toBeVisible();
  await expect(page.locator('#app > #banner-slot')).toBeVisible();
  await expect.poll(async()=>(await actions('placeBanner')).length).toBe(1);
  const box = await page.locator('#banner-slot').boundingBox();
  await page.locator('#home-play').tap();
  await expect(page.locator('#play-screen')).toBeVisible();
  expect(await page.locator('#banner-slot').boundingBox()).toEqual(box);
  expect(await actions('hideBanner')).toHaveLength(0);
  await move(page,deal,deal.winningPath[0]);
  await page.locator('#menu').tap();
  await expect(page.locator('#settings-done')).toBeVisible();
  await page.clock.fastForward(181_000);
  expect(await actions('show')).toHaveLength(0);
  expect(await actions('hideBanner')).toHaveLength(0);
  expect(await actions('placeBanner')).toHaveLength(1);
  const dialog = await page.locator('#settings').boundingBox();
  expect(dialog!.y + dialog!.height).toBeLessThanOrEqual(box!.y);
  await page.locator('#settings-done').tap();
  await page.clock.fastForward(300_000);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  expect(await actions('show')).toHaveLength(0);
  await move(page, deal, deal.winningPath[1]);
  await expect(page.locator('.coffee-pause-label')).toBeVisible();
  expect(await actions('show')).toHaveLength(0);
  await expect.poll(async () => (await actions('show')).length).toBe(1);
  expect((await actions('show'))[0].options).toMatchObject({kind:'interstitial',placement:'ads-break'});
  expect((await read(page)).attempt.adBreakShown).toBeUndefined();
  expect((await read(page)).profile.coins).toBe(save.profile.coins);
});

for (const mode of ['campaign', 'daily'] as const) {
  test(`three durable Coffee callbacks in a single ${mode} attempt`, async ({ page }) => {
    const deal = mode === 'daily' ? dailyForDay('2026-11-25') : findDeal('campaign-c8-wave-016-c8-core-r1-rights-r1')!;
    const save = freshSave(deal, 'repeat-ad-checkpoint');
    save.contentVersion = 8;
    save.settings.reducedMotion = true;
    save.platform = { receipts: [], continuedAttempts: [], continueCredits: 0, lastFullscreenAt: 0,
      winsSinceInterstitial: 0, completedCampaign: Array.from({ length: 15 }, (_, i) => campaignId(i + 1)) };
    const calls = await installBridge(page, save, true);
    await page.locator(mode === 'campaign' ? '#home-play' : '#daily-play').tap();
    await expect(page.locator('#play-screen')).toBeVisible();
    for (const [index, action] of deal.winningPath.slice(0, 3).entries()) {
      await page.clock.fastForward(181_000);
      expect(await calls('show')).toHaveLength(index);
      await move(page, deal, action);
      const before = await read(page);
      await expect.poll(async () => (await read(page)).campaignAds?.coffeeDisplays?.[0]?.count).toBe(index + 1);
      const after = await read(page);
      expect(after.attempt.id).toBe(before.attempt.id);
      expect(after.attempt.board).toEqual(before.attempt.board);
      expect(after.profile.coins).toBe(before.profile.coins);
      expect((await calls('show'))[index].options).toMatchObject({ mode, placement: 'ads-break' });
    }
    const trace = await page.evaluate(() => (window as unknown as { p0CoffeeTrace: { phase: string; now: number }[] }).p0CoffeeTrace);
    const notices = trace.filter(row => row.phase === 'notice-painted');
    const requests = trace.filter(row => row.phase === 'request');
    expect(notices).toHaveLength(3);
    expect(requests.every((row, index) => row.now - notices[index].now >= 1200)).toBe(true);
  });
}

test('Settings → Home shows menu interstitial only after the shared clock, with a preserved board', async ({ page }) => {
  const deal = findDeal('campaign-c8-wave-016-c8-core-r1-rights-r1')!;
  const save = freshSave(deal, 'menu-ad-checkpoint');
  save.contentVersion = 8;
  save.settings.reducedMotion = true;
  save.platform = { receipts: [], continuedAttempts: [], continueCredits: 0, lastFullscreenAt: 0,
    winsSinceInterstitial: 0, completedCampaign: Array.from({ length: 15 }, (_, i) => campaignId(i + 1)) };
  const calls = await installBridge(page, save, true);
  const goHome = async () => {
    await page.locator('#menu').tap();
    await page.locator('#levels-open').tap();
    await expect(page.locator('#home')).toBeVisible();
    await expect(page.locator('#home-play')).toBeEnabled();
  };
  await page.locator('#home-play').tap();
  const board = (await read(page)).attempt.board;
  await goHome();
  expect(await calls('show')).toHaveLength(0);
  await page.clock.fastForward(121_000);
  await page.locator('#home-play').tap();
  await goHome();
  expect((await calls('show')).map(c => c.options.placement)).toEqual(['menu']);
  expect((await read(page)).platform?.lastFullscreenAt).toBeGreaterThan(0);
  await page.locator('#home-play').tap();
  await goHome();
  expect(await calls('show')).toHaveLength(1);
  expect((await read(page)).attempt.board).toEqual(board);
});

test('L2 teaching and the next L3 lesson suppress forced advertising even after cooldown', async ({ page }) => {
  test.setTimeout(75_000);
  const deal = findDeal('campaign-c8-dealer-002')!;
  const save = freshSave(deal, 'start-ad-checkpoint');
  save.contentVersion = 8;
  save.settings.reducedMotion = true;
  save.platform = { receipts: [], continuedAttempts: [], continueCredits: 0, lastFullscreenAt: 0,
    winsSinceInterstitial: 0, completedCampaign: [campaignId(1)] };
  const calls = await installBridge(page, save, true);
  await expect.poll(async () => (await calls('placeBanner')).length).toBe(1);
  await page.locator('#home-play').tap();
  await expect(page.locator('#lesson-copy')).toHaveText('Положите тему в верхний слот.');
  expect(await calls('hideBanner')).toHaveLength(0);
  expect(await calls('placeBanner')).toHaveLength(1);
  await page.clock.fastForward(121_000);
  for (const action of deal.winningPath) await move(page, deal, action);
  expect(await calls('show')).toHaveLength(0);
  await expect(page.locator('#next-level')).toBeVisible();
  if (await page.locator('#next-level').textContent() === 'Забрать') await page.locator('#next-level').tap();
  await page.locator('#next-level').tap();
  await expect.poll(async () => findDeal((await read(page)).attempt.dealId)?.campaignLevel).toBe(3);
  expect(await calls('show')).toHaveLength(0);
  expect(await calls('hideBanner')).toHaveLength(0);
});

test('checks initial actions and banner boundaries at short and normal viewport sizes', async ({ page }, info) => {
  const deal = findDeal('campaign-c8-dealer-002')!;
  const save = freshSave(deal, 'banner-critical-ui');
  save.contentVersion = 8;
  save.settings.reducedMotion = true;
  save.platform = { receipts: [], continuedAttempts: [], continueCredits: 0, lastFullscreenAt: 0,
    winsSinceInterstitial: 0, completedCampaign: [campaignId(1)] };
  const actions = await installBridge(page, save);
  const measurements = [];
  for (const [width, height] of [[320,480], [360,640], [393,851]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
    const [play] = await inspectInitialActions(page, ['#home-play'], { interiorOnly: true });
    expect(play, JSON.stringify(play)).toMatchObject({ passed: true });
    await page.touchscreen.tap(play.rect!.x + play.rect!.width / 2, play.rect!.y + play.rect!.height / 2);
    await expect(page.locator('#play-screen')).toBeVisible();
    await page.locator('#menu').tap();
    await expect(page.locator('#settings[open]')).toBeVisible();
    const banner = (await page.locator('#banner-slot').boundingBox())!;
    const settings = (await page.locator('#settings').boundingBox())!;
    expect(settings.y + settings.height).toBeLessThanOrEqual(banner.y);
    const [done] = await inspectInitialActions(page, ['#settings-done'], { interiorOnly: true });
    measurements.push({width, height, banner, settings, done});
    expect(done, JSON.stringify(done)).toMatchObject({ passed: true });
    await info.attach(`settings-${width}x${height}`, { body: await page.screenshot(), contentType: 'image/png' });
    await page.touchscreen.tap(done.rect!.x + done.rect!.width / 2, done.rect!.y + done.rect!.height / 2);
    await expect(page.locator('#settings[open]')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  }
  expect(await actions('show')).toHaveLength(0);
  await info.attach('critical actions', { body: JSON.stringify(measurements, null, 2), contentType: 'application/json' });
});
