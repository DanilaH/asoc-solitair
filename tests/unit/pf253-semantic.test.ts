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
import { sourceCardOrder } from '../../tools/content/hitapps-source-authoring';
import { authoringHash } from '../../tools/content/hitapps-authoring';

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
  expect(authoringHash(old)).toBe(before);expect(next.id).not.toBe(old.id);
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
