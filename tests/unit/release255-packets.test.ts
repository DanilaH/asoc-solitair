import {describe,it,expect} from 'vitest';
import {applyBoard,sourceCards} from '../../src/domain/engine';
import {playerPacket,playerPackets,playerActionAllowed} from '../../src/domain/player-actions';
import {sourceCard,Kind} from '../../src/domain/hitapps-rules';
import {semantic255} from '../../src/content/semantic255';
import {semanticOrder,semanticSequences} from '../../src/content/semantic-sequences';
import {hitappsGeometry} from '../../src/content/hitapps-r4-bank';
import type {Deal,Board,BoardCommand} from '../../src/domain/types';
function fixture(n:number,ordered=true):Deal{
 const cards:Deal['cards']={topic:{id:'topic',category:'topic',text:'Тема',leader:true,ordered,explanation:'Тема'}};
 const native:NonNullable<Board['hitapps']>['cards']={topic:sourceCard(Kind.category)};
 for(let rank=1;rank<=n+1;rank++){const id='w'+rank;cards[id]={id,category:'topic',text:'Слово '+rank,rank:ordered?rank:undefined,explanation:'Слово'};native[id]=sourceCard(Kind.word,ordered?rank:0);}
 const ids=Array.from({length:n},(_,i)=>'w'+(n-i));
 return {id:'r255-unit-'+n,version:1,title:'Fixture',cards,editorialStatus:'unit-fixture',winningPath:[],hitapps:{policy:'hitapps-rules4-v1',assemblies:[]},initial:{
  rulesVersion:4,tableau:[ids,['w'+(n+1)],[]],foundations:[['topic']],stock:[],waste:[],collected:[],
  faceUp:Object.keys(cards),movesLeft:20,phase:'playing',hitapps:{move:0,cards:native,spent:[],generatedGold:0}}};
}
const from={kind:'tableau' as const,index:0};
function transfer(to:BoardCommand extends never?never:{kind:'tableau'|'foundation';index:number},root?:number):BoardCommand{return {type:'transfer',from,to,...(root===undefined?{}:{root})};}
function accepted(deal:Deal,action:BoardCommand){
 expect(playerActionAllowed(deal.initial,deal,action)).toBe(true);const next=applyBoard(deal.initial,action,deal);
 if(typeof next==='string')throw Error(next);expect(next.consumedMoves).toBe(1);expect(next.board.movesLeft).toBe(19);return next.board;
}
describe('R06 actual selectable command set',()=>{
 for(const n of [2,3,4,5]){
  it(`ordered ${n}: front peels, every rear strip selects all; never an interior suffix`,()=>{
   const deal=fixture(n),board=deal.initial,full=sourceCards(board,from,deal),before=structuredClone(board);
   expect(playerPackets(board,from,deal,full).map(c=>c.ids)).toEqual([full,['w1']]);
   for(const id of full.slice(0,-1))expect(playerPacket(board,from,deal,full,id).ids).toEqual(full);
   expect(playerPacket(board,from,deal,full,'w1')).toEqual({ids:['w1'],root:n-1});
   if(n>2)expect(playerActionAllowed(board,deal,transfer({kind:'tableau',index:2},1))).toBe(false);
   expect(playerPacket(board,from,deal,full,'closed').ids).toEqual([]);expect(board).toEqual(before);
  });
  it(`ordered ${n}: whole to valid occupied/empty tableau; top to ascending home; whole home rejected without mutation`,()=>{
   const deal=fixture(n),before=structuredClone(deal.initial);
   expect(accepted(deal,transfer({kind:'tableau',index:1})).tableau[1]).toEqual(['w'+(n+1),...before.tableau[0]]);
   expect(accepted(deal,transfer({kind:'tableau',index:2})).tableau[2]).toEqual(before.tableau[0]);
   expect(accepted(deal,transfer({kind:'foundation',index:0},n-1)).foundations[0]).toEqual(['topic','w1']);
   expect(playerActionAllowed(deal.initial,deal,transfer({kind:'foundation',index:0}))).toBe(false);
   expect(deal.initial).toEqual(before);
   // Wrong descending target and wrong ascending target remain normative rejections.
   const topToWrong=transfer({kind:'tableau',index:1},n-1);
   expect(playerActionAllowed(deal.initial,deal,topToWrong)).toBe(true);expect(typeof applyBoard(deal.initial,topToWrong,deal)).toBe('string');
   const wrong={...deal,initial:structuredClone(deal.initial)};wrong.initial.foundations[0].push('w'+(n+1));wrong.initial.tableau[1]=[];
   expect(typeof applyBoard(wrong.initial,transfer({kind:'foundation',index:0},n-1),wrong)).toBe('string');
  });
  it(`ordinary ${n}: any accessible card selects all, every proper suffix rejected`,()=>{
   const deal=fixture(n,false),full=sourceCards(deal.initial,from,deal);
   for(const id of full)expect(playerPacket(deal.initial,from,deal,full,id).ids).toEqual(full);
   for(let root=1;root<n;root++)expect(playerActionAllowed(deal.initial,deal,transfer({kind:'tableau',index:2},root))).toBe(false);
   expect(accepted(deal,transfer({kind:'foundation',index:0})).foundations[0]).toEqual(['topic',...full]);
  });
  it(`bound ordered ${n}: disallowed front peel falls back to legal full packet; closed root is never exposed`,()=>{
   const deal=fixture(n);deal.initial.hitapps!.cards.w1.bound=2;
   const full=sourceCards(deal.initial,from,deal);expect(full).toHaveLength(n);
   expect(playerPackets(deal.initial,from,deal,full)).toEqual([{ids:full,root:undefined}]);
   expect(playerPacket(deal.initial,from,deal,full,'w1').ids).toEqual(full);
   expect(playerActionAllowed(deal.initial,deal,transfer({kind:'foundation',index:0},n-1))).toBe(false);
   deal.initial.faceUp=deal.initial.faceUp.filter(id=>id!=='w'+n);
   expect(sourceCards(deal.initial,from,deal)).toEqual(full.slice(1));
  });
 }
});
it('all four new natural registries have explicit unique ascending values and stable ID orders',()=>{
 for(const id of ['r255-numbers-v1','r255-roman-v1','r255-weekdays-v1','r255-months-v1']){
  const sequence=semanticSequences.find(s=>s.id===id)!;expect(sequence).toBeDefined();expect(sequence.members.map(m=>m.value)).toEqual(Array.from({length:sequence.members.length},(_,i)=>i+1));
 }
 expect(semanticSequences.find(s=>s.id==='r255-weekdays-v1')!.members[0].label).toBe('Понедельник');
 expect(semanticSequences.find(s=>s.id==='r255-months-v1')!.members[0].label).toBe('Январь');
});
it('versioned labels preserve opaque card IDs, normative ranks, seed geometry and the archived source',()=>{
 const old=fixture(5),before=structuredClone(old),next=semantic255(old,4);
 expect(old).toEqual(before);expect(hitappsGeometry(next)).toBe(hitappsGeometry(old));expect(next.initial).toBe(old.initial);
 expect(semanticOrder(next,'topic')).toEqual(['w1','w2','w3','w4','w5','w6']);expect(next.cards.w1.text).toBe('Понедельник');
 expect(next.cards.w1.id).toBe('w1');expect(next.initial.hitapps!.cards.w1.order).toBe(1);
});
it('ordered cues reveal only public next values and rank explanations do not mask other gates',async()=>{
 const {orderedNext,orderedDropMessage}=await import('../../src/game/ordered-cues');
 const deal=fixture(3),board=deal.initial;
 expect(orderedNext(board,deal,'topic')).toMatchObject({rank:1,value:'Слово 1',direction:'По порядку ↑'});
 const hidden=structuredClone(board);hidden.faceUp=hidden.faceUp.filter(id=>id!=='w1');
 expect(orderedNext(hidden,deal,'topic')).toMatchObject({rank:1,value:undefined});
 const wrong=transfer({kind:'tableau',index:1},2);
 expect(orderedDropMessage(board,deal,wrong)).toBe('На столе №1 кладётся на №2.');
 const frozen=structuredClone(board);frozen.hitapps!.cards.w4.ice=1;
 expect(orderedDropMessage(frozen,deal,wrong)).toBeUndefined();
 const locked=structuredClone(board);locked.hitapps!.cards.w4.lock={type:1,collected:0,required:1};
 expect(orderedDropMessage(locked,deal,wrong)).toBeUndefined();
 expect(orderedDropMessage(board,deal,transfer({kind:'foundation',index:0}))).toContain('по одной');
});

it('native-only ordered metadata still introduces the existing tutorial and leader direction without rewriting the definition',async()=>{
 const deal=fixture(3);delete deal.cards.topic.ordered;const before=structuredClone(deal);
 const {freshSave}=await import('../../src/domain/engine'),{ruleIntroduction}=await import('../../src/app/tutorial'),{cardMaterialState}=await import('../../src/game/special-card-state');
 const save=freshSave(deal,'native-only-order');expect(ruleIntroduction(save,deal)).toBe('ordered');
 expect(cardMaterialState(save.attempt.board,deal,'topic').order).toBe(-1);
 expect(cardMaterialState(save.attempt.board,deal,'w1').order).toBe(1);
 save.campaign={version:1,tutorials:['intro:ordered']};expect(ruleIntroduction(save,deal)).toBeUndefined();expect(deal).toEqual(before);
});
