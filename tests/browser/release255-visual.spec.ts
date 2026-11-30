import {test,expect} from '@playwright/test';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {applyBoard,sourceCards} from '../../src/domain/engine';
import {read} from './wallet-fixture';
import {boardFrame,layout,CARD_W,CARD_H} from '../../src/game/layout';
import type {Deal,Save} from '../../src/domain/types';

test.skip(process.env.ASOC_R255_VISUAL!=='1','Dedicated source/baseline/RC comparison and supplementary HUD coverage');
const phase=process.env.ASOC_R255_PHASE??'after',out=process.env.ASOC_R255_OUT??`.recording/issue255/visual-${phase}`;
const fixtures=JSON.parse(readFileSync(process.env.ASOC_R255_FIXTURES??'.recording/issue255/visual-fixtures.json','utf8'));
const ready=['intro:ordered','learn:ordered','intro:bonus-tableau','intro:bonus-foundation','learn:bound','learn:frozen','learn:picture','learn:covered-waste'];
async function open(page:any,save:Save,banner:number){
 page.on('console',(m:any)=>{if(m.type()==='error')console.log('R255_BROWSER_ERROR',m.text());});
 await page.clock.install({time:new Date('2026-11-30T12:00:00Z')});
 await page.addInitScript((s:Save)=>localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s)),save);
 await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:12000});
 await page.addStyleTag({content:`#banner-slot{display:block!important;height:${banner}px!important;min-height:${banner}px!important}`});
 await page.locator('#home-play').tap();await expect(page.locator('#game-root')).toHaveAttribute('data-dealing','0');
 if(await page.locator('#learn-rule').isVisible())await page.locator('#learn-rule .primary[data-lesson-close]').tap();
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(150);
}
test('Actual same-seed L81/L85 at360/393/compact320 with banner reservation',async({browser})=>{
 test.setTimeout(180000);mkdirSync(out,{recursive:true});const rows=[];
 for(const [width,height,banner]of [[360,640,60],[393,851,60],[320,480,90]])for(const level of [81,85]){
  const fixture=fixtures.comparison.find((r:any)=>r.level===level),{deal,save}=structuredClone(fixture[phase]);
  for(let n=0;n<3;n++){const next=applyBoard(save.attempt.board,{type:'draw'},deal);if(typeof next==='string')throw Error(next);save.attempt.board=next.board;}
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true}),page=await context.newPage();await open(page,save,banner);
  await expect(page.locator('#level-number')).toHaveText(`Уровень ${level}`);await expect(page.locator('#moves')).toHaveText(String(save.attempt.board.movesLeft));
  const geometry=await page.locator('.level,#level-number,#field-difficulty,#moves,#moves-caption,#game-root').evaluateAll(nodes=>nodes.map(el=>({id:el.id||el.className,text:el.textContent,font:getComputedStyle(el).fontSize,box:el.getBoundingClientRect().toJSON()})));
  const root=(await page.locator('#game-root').boundingBox())!,frame=boardFrame(root.width,root.height,save.settings.deckPosition,deal),g=layout(save.attempt.board,deal,frame,save.settings.deckSide,save.settings.deckPosition);
  rows.push({phase,width,height,banner,dealId:deal.id,sourceId:deal.issuance255?.sourceId??deal.id,seed:deal.issuance255?.inputHash,geometry,deckRow:{stock:g.stock,fan:g.poses.filter(p=>save.attempt.board.waste.includes(p.id)),frame}});
  await page.screenshot({path:`${out}/L${level}-${width}.png`});await context.close();
 }
 writeFileSync(out+'/hud-comparison.json',JSON.stringify(rows,null,2));
});

