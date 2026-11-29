import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {findDeal} from '../../src/content/campaign';
import {applyBoard,assertBoard,freshSave} from '../../src/domain/engine';
import {playerActionAllowed} from '../../src/domain/player-actions';
import {canShuffle,commitShuffle,prepareShuffleBoard,type ShuffleRequest} from '../../src/domain/proof-shuffle';
import {updatePreviewTasks} from '../../src/domain/events/daily-tasks';
import {proveShuffle} from '../../src/game/shuffle-proof';
import {advance} from '../../tools/qa/gameplay-oracle';
import type {Board,BoardCommand} from '../../src/domain/types';

it('refuses a real retained engine-only Shuffle tail before charge/Undo consumption and commits its player-certified alternative',()=>{
 const id='campaign-ha4-107-1073706-18ee6950aa4e6eb4-b663862e-budget-m5-core-stage1-v1-m1';
 const rows=JSON.parse(readFileSync('docs/qa/issue253/PF02_SAVED_PROOFS.json','utf8')).states as
  {id:string;board:Board;path:BoardCommand[];refs:{id:string;index:number}[]}[];
 const row=rows.find(s=>s.id===id)!,deal=findDeal(id)!;
 expect(deal.shufflePolicy).toBe('hidden-pool-r1');expect(deal.shuffleCost).toBe('charge');
 // A real two-card hidden-pool permutation is its own inverse. The request
 // starts from that valid deviation; its actual shuffle returns the retained
 // prefix59 state. No rules, IDs, finite budget or authored route are changed.
 const deviation=prepareShuffleBoard(row.board,deal,1)!;expect(deviation.stock).not.toEqual(row.board.stock);
 assertBoard(deviation,deal);
 const save=freshSave(deal,'pf253-shuffle-proof-gate');updatePreviewTasks(save,Date.UTC(2026,10,29));
 save.dailyTasks!.inventory.shuffles=2;save.profile.coins=100;
 save.attempt.board=deviation;save.attempt.undo=[structuredClone(row.board)];
 const request:ShuffleRequest={attemptId:save.attempt.id,revision:save.revision,dealId:id,seed:1,board:deviation,deal};
 expect(canShuffle(save,deal)).toBe(true);expect(prepareShuffleBoard(deviation,deal,1)).toEqual(row.board);
 const oldTail=deal.winningPath.slice(row.refs.find(r=>r.id===id)!.index);
 const replay=(path:readonly BoardCommand[],requirePlayer:boolean)=>{
  let board=structuredClone(row.board),inaccessible=0;
  for(const action of path){
   if(!playerActionAllowed(board,deal,action))inaccessible++;
   if(requirePlayer)expect(playerActionAllowed(board,deal,action)).toBe(true);
   const next=applyBoard(board,action,deal),independent=advance(board,action,deal);
   if(typeof next==='string')throw Error(next);expect(independent).toEqual(next.board);board=next.board;
  }
  expect(board.phase).toBe('won');return inaccessible;
 };
 expect(replay(oldTail,false)).toBeGreaterThan(0);
 const unchanged=structuredClone(save);expect(commitShuffle(save,deal,request,oldTail)).toBe(false);expect(save).toEqual(unchanged);
 const path=proveShuffle(request);expect(path).toBeTruthy();expect(replay(path!,true)).toBe(0);expect(replay(row.path,true)).toBe(0);
 expect(commitShuffle(save,deal,request,path!)).toBe(true);
 expect(save.attempt.board).toEqual(row.board);expect(save.attempt.shuffleUsed).toBe(true);
 expect(save.attempt.undo).toEqual([]);expect(save.dailyTasks!.inventory.shuffles).toBe(1);
 expect(save.profile).toEqual(unchanged.profile);expect(save.revision).toBe(unchanged.revision+1);
 expect(commitShuffle(save,deal,request,path!)).toBe(false);expect(save.dailyTasks!.inventory.shuffles).toBe(1);
});
