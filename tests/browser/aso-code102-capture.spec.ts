/** Actual signed Code102 web payload, no replacement graphics or synthetic UI. */
import {expect,test} from '@playwright/test';
import {readFileSync,writeFileSync} from 'node:fs';
import type {Save} from '../../src/domain/types';
const enabled=process.env.ASOC_ASO_CAPTURE==='1';
test.skip(!enabled,'Dedicated store-screen capture');
test.use({viewport:{width:360,height:640},deviceScaleFactor:3});
const data=enabled?JSON.parse(readFileSync('.recording/aso-code102/fixtures.json','utf8')) as {now:number;shots:{id:string;level:number;prefix:number;save:Save;deal:{id:string};visible:string[];images:number;next:unknown}[]}:undefined;
for(const shot of data?.shots??[]){
  test('Store capture '+shot.id,async({page},info)=>{
    test.setTimeout(60000);
    const key='asoc-solitaire.save.v1';
    await page.clock.setFixedTime(new Date(data!.now));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript(({key,save})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));},{key,save:shot.save});
    await page.goto('/');
    await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
    if(await page.locator('#treasure-intro[open]').count())await page.locator('#treasure-intro [data-close]').last().tap();
    await page.locator('#home-play').tap();
    await expect(page.locator('#app')).toHaveAttribute('data-screen','game');
    await expect(page.locator('#game-root[data-dealing="0"]')).toBeVisible({timeout:20000});
    await page.evaluate(()=>document.fonts.ready);
    const state=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!)as Save,key);
    const saved=await state();
    expect(saved.attempt.dealId).toBe(shot.deal.id);
    expect(saved.attempt.board).toEqual(shot.save.attempt.board);
    expect(await page.locator('dialog[open]').count()).toBe(0);
    await page.screenshot({path:info.outputPath(shot.id+'-board.png'),scale:'device'});
    writeFileSync(info.outputPath('capture.json'),JSON.stringify({level:shot.level,dealId:shot.deal.id,prefix:shot.prefix,visible:shot.visible,images:shot.images,next:shot.next,viewport:[360,640],dpr:3},null,2));
  });
}
