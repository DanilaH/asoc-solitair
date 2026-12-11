import { expect,test,type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Deal,Save } from '../../src/domain/types';
const enabled=process.env.ASOC_CAMPAIGN1000_FINISH==='1';
test.skip(!enabled,'Focused Code101 release candidate');
const key='asoc-solitaire.save.v1';
const data=enabled?JSON.parse(readFileSync('.recording/release-finish/fixtures.json','utf8')) as {wallet:Save;boards:{deal:Deal;save:Save;label:string}[]}:undefined;
const read=(page:Page)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)!) as Save,key);
async function boot(page:Page){
 await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
 if(await page.locator('#treasure-intro[open]').count())await page.locator('#treasure-intro [data-close]').last().tap();
}
async function seed(page:Page,save:Save){
 await page.addInitScript(({key,save})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(save));},{key,save});
 await boot(page);
}
test('zero wallet: free wallet and earned streak can be collected without advertising',async({page},info)=>{
 test.setTimeout(60000);
 await page.setViewportSize(info.project.name==='compact'?{width:320,height:568}:{width:390,height:844});
 await seed(page,data!.wallet);const before=await read(page);expect(before.profile.coins).toBe(0);
 await page.screenshot({path:info.outputPath('empty-wallet-home.png'),scale:'css'});
 await page.locator('#wallet-open').tap();await expect(page.locator('#coins-dialog[open]')).toBeVisible();
 await expect(page.locator('#shop-free-claim')).toBeVisible();
 await expect(page.locator('#shop-video-claim')).toBeHidden();
 await page.screenshot({path:info.outputPath('free-wallet.png'),scale:'css'});
 await page.locator('#shop-free-claim').tap();
 await expect.poll(async()=>(await read(page)).profile.coins).toBe(100);
 await page.locator('#coins-return').tap();await expect(page.locator('#coins-dialog[open]')).toBeHidden();
 await page.locator('#menu-events').tap();await page.locator('#events-inbox').tap();
 await expect(page.locator('#collection-inbox-cycle')).toBeVisible();
 await page.screenshot({path:info.outputPath('earned-inbox.png'),scale:'css'});
 await page.locator('#collection-inbox-cycle').tap();await expect(page.locator('#cycle-info[open]')).toBeVisible();
 await expect(page.locator('#cycle-claim')).toBeVisible();
 await page.screenshot({path:info.outputPath('earned-streak.png'),scale:'css'});
 await page.locator('#cycle-claim').tap();
 await expect.poll(async()=>(await read(page)).meta?.winStreak?.claimed).toBe(2);
 const after=await read(page);expect(after.profile.coins).toBe(200);expect(after.profile.hints).toBe(1);
 expect(after.attempt.board).toEqual(before.attempt.board);expect(after.attempt.dealId).toBe(before.attempt.dealId);
 await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
 expect((await read(page)).profile.coins).toBe(200);
 expect((await read(page)).meta?.winStreak?.claimed).toBe(2);
 await page.locator('#wallet-open').tap();await expect(page.locator('#shop-free-claim')).toBeHidden();
});
for(const fixture of data?.boards??[]){
 test('L604 '+fixture.label+' mid-attempt renders and resumes exact saved state',async({page},info)=>{
  test.setTimeout(60000);
  await page.setViewportSize(info.project.name==='compact'?{width:320,height:568}:{width:390,height:844});
  await seed(page,fixture.save);
  const play=async()=>{
   await page.locator('#home-play').tap();
   await expect(page.locator('#app')).toHaveAttribute('data-screen','game');
   await expect(page.locator('#game-root[data-dealing="0"]')).toBeVisible({timeout:20000});
   await expect(page.locator('#moves')).toHaveText(String(fixture.save.attempt.board.movesLeft));
   const state=await read(page);
   expect(state.attempt.dealId).toBe(fixture.deal.id);expect(state.attempt.board).toEqual(fixture.save.attempt.board);
   expect(state.attempt.undo).toEqual(fixture.save.attempt.undo);expect(state.attempt.issuance).toEqual(fixture.save.attempt.issuance);
  };
  await play();await page.screenshot({path:info.outputPath('board.png'),scale:'css'});
  await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30000});
  await play();await page.screenshot({path:info.outputPath('resumed.png'),scale:'css'});
 });
}
