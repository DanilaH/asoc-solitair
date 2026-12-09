import {expect,it} from 'vitest';
import {campaignDeals} from '../../src/content/campaign';
import {cardCaption} from '../../src/game/captions';
import {boardFrame,layout} from '../../src/game/layout';
import {applyBoard} from '../../src/domain/engine';
import {cueSamples} from '../../src/platform/sounds';
import {recordedCues} from '../../src/platform/recorded-sounds';
it('editorial wraps preserve every canonical word and the category completion and win cues are distinct',()=>{
 for(const d of campaignDeals)for(const c of Object.values(d.cards))expect(cardCaption(c.text,true).replace(/[-\s]/g,''),c.text).toBe(c.text.replace(/[-\s]/g,''));
 expect(recordedCues.complete).toEqual(['cozy-theme']);expect(recordedCues.win).toBeUndefined();
 expect(cueSamples('complete',22050,0)).not.toEqual(cueSamples('win',22050,0));
});
it('every shipped witness stays bounded in every deck placement',()=>{
 let poses=0;
 for(const d of campaignDeals){
  const states=[d.initial];for(const a of d.winningPath){const r=applyBoard(states.at(-1)!,a,d);if(typeof r==='string')throw Error(d.id+':'+r);states.push(r.board);}
  for(const[w,h]of [[296,268],[336,420],[616,190],[744,700]])for(const side of ['left','right']as const)for(const row of ['top','bottom']as const){
   const f=boardFrame(w,h,row,d);expect(f.offsetX).toBeGreaterThanOrEqual(-.01);
   for(const board of states)for(const p of layout(board,d,f,side,row).poses){
    poses++;if(p.x-69<-.01||p.x+69>f.width+.01||p.y+83>f.height+.01)throw Error(d.id+' '+side+'/'+row+' '+JSON.stringify(p));
   }
  }
 }
 expect(poses).toBeGreaterThan(100000);
},60000);

it('CSS geometry is identical at every backing density, including the capped tablet and short-wide rail',()=>{
 for(const d of [campaignDeals[0],campaignDeals[16],campaignDeals.at(-1)!])for(const[w,h]of [[296,196],[369,650],[744,790],[616,216]])for(const row of ['top','bottom']as const){
  const css=boardFrame(w,h,row,d);
  for(const density of [1,1.25,2,2.75,3.5]){
   const zoom=1/density,back=boardFrame(w*density,h*density,row,d,zoom);
   expect(back.unit*zoom).toBeCloseTo(css.unit,10);expect(back.offsetX*zoom).toBeCloseTo(css.offsetX,10);expect(back.sideDeck).toBe(css.sideDeck);
   for(const side of ['left','right']as const){const a=layout(d.initial,d,css,side,row),b=layout(d.initial,d,back,side,row);
    for(const p of a.poses){const q=b.poses.find(q=>q.id===p.id)!;expect((back.offsetX+q.x*back.unit)*zoom).toBeCloseTo(css.offsetX+p.x*css.unit,9);expect(q.y*back.unit*zoom).toBeCloseTo(p.y*css.unit,9);}
   }
  }
 }
});