test('Additional HUD full fan0–3, all tiers, Daily/training and no-stock at all deck preferences',async({browser})=>{
 test.skip(phase==='before');test.setTimeout(300000);mkdirSync(out,{recursive:true});const rows=[];
 const cases=fixtures.extra as {name:string;deal:Deal;save:Save;fan:number}[];
 for(const item of cases.filter(c=>!process.env.ASOC_R255_HUD_CASE||c.name===process.env.ASOC_R255_HUD_CASE))for(const [deckPosition,deckSide]of [['top','right'],['top','left'],['bottom','right'],['bottom','left']]as const){
  const {name,deal,fan,save}=structuredClone(item);save.settings.deckPosition=deckPosition;save.settings.deckSide=deckSide;
  for(let i=0;i<fan;i++){const next=applyBoard(save.attempt.board,{type:'draw'},deal);if(typeof next==='string')throw Error(next);save.attempt.board=next.board;}
  const context=await browser.newContext({viewport:{width:360,height:640},deviceScaleFactor:1,isMobile:true,hasTouch:true}),page=await context.newPage();await open(page,save,60);
  const hud=await page.locator('.level').evaluate(el=>{const box=el.getBoundingClientRect();return{box:box.toJSON(),items:Array.from(el.querySelectorAll('#level-number,#field-difficulty,#moves,#moves-caption')).map(node=>{const range=document.createRange();range.selectNodeContents(node);return{id:node.id,text:node.textContent,font:parseFloat(getComputedStyle(node).fontSize),box:node.getBoundingClientRect().toJSON(),ink:Array.from(range.getClientRects()).map(r=>r.toJSON())};})};});
  const root=(await page.locator('#game-root').boundingBox())!,frame=boardFrame(root.width,root.height,deckPosition,deal),g=layout(save.attempt.board,deal,frame,deckSide,deckPosition);
  writeFileSync(out+'/hud-last-state.json',JSON.stringify({name,deckPosition,deckSide,hud},null,2));
  const hasDeck=Boolean(deal.initial.stock.length||deal.initial.waste.length),piles=hasDeck?[g.stock,...g.poses.filter(p=>save.attempt.board.waste.includes(p.id))]:[];
  for(const p of piles){const x=root.x+frame.offsetX+(p.x-CARD_W/2)*frame.unit,y=root.y+(p.y-CARD_H/2)*frame.unit;expect(Math.max(0,Math.min(x+CARD_W*frame.unit,hud.box.right)-Math.max(x,hud.box.x))*Math.max(0,Math.min(y+CARD_H*frame.unit,hud.box.bottom)-Math.max(y,hud.box.y)),'HUD outside actual deck fan').toBe(0);}
  for(const item of hud.items)expect(item.font,item.id+' normal-phone minimum').toBeGreaterThanOrEqual(item.id==='moves'?24:item.id==='level-number'?16:12);
  for(const item of hud.items)for(const r of item.ink){expect(r.x,item.id+' left').toBeGreaterThanOrEqual(hud.box.x-.5);expect(r.right,item.id+' right').toBeLessThanOrEqual(hud.box.right+.5);expect(r.y,item.id+' top').toBeGreaterThanOrEqual(hud.box.y-3.5);expect(r.bottom,item.id+' bottom').toBeLessThanOrEqual(hud.box.bottom+3.5);}
  rows.push({name,dealId:deal.id,deckPosition,deckSide,fan,hud});await page.screenshot({path:`${out}/extra-${name}-${deckPosition}-${deckSide}.png`});await context.close();
 }
 writeFileSync(out+'/hud-additional.json',JSON.stringify(rows,null,2));
});

test('Actual Home motion before/after and lifecycle, with a static reduced-motion alternative',async({browser})=>{
 test.setTimeout(90000);mkdirSync(out,{recursive:true});
 const {save}=structuredClone(fixtures.comparison[0][phase]);save.settings.reducedMotion=false;
 const context=await browser.newContext({viewport:{width:360,height:640},deviceScaleFactor:1,isMobile:true,hasTouch:true,recordVideo:{dir:out+'/home-video',size:{width:360,height:640}}}),page=await context.newPage();
 await page.addInitScript(s=>localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s)),save);await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:12000});
 const measure=()=>page.locator('#app').evaluate(root=>({motion:(root as HTMLElement).dataset.homeMotion,screen:(root as HTMLElement).dataset.screen,emblem:getComputedStyle(root.querySelector('.linked-emblem')!).transform,box:root.querySelector('.linked-emblem')!.getBoundingClientRect().toJSON(),ctaAnimations:root.querySelector('#home-play')!.getAnimations().length}));
 const first=await measure();await page.waitForTimeout(8200);const last=await measure();expect(first.ctaAnimations).toBe(0);expect(last.ctaAnimations).toBe(0);
 if(phase==='after'){expect(first.motion).toBe('true');expect(first.emblem).not.toBe(last.emblem);expect(Math.abs(last.box.width-first.box.width)).toBeLessThan(4);}
 await page.locator('#home-play').tap();if(phase==='after')await expect(page.locator('#app')).toHaveAttribute('data-home-motion','false');
 await page.locator('#menu').tap();await page.locator('#levels-open').tap();await page.locator('#menu').tap();await page.locator('label:has(#reduced)').tap();await page.locator('#settings-done').tap();
 if(phase==='after'){await expect(page.locator('#app')).toHaveAttribute('data-home-motion','false');expect(await page.locator('.linked-emblem').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');}
 await page.waitForTimeout(2000);writeFileSync(out+'/home-motion.json',JSON.stringify({phase,first,last,reduced:await measure(),source:'actual browser rendering; native CPU/frame evidence is separate'},null,2));await context.close();
});

