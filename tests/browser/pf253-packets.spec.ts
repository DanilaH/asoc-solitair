import {test,expect,type Page} from '@playwright/test';
import {playtestCore} from '../../src/content/campaign-playtest';
import {applyBoard,sourceCards} from '../../src/domain/engine';
import {playerActionAllowed} from '../../src/domain/player-actions';
import {boardFrame,layout,CARD_H} from '../../src/game/layout';
import {profileAt} from '../fixtures/functional-audit-225';
import {read} from './wallet-fixture';
import type {Board,BoardCommand,Deal} from '../../src/domain/types';
test.skip(process.env.ASOC_PF253_PACKETS!=='1','Dedicated actual input regression');
test.use({video:'on'});
type Fixture={deal:Deal;board:Board;action:Extract<BoardCommand,{type:'transfer'}>;ids:string[]};
const fixtures=new Map<number,Fixture>();
for(let level=81;level<=101&&fixtures.size<4;level++){
  const core=playtestCore(level,'azur21-v1',25)!;
  const deal=[...core.byId.values()].find(row=>row.penalty===0&&row.deal.id.endsWith('-m1'))!.deal;
  let board=deal.initial;
  for(const a of deal.winningPath){
    if(a.type==='transfer'&&a.from.kind==='tableau'&&!a.scissors&&playerActionAllowed(board,deal,a)){
      const ids=sourceCards(board,a.from,deal);const n=ids.length;
      if(n>=2&&n<=5&&!fixtures.has(n)&&!ids.some(id=>board.hitapps!.cards[id].order))fixtures.set(n,{deal,board,action:a,ids});
    }
    const next=applyBoard(board,a,deal);if(typeof next==='string')throw Error(next);board=next.board;
  }
}
async function gesture(page:Page,from:{x:number;y:number},to:{x:number;y:number},mode:string){
  if(mode==='tap'){await page.touchscreen.tap(from.x,from.y);await page.touchscreen.tap(to.x,to.y);return;}
  const cdp=await page.context().newCDPSession(page);
  try{
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:1}]});
    for(let n=1;n<=12;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*n/12,y:from.y+(to.y-from.y)*n/12,id:1}]});await page.waitForTimeout(16);}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cdp.detach();}
}
for(const n of [2,3,4,5])for(const position of ['top','middle','bottom'])for(const mode of ['tap','drag'])
test(`whole ${n} cards via ${mode} at ${position}, one move, Undo, reload and rollback`,async({page},info)=>{
  const fixture=fixtures.get(n);expect(fixture,'A real immutable witnessed state exists').toBeDefined();
  const {deal,board,action,ids}=fixture!;const save=profileAt(deal,'pf253-whole-input');save.attempt.board=structuredClone(board);save.settings.reducedMotion=true;
  save.campaign!.tutorials=[...new Set([...save.campaign!.tutorials,'intro:bonus-tableau','intro:bonus-foundation','intro:ordered'])];
  await page.addInitScript(s=>{if(!localStorage.getItem('asoc-solitaire.save.v1'))localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s));},save);
  await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing','0');
  if(await page.locator('#learn-rule').isVisible())await page.locator('#learn-rule [data-close]').tap();
  const box=(await page.locator('#game-root').boundingBox())!,frame=boardFrame(box.width,box.height,save.settings.deckPosition,deal);
  const g=layout(board,deal,frame,save.settings.deckSide,save.settings.deckPosition),poses=g.poses.filter(p=>ids.includes(p.id)).sort((a,b)=>a.depth-b.depth);
  const pressed=poses[position==='top'?0:position==='middle'?Math.floor((poses.length-1)/2):poses.length-1];
  const cover=g.poses.filter(p=>p.depth>pressed.depth&&p.x===pressed.x&&p.y>=pressed.y&&p.y<pressed.y+CARD_H).sort((a,b)=>a.y-b.y)[0];
  const point=(p:{x:number;y:number})=>({x:box.x+frame.offsetX+p.x*frame.unit,y:box.y+p.y*frame.unit});
  const from=point({x:pressed.x,y:cover?(pressed.y+cover.y)/2-CARD_H/2:pressed.y});
  const target=g.targets.find(t=>t.location.kind===action.to.kind&&t.location.index===action.to.index)!;
  const expected=applyBoard(board,action,deal);if(typeof expected==='string')throw Error(expected);
  expect(expected.consumedMoves).toBe(1);await gesture(page,from,point(target),mode);
  await expect.poll(async()=>(await read(page)).attempt.board).toEqual(expected.board);
  await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();
  await expect.poll(async()=>(await read(page)).attempt.board).toEqual(expected.board);
  await page.locator('#undo').tap();await expect.poll(async()=>(await read(page)).attempt.board).toEqual(board);
  if(mode==='drag'){await gesture(page,from,{x:box.x+box.width/2,y:20},mode);await expect.poll(async()=>(await read(page)).attempt.board).toEqual(board);}
  await info.attach('packet-delta',{body:JSON.stringify({dealId:deal.id,ids,pressed:pressed.id,mode,before:board,after:expected.board,consumedMoves:expected.consumedMoves}),contentType:'application/json'});
});
