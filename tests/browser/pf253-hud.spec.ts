import {test,expect} from '@playwright/test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {playtestCore} from '../../src/content/campaign-playtest';
import {profileAt} from '../fixtures/functional-audit-225';
import {applyBoard} from '../../src/domain/engine';
import {boardFrame,layout,CARD_H,CARD_W} from '../../src/game/layout';
import {buyUnlimitedAccess} from '../../src/domain/campaign-recovery';

test.skip(process.env.ASOC_PF253_HUD!=='1','Dedicated PF10 rendered HUD value/orientation matrix');
for(const [width,height,dpr,banner] of [[320,480,1,90],[320,480,2.75,90],[360,640,1,60],[360,640,2.75,60],[393,851,1,60],[393,851,2.75,60]]){
 test(`PF10 HUD values ${width}x${height} DPR${dpr}`,async({browser})=>{
  test.setTimeout(360000);const rows:unknown[]=[];
  const out=`.recording/pf253-hud/${width}x${height}-dpr${dpr}`;mkdirSync(out,{recursive:true});
  const core=playtestCore(85,'azur21-v1',25)!,deal=[...core.byId.values()].find(r=>r.penalty===0&&r.deal.id.endsWith('-m1'))!.deal;
  for(const [deckPosition,deckSide] of [['top','right'],['top','left'],['bottom','right'],['bottom','left']] as const){
   for(const moves of [0,9,10,99,100,null]){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,isMobile:true,hasTouch:true});const page=await context.newPage();
    const save=profileAt(deal,'pf253-hud-render-fixture');save.settings.deckPosition=deckPosition;save.settings.deckSide=deckSide;
    save.campaign!.tutorials=[...new Set([...save.campaign!.tutorials,'intro:bonus-tableau','intro:bonus-foundation','learn:bound','learn:frozen','learn:covered-waste'])];
    // Render-only value coverage, using real stock deltas for the full fan.
    for(let i=0;i<3;i++){const next=applyBoard(save.attempt.board,{type:'draw'},deal);if(typeof next==='string')throw Error(next);save.attempt.board=next.board;}
    if(moves===null){save.profile.coins=10000;expect(buyUnlimitedAccess(save,deal,'pf253-hud-existing-timed-right',Date.now())).toBe(true);}
    else {save.attempt.board.movesLeft=moves;save.attempt.board.phase=moves===0?'exhausted':'playing';}
    await page.addInitScript(s=>localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s)),save);
    await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();
    await page.addStyleTag({content:`#banner-slot{display:block!important;height:${banner}px!important;min-height:${banner}px!important}`});
    await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await page.waitForTimeout(120);
    await expect(page.locator('#moves')).toHaveText(moves===null?'∞':String(moves));
    const measurements=await page.locator('.level').evaluate(el=>{
     const rect=(e:Element)=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};};
     const hud=rect(el),items=Array.from(el.querySelectorAll('#level-number,#field-difficulty,#moves-caption,#moves,#unlimited-countdown')).filter(e=>!(e as HTMLElement).hidden).map(e=>{
      const range=document.createRange();range.selectNodeContents(e);return{id:e.id,text:e.textContent,font:parseFloat(getComputedStyle(e).fontSize),box:rect(e),ink:Array.from(range.getClientRects()).map(r=>({x:r.x,y:r.y,width:r.width,height:r.height}))};
     });return{hud,movesPanel:rect(el.querySelector('.moves')!),compact:(el as HTMLElement).dataset.compact,constrained:(el as HTMLElement).dataset.constrained,regularType:(el as HTMLElement).dataset.regularType,items};
    });
    const root=(await page.locator('#game-root').boundingBox())!,frame=boardFrame(root.width,root.height,deckPosition,deal),poses=layout(save.attempt.board,deal,frame,deckSide,deckPosition);
    const stockStatus=await page.locator('#stock-status').evaluate(el=>{const b=el.getBoundingClientRect();return{x:b.x,y:b.y,width:b.width,height:b.height,parts:Array.from(el.children).map(e=>{const r=e.getBoundingClientRect();return{text:e.textContent,x:r.x,y:r.y,width:r.width,height:r.height};})};});
    writeFileSync(out+'/last-state.json',JSON.stringify({moves,deckPosition,deckSide,...measurements,stockStatus},null,2));
    expect(stockStatus.y+stockStatus.height,'Pinned stock labels remain above the dock').toBeLessThanOrEqual(root.y+root.height+.5);
    // R01 deliberately removes the visible duplicate. Its accessible diagnostic remains.
    await expect(page.locator('#stock-cards')).toHaveCSS('clip-path','inset(50%)');
    expect(stockStatus.parts[1].x,'One anchored recycle value').toBeGreaterThanOrEqual(stockStatus.x-.5);
    expect(stockStatus.parts[1].x+stockStatus.parts[1].width).toBeLessThanOrEqual(stockStatus.x+stockStatus.width+.5);
    for(const p of poses.poses){const x=root.x+frame.offsetX+(p.x-CARD_W/2)*frame.unit,y=root.y+(p.y-CARD_H/2)*frame.unit;
     expect(Math.max(0,Math.min(x+CARD_W*frame.unit,stockStatus.x+stockStatus.width)-Math.max(x,stockStatus.x))*Math.max(0,Math.min(y+CARD_H*frame.unit,stockStatus.y+stockStatus.height)-Math.max(y,stockStatus.y)),'Stock values outside card faces').toBeLessThan(1);
    }
    const piles=[{x:poses.stock.x,y:poses.stock.y+poses.stock.thickness},...poses.poses.filter(p=>save.attempt.board.waste.includes(p.id))].map(p=>({x:root.x+frame.offsetX+(p.x-CARD_W/2)*frame.unit,y:root.y+(p.y-CARD_H/2)*frame.unit,width:CARD_W*frame.unit,height:CARD_H*frame.unit}));
    for(const item of measurements.items){
     for(const r of item.ink){expect(r.x,item.id+' left').toBeGreaterThanOrEqual(measurements.hud.x-.5);expect(r.x+r.width,item.id+' right').toBeLessThanOrEqual(measurements.hud.x+measurements.hud.width+.5);
      expect(r.y,item.id+' top (font ascent)').toBeGreaterThanOrEqual(measurements.hud.y-3.5);expect(r.y+r.height,item.id+' bottom (font descent)').toBeLessThanOrEqual(measurements.hud.y+measurements.hud.height+3.5);
      if(item.id==='moves'||item.id==='moves-caption'){expect(r.y).toBeGreaterThanOrEqual(measurements.movesPanel.y-3.5);expect(r.y+r.height).toBeLessThanOrEqual(measurements.movesPanel.y+measurements.movesPanel.height+3.5);}
     }
     // These ordinary-phone fixtures have measured room for the requested
     // normal type; do not let a product compact flag lower the assertion.
     const normal=width>=360;
     expect(item.font).toBeGreaterThanOrEqual(item.id==='moves'?(normal?24:20):item.id==='level-number'?(normal?16:14):normal&&item.id!=='unlimited-countdown'?12:11);
    }
    const time=measurements.items.find(i=>i.id==='unlimited-countdown'),level=measurements.items.find(i=>i.id==='level-number')!;
    if(time)for(const a of time.ink)for(const b of level.ink)expect(Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)),'Timer has its own space beside level').toBe(0);
    for(const p of piles)expect(Math.max(0,Math.min(p.x+p.width,measurements.hud.x+measurements.hud.width)-Math.max(p.x,measurements.hud.x))*Math.max(0,Math.min(p.y+p.height,measurements.hud.y+measurements.hud.height)-Math.max(p.y,measurements.hud.y)),'HUD outside complete stock/fan').toBe(0);
    rows.push({deckPosition,deckSide,moves,bannerIsLayoutReservationOnly:true,...measurements,stockStatus,piles});
    if(moves===100||moves===null)await page.screenshot({path:`${out}/${deckPosition}-${deckSide}-${moves??'unlimited'}.png`});
    await context.close();
   }
  }
  writeFileSync(out+'/bounds.json',JSON.stringify(rows,null,2));
 });
}