test('Actual ordered introduction and complete solved RC ordered level through production touch input',async({browser})=>{
 test.skip(phase==='before');test.setTimeout(480000);mkdirSync(out,{recursive:true});
 const {deal,save}=structuredClone(fixtures.solve) as {deal:Deal;save:Save};save.campaign!.tutorials=save.campaign!.tutorials.filter(s=>s!=='intro:ordered');save.settings.reducedMotion=false;
 const context=await browser.newContext({viewport:{width:393,height:851},deviceScaleFactor:1,isMobile:true,hasTouch:true,recordVideo:{dir:out+'/ordered-solved-video',size:{width:393,height:851}}}),page=await context.newPage();
 await page.addInitScript(s=>localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s)),save);await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:12000});await page.locator('#home-play').tap();
 await expect(page.locator('#learn-rule')).toBeVisible();await expect(page.locator('#learn-rule')).toHaveAttribute('data-rule','ordered');await expect(page.locator('#learn-copy')).toContainText('весь пакет');await page.screenshot({path:out+'/ordered-tutorial.png'});await page.waitForTimeout(6500);await page.locator('#learn-rule .primary[data-lesson-close]').tap();await expect(page.locator('#game-root')).toHaveAttribute('data-dealing','0');
 const commands=[];let expected=deal.initial;
 for(const action of deal.winningPath){
  const before=await read(page),r=(await page.locator('#game-root').boundingBox())!,f=boardFrame(r.width,r.height,before.settings.deckPosition,deal),g=layout(before.attempt.board,deal,f,before.settings.deckSide,before.settings.deckPosition);
  const point=(p:{x:number;y:number})=>({x:r.x+f.offsetX+p.x*f.unit,y:r.y+p.y*f.unit});
  if(action.type==='transfer'){
   const ids=sourceCards(before.attempt.board,action.from,deal,action.root),p=g.poses.find(p=>p.id===ids[0])!;expect(p).toBeTruthy();
   const cover=g.poses.filter(q=>q.depth>p.depth&&q.x===p.x&&q.y>=p.y&&q.y<p.y+CARD_H).sort((a,b)=>a.y-b.y)[0],from=point({x:p.x,y:cover?(p.y+cover.y)/2-CARD_H/2:p.y}),to=point(g.targets.find(t=>t.location.kind===action.to.kind&&t.location.index===action.to.index)!);
   await page.touchscreen.tap(from.x,from.y);await page.touchscreen.tap(to.x,to.y);
  }else{expect(['draw','recycle']).toContain(action.type);const p=point(g.stock);await page.touchscreen.tap(p.x,p.y);}
  const next=applyBoard(expected,action,deal);if(typeof next==='string')throw Error(next);expected=next.board;
  await expect.poll(async()=>(await read(page)).attempt.board).toEqual(expected);commands.push({action,stock:expected.stock.length,moves:expected.movesLeft});if(commands.length%20===0){writeFileSync(out+'/ordered-solved-progress.json',JSON.stringify({completed:commands.length,total:deal.winningPath.length,moves:expected.movesLeft}));console.log('R255_ORDERED_TOUCH',commands.length,deal.winningPath.length);}await page.waitForTimeout(280);
 }
 await expect(page.locator('#result')).toBeVisible();expect((await read(page)).attempt.board.phase).toBe('won');await page.screenshot({path:out+'/ordered-solved.png'});writeFileSync(out+'/ordered-solved.json',JSON.stringify({dealId:deal.id,scriptedFiniteRouteNotHuman:true,initialMoves:deal.initial.movesLeft,remaining:expected.movesLeft,commands},null,2));await page.waitForTimeout(1500);await context.close();
});
