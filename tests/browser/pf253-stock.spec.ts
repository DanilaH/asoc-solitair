import {test,expect} from '@playwright/test';
import {playtestCore} from '../../src/content/campaign-playtest';
import {buyUnlimitedAccess,restoreQuote} from '../../src/domain/campaign-recovery';
import {boardFrame,layout} from '../../src/game/layout';
import {profileAt} from '../fixtures/functional-audit-225';
import {read} from './wallet-fixture';
test.skip(process.env.ASOC_PF253_STOCK!=='1','Dedicated stock accounting and UI evidence');
test.use({video:'on'});
for(const [deckPosition,deckSide] of [['top','right'],['top','left'],['bottom','right'],['bottom','left']] as const)
test(`stock counts, two recycles, restore0/100/150, Undo and reload ${deckPosition}/${deckSide}`,async({page},info)=>{
  test.setTimeout(90000);
  const core=playtestCore(81,'azur21-v1',25)!,deal=[...core.byId.values()].find(row=>row.penalty===0&&row.deal.id.endsWith('-m1'))!.deal;
  const save=profileAt(deal,'pf253-stock-ledger');save.profile.coins=10000;save.profile.undos=10;
  save.settings.reducedMotion=true;save.settings.deckPosition=deckPosition;save.settings.deckSide=deckSide;
  save.campaign!.tutorials=[...new Set([...save.campaign!.tutorials,'learn:covered-waste','intro:bonus-foundation','intro:bonus-tableau'])];
  // Use the existing paid timed right to exercise five complete stock passes in one attempt.
  expect(buyUnlimitedAccess(save,deal,'stock-test-existing-unlimited',Date.now())).toBe(true);
  await page.addInitScript(s=>{if(!localStorage.getItem('asoc-solitaire.save.v1'))localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s));},save);
  await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing','0');
  const box=(await page.locator('#game-root').boundingBox())!,frame=boardFrame(box.width,box.height,deckPosition,deal);
  const g=layout(save.attempt.board,deal,frame,deckSide,deckPosition);
  const stock={x:box.x+frame.offsetX+g.stock.x*frame.unit,y:box.y+(g.stock.y+g.stock.thickness)*frame.unit};
  const ledger:unknown[]=[];
  async function check(){const actual=await read(page),b=actual.attempt.board;
    await expect(page.locator('#stock-cards')).toHaveText('Карт '+b.stock.length);
    await expect(page.locator('#stock-recycles')).toHaveText('Повт.: '+(b.recyclesLeft??'∞'));
    await expect(page.locator('#stock-recycles')).toHaveAttribute('aria-label','Осталось повторов: '+(b.recyclesLeft??'∞'));
    ledger.push({stock:b.stock.length,waste:b.waste.length,recycles:b.recyclesLeft,quote:restoreQuote(actual.attempt,deal),wallet:actual.profile.coins,moves:b.movesLeft,restores:actual.attempt.stockRestores});
    return actual;
  }
  async function drain(){let current=await check();while(current.attempt.board.stock.length){const n=current.attempt.board.stock.length;
    await page.touchscreen.tap(stock.x,stock.y);await expect.poll(async()=>(await read(page)).attempt.board.stock.length).toBe(n-1);current=await check();}}
  for(const recycles of [2,1]){await drain();await page.touchscreen.tap(stock.x,stock.y);await expect.poll(async()=>(await read(page)).attempt.board.recyclesLeft).toBe(recycles-1);await check();}
  for(const price of [0,100,150]){
    await drain();const before=await check();expect(restoreQuote(before.attempt,deal)).toBe(price);
    const button=page.locator('#stock-recovery-button');await expect(button).toHaveText(price?'Восстановить · '+price+' монет':'Восстановить бесплатно');
    await button.tap();await expect.poll(async()=>(await read(page)).profile.coins).toBe(before.profile.coins-price);
    await expect.poll(async()=>(await read(page)).attempt.stockRestores).toBe((before.attempt.stockRestores??0)+1);
    const committed=await check();expect(committed.attempt.board.recyclesLeft).toBe(0);expect(committed.attempt.board.stock.length).toBeGreaterThan(0);
    if(price===0){
      await page.locator('#undo').tap();await expect.poll(async()=>(await read(page)).attempt.board).toEqual(before.attempt.board);
      await expect(page.locator('#stock-recovery-button')).toHaveText('Восстановить бесплатно');
      await page.locator('#stock-recovery-button').tap();await expect.poll(async()=>(await read(page)).attempt.board).toEqual(committed.attempt.board);
    }
  }
  const beforeReload=await read(page);await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();
  const afterReload=await check();expect(afterReload.attempt.board).toEqual(beforeReload.attempt.board);expect(afterReload.profile.coins).toBe(beforeReload.profile.coins);
  expect(afterReload.attempt.stockRestores).toBe(3);await info.attach('stock-ledger',{body:JSON.stringify(ledger),contentType:'application/json'});
});
