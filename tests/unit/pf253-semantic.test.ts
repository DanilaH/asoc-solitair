import { expect,it } from 'vitest';
import { semanticSequences,semanticOrder,semanticOrderedTemplate,validateSequence } from '../../src/content/semantic-sequences';
import semanticBank from '../../src/content/playtest253-semantic-bank';
import { playtestSet,type PlaytestSet } from '../../src/content/campaign-playtest';
import { unpackMetaDeal } from '../../src/content/campaign-meta-pack';
import type { Board } from '../../src/domain/types';
import { bindHitappsBank } from '../../src/content/hitapps-r4-bank';
import { adjustedMoveBudget } from '../../src/domain/difficulty';
import { playerActionAllowed } from '../../src/domain/player-actions';
import { independentStep } from '../../tools/qa/playtest246-policy';
import { featuresFor } from '../../tools/content/hitapps-feature-recipes';
import { sourceCardOrder,prepareSourceInput } from '../../tools/content/hitapps-source-authoring';
import { authoringHash } from '../../tools/content/hitapps-authoring';
import { semanticExtendedCore,semanticDailySet } from '../../src/content/meta253-semantic';
import { calendarLayout } from '../../src/content/campaign-meta-bank';
import { applyBoard } from '../../src/domain/engine';
import { Kind,sourceCard } from '../../src/domain/hitapps-rules';
import type { Deal } from '../../src/domain/types';
import { DAILY_CALENDAR } from '../../src/config/campaign-meta';
import { freshSave } from '../../src/domain/engine';
import { decodeSave } from '../../src/platform/storage';
import { findDeal } from '../../src/content/campaign';
import { dailyRewardEligible,metaState } from '../../src/domain/meta';

