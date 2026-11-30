import {test,expect,type Page} from '@playwright/test';
import {orderedFixture} from '../fixtures/release255-ordered';
import {profileAt} from '../fixtures/functional-audit-225';
import {read} from './wallet-fixture';
import {applyBoard} from '../../src/domain/engine';
import {layout,boardFrame,CARD_H} from '../../src/game/layout';
import type {BoardCommand} from '../../src/domain/types';
test.skip(process.env.ASOC_R255_UI!=='1','Dedicated R255 actual gesture acceptance');
test.use({video:'on'});
async function gesture(page:Page,from:{x:number;y:number},to:{x:number;y:number},mode:string){
 if(mode==='tap'){await page.touchscreen.tap(from.x,from.y);await page.touchscreen.tap(to.x,to.y);return;}
 const cdp=await page.context().newCDPSession(page);
 try{await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:1}]});
 for(let n=1;n<=12;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from.x+(to.x-from.x)*n/12,y:from.y+(to.y-from.y)*n/12,id:1}]});await page.waitForTimeout(16);}
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}finally{await cdp.detach();}
}
for(const n of [2,3,4,5])for(const position of ['front','middle','rear'])for(const mode of ['tap','drag'])
test(`ordered ${n} ${mode} at ${position}: exact selection, one move, Undo/reload, no hidden home peel`,async({page},info)=>{
 const {deal,board,ids,full,front}=orderedFixture(n),save=profileAt(deal,'r255-ordered-input');save.attempt.board=structuredClone(board);save.settings.reducedMotion=true;
 save.campaign!.tutorials=[...new Set([...save.campaign!.tutorials,'intro:ordered','learn:ordered','intro:bonus-tableau','intro:bonus-foundation'])];
 await page.addInitScript(s=>{if(!localStorage.getItem('asoc-solitaire.save.v1'))localStorage.setItem('asoc-solitaire.save.v1',JSON.stringify(s));},save);
 await page.goto('/');await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();await expect(page.locator('#game-root')).toHaveAttribute('data-dealing','0');
 const box=(await page.locator('#game-root').boundingBox())!,frame=boardFrame(box.width,box.height,save.settings.deckPosition,deal),g=layout(board,deal,frame,save.settings.deckSide,save.settings.deckPosition);
 const poses=g.poses.filter(p=>ids.includes(p.id)).sort((a,b)=>a.depth-b.depth);
 const point=(p:{x:number;y:number})=>({x:box.x+frame.offsetX+p.x*frame.unit,y:box.y+p.y*frame.unit});
 const exposed=(p:typeof poses[number])=>{const cover=g.poses.filter(q=>q.depth>p.depth&&q.x===p.x&&q.y>=p.y&&q.y<p.y+CARD_H).sort((a,b)=>a.y-b.y)[0];return point({x:p.x,y:cover?(p.y+cover.y)/2-CARD_H/2:p.y});};
 const pressed=poses[position==='front'?poses.length-1:position==='middle'?Math.floor((poses.length-2)/2):0];
 const action:BoardCommand=position==='front'?front:full;
 const expected=applyBoard(board,action,deal);if(typeof expected==='string')throw Error(expected);
 const target=g.targets.find(t=>t.location.kind===action.to.kind&&t.location.index===action.to.index)!;
 await gesture(page,exposed(pressed),point(target),mode);await expect.poll(async()=>(await read(page)).attempt.board).toEqual(expected.board);
 expect(expected.consumedMoves).toBe(1);expect(expected.board.tableau[action.to.index]).toEqual(position==='front'?[...board.tableau[action.to.index],ids.at(-1)!]:[...board.tableau[action.to.index],...ids]);
 await page.reload();await expect(page.locator('#app')).toHaveAttribute('data-ready','true');await page.locator('#home-play').tap();await expect.poll(async()=>(await read(page)).attempt.board).toEqual(expected.board);
 await page.locator('#undo').tap();await expect.poll(async()=>(await read(page)).attempt.board).toEqual(board);
 const before=await read(page),home=g.targets.find(t=>t.location.kind==='foundation'&&t.location.index===0)!;
 // Always grab a rear strip here, even after a front-card test.
 await gesture(page,exposed(poses[0]),point(home),mode);await page.waitForTimeout(160);
 const rejected=await read(page);expect(rejected.attempt.board).toEqual(board);expect(rejected.attempt.undo).toEqual(before.attempt.undo);expect(rejected.profile).toEqual(before.profile);
 await expect(page.locator('#message')).toContainText(/по одной|отдельно/);
 await info.attach('actual-ordered-delta',{body:JSON.stringify({dealId:deal.id,ids,pressed:pressed.id,mode,position,command:action,before:board,after:expected.board,rejectedHome:true}),contentType:'application/json'});
});
