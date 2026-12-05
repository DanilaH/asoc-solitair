import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Save } from '../../src/domain/types';
// @ts-expect-error The same plain Node probe is used by the Android recorder.
import { assertContinuousLevelTransition, observeLevelTransition, readLevelTransition } from '../../tools/qa/level-transition-frames.mjs';

test.skip(process.env.ASOC_FINAL_PLAYTEST !== '1', 'Dedicated exact RC release checks');
const dir = '.recording/final-playtest';
const cases = process.env.ASOC_FINAL_PLAYTEST === '1' ? JSON.parse(readFileSync(dir + '/fixtures.json','utf8')) as {
  home: Record<string, Save>; ordinary: Save; rewarded: Save; defeat: Save;
} : undefined;
const old = process.env.ASOC_FINAL_BASELINE === '1';

async function seed(page: Page, save: Save, delay = false, videoMode: 'off' | 'loading' | 'ready' = 'off') {
  await page.addInitScript(({ save, delay, videoMode }) => {
    const key = 'asoc-solitaire.save.v1';
    localStorage.setItem(key, JSON.stringify(save));
    if (!delay && videoMode === 'off') return;
    let releaseSave: (() => void) | undefined;
    const delayed = (key: string, value: string) => delay && key === 'asoc-solitaire.save.v1' &&
      JSON.parse(value).attempt.dealId !== save.attempt.dealId;
    const methods = (name: string, list: string[], events = false) => ({ name, methods: [
      ...list.map(name => ({ name, rtype: 'promise' })),
      ...events ? [{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'callback'}] : [],
    ] });
    let appState: ((value: {isActive:boolean})=>void) | undefined;
    Object.assign(window, { androidBridge: {}, finalQaReleaseSave: () => { releaseSave?.(); },
      finalQaBackground: (value:boolean) => appState?.({isActive:!value}), Capacitor: {
        PluginHeaders: [
          methods('App',['getState'],true),
          methods('SolitaireStorage',['get','set','remove','readRecoveryClock']),
          methods('SolitaireAudio',['configure'],true), methods('SolitaireFeedback',['pulse','cancel']),
          methods('SolitaireAnalytics',['report']),
          methods('SolitaireAds',['status','prepareInterstitial','show','pending','acknowledge',
            'pendingShown','acknowledgeShown','fullscreenState','hideBanner','measureBanner','placeBanner','dispose'],true),
        ],
        async nativeCallback(plugin:string, method:string, options: {eventName:string}, callback:(value:{isActive:boolean})=>void) {
          if (plugin === 'App' && method === 'addListener' && options.eventName === 'appStateChange') appState = callback;
          return 'fixture-listener';
        },
        async nativePromise(plugin:string, method:string, options:{key:string;value:string}) {
          if (plugin === 'App') return {isActive:true};
          if (plugin === 'SolitaireAudio') return {focused:true};
          if (plugin === 'SolitaireAnalytics') return {accepted:true};
          if (plugin === 'SolitaireStorage') {
            if (method === 'get') return {value:localStorage.getItem(options.key)};
            if (method === 'set') {
              if (delayed(options.key,options.value) && !releaseSave) {
                await new Promise<void>(resolve => { releaseSave = resolve; document.body.dataset.qaSaveWaiting = ''; });
              }
              localStorage.setItem(options.key,options.value);
            }
            if (method === 'readRecoveryClock') return {boot:1,elapsed:performance.now()};
          }
          if (plugin === 'SolitaireAds') {
            if (method==='status') return {mode:'test',ready:true,banner:false,interstitial:false,rewarded:videoMode !== 'off',rewardedLoaded:videoMode === 'ready',rewardedLoading:videoMode === 'loading'};
            if (method==='pending') return {receipts:[]};
            if (method==='pendingShown') return {shown:null};
            if (method==='fullscreenState') return {foreground:true,session:'idle'};
          }
          return {};
        },
      },
    });
  }, { save, delay, videoMode });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{ timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
}

async function bannerBand(page: Page, enabled: boolean) {
  await page.evaluate(on => {
    document.body.classList.add('platform-native');
    document.documentElement.toggleAttribute('data-banner-slot',on);
  }, enabled);
  await page.addStyleTag({ content: `:root{--native-safe-top:24px;--native-safe-bottom:32px}
    ${enabled ? '#banner-slot{display:block!important;height:60px!important}' : ''}` });
}

const viewportSizes = [[320,480],[320,568],[360,640],[393,851],[412,932],[430,1016]];
for (const [width,height] of viewportSizes) test(`Home fits real unlock states at ${width}×${height}`, async ({ browser }) => {
  test.skip(old && (width !== 393 || height !== 851),'One exact baseline reproduction');
  test.setTimeout(100000);
  const results = [];
  for (const withBanner of old ? [true] : [false,true]) {
    const context = await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
    let playY: number | undefined;
    for (const level of old ? [5] : [1,2,5,6,7,10,100]) {
      const page = await context.newPage();
      await seed(page,cases!.home[level]);
      await bannerBand(page,withBanner);
      await expect(page.locator('#home-play')).toBeVisible();
      await page.locator('#home').evaluate(home => Promise.allSettled(home.getAnimations().map(animation => animation.finished)));
      const layout = await page.evaluate(() => {
        const root = document.querySelector<HTMLElement>('#home')!, tray=root.querySelector<HTMLElement>('.home-v5-stage, .casual-tray:not([hidden] .casual-tray)')!;
        const box = root.getBoundingClientRect();
        const controls = Array.from(root.querySelectorAll('button')).filter(button => button.getClientRects().length && !button.closest('[hidden]')).map(button=>{
          const r=button.getBoundingClientRect();
          return {id:button.id,x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};
        });
        return { root:box.toJSON(), overflow:root.scrollHeight-root.clientHeight, trayOverflow:tray.scrollHeight-tray.clientHeight, controls };
      });
      results.push({withBanner,level,...layout});
      if (old || withBanner || level===5) await page.screenshot({path:`${dir}/${old?'before':'after'}-home-${width}-${height}-${level}-${withBanner}.png`});
      const bonus = layout.controls.find(c=>c.id==='daily-bonus-open');
      if (old) { expect(layout.overflow > 1 || Boolean(bonus && bonus.h > 105)).toBe(true); await page.close(); continue; }
      expect(layout.overflow,JSON.stringify(layout)).toBeLessThanOrEqual(1);
      expect(layout.trayOverflow).toBeLessThanOrEqual(1);
      const play = layout.controls.find(control => control.id === 'home-play')!;
      playY ??= play.y;
      expect(Math.abs(play.y - playY), `Primary action shifted at L${level}`).toBeLessThanOrEqual(1);
      for (const item of layout.controls) {
        expect(item.w,item.id).toBeGreaterThanOrEqual(44);
        expect(item.h,item.id).toBeGreaterThanOrEqual(44);
        expect(item.bottom,item.id).toBeLessThanOrEqual(layout.root.bottom+.5);
        expect(item.right,item.id).toBeLessThanOrEqual(layout.root.right+.5);
      }
      if (bonus) expect(bonus.h).toBeLessThanOrEqual(90);
      await page.close();
    }
    await context.close();
  }
  writeFileSync(`${dir}/home-${width}-${height}.json`,JSON.stringify(results,null,2));
});

for (const background of [false,true]) test(`Next keeps one result-to-board handoff with a blocked save and background=${background}`, async ({ page }) => {
  test.skip(old && background,'Baseline needs one reproduction');
  await seed(page,cases!.ordinary,true);
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  const result = page.locator('#result');
  await expect(result).toBeVisible();
  await observeLevelTransition(page,'#next-level');
  await page.locator('#next-level').tap();
  await expect(page.locator('body')).toHaveAttribute('data-qa-save-waiting','');
  if (old) await expect(result).toBeHidden();
  else {
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute('inert','');
    await page.keyboard.press('Escape');
    await expect(result).toBeVisible();
    if (background) await page.evaluate(() => (window as any).finalQaBackground(true));
  }
  await page.waitForTimeout(250); // Measured failure scenario, no production delay.
  if (!old && background) await page.evaluate(() => (window as any).finalQaBackground(false));
  await page.evaluate(() => (window as any).finalQaReleaseSave());
  await page.waitForFunction(() => (window as any).__levelTransitionFrames?.ended);
  const trace = await readLevelTransition(page);
  writeFileSync(`${dir}/${old?'before':'after'}-frames-${background}.json`,JSON.stringify(trace,null,2));
  if (old) expect(trace.frames.some((row:{result:boolean;deal:string})=>!row.result&&row.deal===trace.before)).toBe(true);
  else assertContinuousLevelTransition(trace);
});

test('victory asset and video glyphs are painted in ready, loading and resource-only actions',async({page})=>{
  test.skip(old,'Used on the fixed candidate');
  mkdirSync(dir,{recursive:true});
  await seed(page,cases!.rewarded,false,'loading');
  await bannerBand(page,true);
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  const title = page.locator('#result-title');
  await expect(title).toBeVisible();
  if (await page.locator('#result[data-larets]').count()) {
    await expect(title).toHaveText('Всё сошлось!');
    await expect(title).toHaveCSS('color', 'rgb(255, 241, 210)');
    const chest = page.locator('#result .result-star > img');
    await expect(chest).toBeVisible();
    await expect(chest).toHaveAttribute('src', /larets-open\.webp/);
    expect(await chest.evaluate(async (image: HTMLImageElement) => {
      await image.decode();
      return image.naturalWidth;
    })).toBeGreaterThan(100);
  } else {
    await expect(title).toHaveCSS('background-image',/victory-lettering\.svg/);
    const loaded = await title.evaluate(() => {
      const img=new Image();img.src='/art/ui/victory-lettering.svg';
      return img.decode().then(()=>img.naturalWidth);
    });
    expect(loaded).toBe(362);
  }
  const win=page.locator('#win-video-claim');
  await expect(win).toBeDisabled();
  await expect(win.locator(':scope > .video-glyph')).toHaveCount(1);
  await expect(page.locator('#next-level .video-glyph')).toHaveCount(0);
  await expect(page.locator('#result')).toHaveCSS('opacity','1');
  await page.screenshot({path:dir+'/victory-asset-and-loading-video.png'});
  const staticActions = ['video-hint','video-undo','bonus-video','theme-video-claim','coffee-watch','campaign-life-video'];
  for (const id of staticActions) await expect(page.locator('#'+id+' > .video-glyph')).toHaveCount(1);
  for (const id of ['shop-free-claim','campaign-life-coin','campaign-life-credit','bonus-buy','bonus-credit','bonus-foundation','bonus-tableau'])
    await expect(page.locator('#'+id+' .video-glyph')).toHaveCount(0);
  const backdrop = await page.locator('#result').evaluate(node=>getComputedStyle(node,'::backdrop').bottom);
  expect(backdrop).toBe('0px');
});


test('ready video actions and spending saved moves use distinct icons after rendering', async ({ browser }) => {
  test.skip(old, 'Used on the fixed candidate');
  const context = await browser.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await seed(page, cases!.rewarded, false, 'ready');
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  const video = page.locator('#win-video-claim');
  await expect(video).toBeEnabled();
  await expect(video.locator(':scope > :first-child.video-glyph')).toHaveCount(1);
  await page.screenshot({ path: dir + '/victory-video-ready.png' });
  await page.close();
  for (const credits of [0, 1]) {
    const loss = structuredClone(cases!.defeat);
    loss.platform!.continueCredits = credits;
    const defeat = await context.newPage();
    await seed(defeat, loss, false, 'ready');
    if (await defeat.locator('#home-play').isVisible()) await defeat.locator('#home-play').tap();
    const again = defeat.locator('#result-continue');
    await expect(again).toBeVisible();
    await expect(again.locator(':scope > .video-glyph')).toHaveCount(credits === 0 ? 1 : 0);
    if (credits === 1) await expect(again).toHaveAttribute('data-teach-tap', '');
    else await expect(again).not.toHaveAttribute('data-teach-tap', '');
    await defeat.screenshot({ path: `${dir}/defeat-continue-credits-${credits}.png` });
    await defeat.close();
  }
  await context.close();
});

test('all active sheet backdrops extend behind the banner slot', async ({ page }) => {
  test.skip(old, 'Used on the fixed candidate');
  await seed(page, cases!.home[10]);
  await bannerBand(page, true);
  const checked = await page.evaluate(() => [...document.querySelectorAll<HTMLDialogElement>('dialog[data-panel-access=active]')].map(dialog => {
    dialog.showModal();
    const bottom = getComputedStyle(dialog, '::backdrop').bottom;
    dialog.close();
    return { id: dialog.id, bottom };
  }));
  expect(checked.length).toBeGreaterThanOrEqual(20);
  expect(checked.filter(sheet => sheet.bottom !== '0px')).toEqual([]);
});


test('wallet countdown spans both columns after claiming free coins', async ({ page }) => {
  test.skip(old, 'Used on the fixed candidate');
  await seed(page, cases!.home[10], false, 'ready');
  await bannerBand(page, true);
  await page.locator('#wallet-open').tap();
  await page.locator('#shop-free-claim').tap();
  const countdown = page.locator('#shop-claim-status');
  await expect(countdown).toBeVisible();
  await expect(page.locator('#shop-video-claim > :first-child.video-glyph')).toBeVisible();
  const widths = await countdown.evaluate(row => ({ row: row.clientWidth, panel: row.parentElement!.clientWidth }));
  expect(widths.row).toBeGreaterThan(widths.panel * .8);
  await expect(page.locator('#coins-dialog')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: dir + '/wallet-video-and-countdown.png' });
});
