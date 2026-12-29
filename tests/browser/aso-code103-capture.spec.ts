/** Actual signed Code103 web payload, screenshots of attainable game states only. */
import {expect,test,type Page,type TestInfo} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import {openingMove} from '../../tools/qa/issue261-opening';
import type {Save} from '../../src/domain/types';

const KEY='asoc-solitaire.save.v1';
const enabled=process.env.ASOC_ASO_CAPTURE==='1';
test.skip(!enabled,'Capture-only job');
test.use({viewport:{width:360,height:640},deviceScaleFactor:3,hasTouch:true,isMobile:true,locale:'ru-RU',timezoneId:'UTC',serviceWorkers:'block',trace:'off',video:'off'});
test.describe.configure({timeout:90_000});
const data=enabled?JSON.parse(readFileSync('.recording/aso-code103/fixtures.json','utf8')) as {now:number;shots:Shot[];victory:Shot;retention:Save}:undefined;
type Shot={id:string;level:number;prefix:number;save:Save;deal:{id:string};visible:string[];images:number;source:string;target:string};
async function state(page:Page):Promise<Save>{return page.evaluate(k=>JSON.parse(localStorage.getItem(k)!),KEY);}
async function ready(page:Page,save?:Save){
  await page.context().route('**/*',r=>{const u=r.request().url();return u.startsWith('http://127.0.0.1:4173/')||u.startsWith('data:')||u.startsWith('blob:')?r.continue():r.abort();});
  await page.context().routeWebSocket('**/*', ws=>ws.close());
  await page.clock.setFixedTime(new Date(data!.now));
  await page.emulateMedia({reducedMotion:'reduce'});
  if(save)await page.addInitScript(({key,save})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));},{key:KEY,save});
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
  if(await page.locator('#treasure-intro[open]').count())await page.locator('#treasure-intro [data-close]').last().tap();
  await page.evaluate(()=>document.fonts.ready);
  await expect(page.locator('#home')).toBeVisible();
}
async function enterGame(page:Page,shot:Shot){
  await ready(page,shot.save);
  await page.locator('#home-play').tap();
  await expect(page.locator('#app')).toHaveAttribute('data-screen','game');
  await expect(page.locator('#game-root[data-dealing="0"]')).toBeVisible({timeout:20000});
  const actual=await state(page);
  expect(actual.attempt.dealId).toBe(shot.deal.id);
  expect(actual.attempt.board).toEqual(shot.save.attempt.board);
  await expect(page.locator('dialog[open]')).toHaveCount(0);
}
async function capture(page:Page,info:TestInfo,name:string){
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:info.outputPath(name+'.png'),scale:'device'});
}
async function perform(page:Page,shot:Shot,info:TestInfo,selected=false){
  const before=await state(page);
  const bounds=(await page.locator('#game-root').boundingBox())!;
  const move=openingMove(before,bounds,shot.prefix);
  for(let i=0;i<move.points.length;i++){
    const p=move.points[i];await page.touchscreen.tap(p.x,p.y);
    if(selected&&i===0&&move.points.length===2){
      // Do not assert that the visual highlight exists; retain actual screen only for visual review.
      await page.waitForTimeout(120);
      await capture(page,info,shot.id+'-selected');
    }
  }
  await expect.poll(async()=>(await state(page)).attempt.board,{timeout:10000}).toEqual(move.board);
}
for(const shot of data?.shots??[]){
  test('Code103 actual board '+shot.id,async({page},info)=>{
    await enterGame(page,shot);
    await capture(page,info,shot.id+'-board');
    writeFileSync(info.outputPath('capture.json'),JSON.stringify({shot:shot.id,level:shot.level,dealId:shot.deal.id,prefix:shot.prefix,visible:shot.visible,source:shot.source,target:shot.target,profile:(await state(page)).profile,authority:'certified winning-prefix fixture; actual signed APK UI'},null,2));
    if([4,6,7,10].includes(shot.level)){
      await perform(page,shot,info,true);
      await capture(page,info,shot.id+'-matched');
    }
  });
}
test('winning move and actual reward',async({page},info)=>{
  const shot=data!.victory;
  await enterGame(page,shot);
  await perform(page,shot,info);
  await expect(page.locator('#result[open]')).toBeVisible();
  await expect.poll(async()=>(await state(page)).attempt.board.phase).toBe('won');
  await page.waitForTimeout(400);
  await capture(page,info,'actual-win');
  const won=await state(page);
  writeFileSync(info.outputPath('win-provenance.json'),JSON.stringify({level:shot.level,dealId:shot.deal.id,phase:won.attempt.board.phase,coins:won.profile.coins,payout:won.attempt.payout,authority:'actual final certified move in signed UI; reward committed by game'},null,2));
  const album=page.getByRole('button',{name:'Открыть альбом',exact:true});
  if(await album.isVisible()){
    await album.tap();await expect(page.locator('#collection-album')).toBeVisible();await capture(page,info,'actual-win-album');
    const first=page.locator('#collection-part-0');
    if(await first.isVisible()&&await first.isEnabled()){
      await first.tap();await page.waitForTimeout(700);await capture(page,info,'actual-win-fragment');
      writeFileSync(info.outputPath('fragment-provenance.json'),JSON.stringify({opened:await first.getAttribute('data-open'),profile:(await state(page)).profile,authority:'actual album interaction after committed win'},null,2));
      // Open remaining five tiles using the real UI, spending only the existing earned balance.
      await expect(first).toHaveAttribute('data-open','true');
      const balance=page.locator('#collection-balance b');
      const beforeRemaining=Number(await balance.innerText());
      expect(beforeRemaining).toBeGreaterThanOrEqual(11);
      for(let index=1;index<6;index++){
        const tile=page.locator('#collection-part-'+index);
        await expect(tile).toBeEnabled();
        await tile.tap();
        if(index<5) await expect(tile).toHaveAttribute('data-open','true');
      }
      const frame=page.locator('#collection-frame');
      await expect(frame).toHaveAttribute('data-phase','complete');
      await expect(frame.locator('img')).toBeVisible();
      await frame.locator('img').evaluate((image:HTMLImageElement)=>image.decode());
      await expect(balance).toHaveText(String(beforeRemaining-11));
      await capture(page,info,'actual-complete-picture');
      const beforeClaim=(await state(page)).profile.coins;
      const claim=page.locator('#collection-action');
      await expect(claim).toHaveText('Сохранить картину');
      await claim.tap();
      await expect(frame).toHaveAttribute('data-phase','kept');
      await expect(claim).toHaveText('Дальше');
      await expect.poll(async()=>(await state(page)).profile.coins).toBe(beforeClaim+100);
      await frame.locator('img').evaluate((image:HTMLImageElement)=>image.decode());
      await capture(page,info,'actual-saved-picture');
      writeFileSync(info.outputPath('picture-provenance.json'),JSON.stringify({remainingBefore:beforeRemaining,remainingAfter:Number(await balance.innerText()),spent:11,claimCoins:100,profile:(await state(page)).profile,authority:'all six actual fragment UI clicks; complete picture and actual committed 100 coin claim'},null,2));

    }
  }
});
test('daily / calendar on native Home navigation',async({page},info)=>{
  await ready(page,data!.retention);
  await page.locator('#menu-events').tap();
  await capture(page,info,'actual-events');
  const calendar=page.locator('#calendar-open');
  await expect(calendar).toBeVisible();
  await calendar.tap();await expect(page.locator('#calendar')).toBeVisible();await capture(page,info,'actual-calendar');
  await page.locator('#cozy-calendar-play').tap();
  await expect(page.locator('#game-root[data-dealing="0"]')).toBeVisible({timeout:20000});
  const daily=await state(page);expect(daily.attempt.daily).toBeDefined();
  await capture(page,info,'actual-daily-board');
  writeFileSync(info.outputPath('daily-provenance.json'),JSON.stringify({daily:daily.attempt.daily,dealId:daily.attempt.dealId,profile:daily.profile,authority:'actual calendar play action in signed UI; no daily results seeded'},null,2));
});
test('collection gallery and album via Home navigation',async({page},info)=>{
  await ready(page,data!.retention);
  await page.locator('#menu-collection').tap();
  await capture(page,info,'actual-collection');
  const gallery=page.locator('#collection-gallery-open');
  await expect(gallery).toBeVisible();
  await gallery.tap();await expect(page.locator('#collection-gallery')).toBeVisible();await capture(page,info,'actual-gallery');
});
test('fresh Home, no progress seeded',async({page},info)=>{
  await ready(page);await capture(page,info,'actual-fresh-home');
});