it('rejects arbitrary, missing, duplicated and reversed sequences before authoring',()=>{
  const s=semanticSequences[0];
  expect(()=>validateSequence({...s,criterion:''})).toThrow();
  expect(()=>validateSequence({...s,members:[s.members[0],s.members[0]]})).toThrow();
  expect(()=>validateSequence({...s,members:[...s.members].reverse()})).toThrow();
  const old=playtestSet('azur-82')!.template,before=authoringHash(old);
  expect(()=>featuresFor(old,{feature:'ordered',budget:450},1)).toThrow('Unregistered');
  const next=semanticOrderedTemplate(old);
  expect(semanticOrder(next,semanticSequences[0].id)).toEqual(semanticSequences[0].members.slice(0,5).map(m=>m.id));
  expect(sourceCardOrder(next).slice(0,6)).toEqual([semanticSequences[0].id,...semanticSequences[0].members.slice(0,5).map(m=>m.id)]);
  const input={version:'hitapps-input-v2' as const,layout:'random' as const,stable:true,levelPenalty:0,
    features:featuresFor(next,{feature:'ordered',budget:450},1)!};
  expect(()=>prepareSourceInput(next,{...input,cardOrder:sourceCardOrder(next).reverse()},450)).toThrow('Semantic card order');
  expect(()=>prepareSourceInput(next,{...input,cardOrder:sourceCardOrder(next).slice(1)},450)).toThrow();
  expect(()=>prepareSourceInput(next,{...input,cardOrder:[...sourceCardOrder(next).slice(1),sourceCardOrder(next)[1]]},450)).toThrow();
  expect(authoringHash(old)).toBe(before);expect(next.id).not.toBe(old.id);
});
it('enforces ascending semantic values in actual transfers, not just printed ranks',()=>{
  const sequence=semanticSequences[0],[one,two]=sequence.members,leader=sequence.id;
  const deal:Deal={id:'semantic-order-contract',version:1,title:sequence.title,editorialStatus:'unit-fixture',winningPath:[],
    cards:{[leader]:{id:leader,category:leader,text:sequence.title,leader:true,explanation:sequence.criterion},
      ...Object.fromEntries([one,two].map(m=>[m.id,{id:m.id,category:leader,text:m.label,explanation:sequence.criterion}]))},
    hitapps:{policy:'hitapps-rules4-v1',assemblies:[]},initial:{rulesVersion:4,phase:'playing',tableau:[[two.id],[one.id]],foundations:[[leader]],
      stock:[],waste:[],collected:[],faceUp:[leader,one.id,two.id],movesLeft:4,
      hitapps:{move:0,spent:[],generatedGold:0,cards:{[leader]:sourceCard(Kind.category),[one.id]:{...sourceCard(Kind.word),order:1},[two.id]:{...sourceCard(Kind.word),order:2}}}}};
  const move=(index:number)=>({type:'transfer' as const,from:{kind:'tableau' as const,index},to:{kind:'foundation' as const,index:0}});
  expect(typeof applyBoard(deal.initial,move(0),deal)).toBe('string');
  const first=applyBoard(deal.initial,move(1),deal);if(typeof first==='string')throw Error(first);
  const second=applyBoard(first.board,move(0),deal);if(typeof second==='string')throw Error(second);
  expect(second.board.phase).toBe('won');
});
it('certifies every versioned ordinary and Daily ordered path while retaining its historical lookup',()=>{
  let campaign=0,daily=0;
  for(let level=81;level<=200;level++)for(const row of semanticExtendedCore(level)?.byId.values()??[]){
    let board=row.deal.initial;
    for(const action of row.deal.winningPath){expect(playerActionAllowed(board,row.deal,action)).toBe(true);board=independentStep(board,action,row.deal).board;}
    expect(board.phase).toBe('won');campaign++;
  }
  for(let index=0;index<400;index++)if(semanticDailySet(index)){
    const day=new Date(Date.parse(DAILY_CALENDAR.first+'T00:00:00Z')+index*86400000).toISOString().slice(0,10);
    const old=calendarLayout(index,day),next=calendarLayout(index,day,true);expect(old.id).toBe('daily-v2-'+day);expect(next.id).toBe('daily-v3-'+day);
    expect(decodeSave(JSON.stringify(freshSave(old,'retained-daily')),findDeal).attempt.board).toEqual(old.initial);
    expect(decodeSave(JSON.stringify(freshSave(next,'semantic-daily')),findDeal).attempt.board).toEqual(next.initial);
    const claimed=freshSave(next,'claimed-semantic');metaState(claimed).dailyDates.push(day);
    expect(dailyRewardEligible(claimed,day)).toBe(false);
    let board=next.initial;
    for(const action of next.winningPath){expect(playerActionAllowed(board,next,action)).toBe(true);board=independentStep(board,action,next).board;}
    expect(board.phase).toBe('won');daily++;
  }
  expect(campaign).toBe(90);expect(daily).toBe(22);
});
it('independently replays every new semantic A/B control with player actions and all finite penalties',()=>{
  const sets=JSON.parse(semanticBank) as Record<string,PlaytestSet>;
  expect(Object.keys(sets)).toEqual(['azur-82','azur-98']);
  for(const set of Object.values(sets))for(const reserve of ['15','25'] as const){
    expect(set.controls[reserve]).toHaveLength(3);
    for(const row of set.controls[reserve]){
      const deal=bindHitappsBank(new Map([[set.template.id,set.template]]),[unpackMetaDeal(row,set.template)]).get(row.deal.id)!.deal;
      const category=Object.values(deal.cards)[0].category,ordered=semanticOrder(deal,category);
      expect(ordered.map(id=>deal.initial.hitapps!.cards[id].order)).toEqual(ordered.map((_,i)=>i+1));
      for(const penalty of [-5,0,10]){
        let board:Board={...deal.initial,movesLeft:adjustedMoveBudget(deal.initial.movesLeft!,penalty,true)};
        for(const action of deal.winningPath){expect(playerActionAllowed(board,deal,action)).toBe(true);board=independentStep(board,action,deal).board;}
        expect(board.phase).toBe('won');expect(board.movesLeft).toBeGreaterThanOrEqual(0);
      }
    }
  }
});
