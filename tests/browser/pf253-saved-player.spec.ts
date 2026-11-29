import {test,expect}from'@playwright/test';
import {findDeal}from'../../src/content/campaign';
import {applyBoard}from'../../src/domain/engine';
import {knownContinuation}from'../../src/domain/solver';
import {playerActionAllowed}from'../../src/domain/player-actions';
import {boardFrame,layout}from'../../src/game/layout';
import {profileAt}from'../fixtures/functional-audit-225';
import {read}from'./wallet-fixture';
test.skip(process.env.ASOC_PF253_SAVED!=='1','Dedicated retained ordered save/Hint acceptance');
test.use({video:'on'});
test('retained ordered prefix63: real Hint, repeat, accepted action, next tail and reload',async({page},info)=>{
 const deal=findDeal('campaign-ha4-17-17002-521dd7d50128183f-334ebabc-core-stage1-v1-m1')!;
 const save=profileAt(deal,'pf253-retained-ordered');save.profile.hints=2;
 for(const a of deal.winningPath.slice(0,5)){const next=applyBoard(save.attempt.board,a,deal);if(typeof next==='string')throw Error(next);save.attempt.board=next.board;}
 expect(save.attempt.board.movesLeft).toBe(63);
 await page.addInitScript(s=>{if(!localStorage.getItem('asoc-solitaire.save.v1'))localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s));},save);
 await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();
 await expect(page.locator('#game-root')).toHaveAttribute('data-dealing','0');
 if(await page.locator('#learn-rule').isVisible())await page.locator('#learn-rule [data-close]').tap();
 const evidence:unknown[]=[];
 for(let i=0;i<2;i++){
  const before=await read(page);expect(before.attempt.dealId).toBe(deal.id);
  const route=knownContinuation(before.attempt.board,deal,(b,a)=>playerActionAllowed(b,deal,a));expect(route).toHaveLength(63-i);
  await page.locator('#hint').tap();await expect.poll(async()=>(await read(page)).attempt.stagedHint?.action).toEqual(route![0]);
  expect((await read(page)).profile.hints).toBe(2-i);await page.locator('#hint').tap();expect((await read(page)).profile.hints).toBe(2-i);
  const action=route![0];expect(action.type).toBe('draw');
  const root=(await page.locator('#game-root').boundingBox())!,frame=boardFrame(root.width,root.height,before.settings.deckPosition,deal),g=layout(before.attempt.board,deal,frame,before.settings.deckSide,before.settings.deckPosition);
  const expected=applyBoard(before.attempt.board,action,deal);if(typeof expected==='string')throw Error(expected);
  await page.touchscreen.tap(root.x+frame.offsetX+g.stock.x*frame.unit,root.y+g.stock.y*frame.unit);
  await expect.poll(async()=>(await read(page)).attempt.board).toEqual(expected.board);
  await expect.poll(async()=>(await read(page)).profile.hints).toBe(1-i);expect((await read(page)).attempt.stagedHint).toBeUndefined();
  evidence.push({id:deal.id,before:before.attempt.board,action,after:expected.board,hints:1-i,finiteTail:route!.length});
 }
 const beforeReload=await read(page);await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();
 const after=await read(page);expect(after.attempt.board).toEqual(beforeReload.attempt.board);expect(after.profile).toEqual(beforeReload.profile);expect(after.attempt.dealId).toBe(deal.id);
 await info.attach('retained-ordered-hint',{body:JSON.stringify(evidence),contentType:'application/json'});
});
