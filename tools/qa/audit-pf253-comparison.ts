import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { playtestCore,type PlaytestSet } from '../../src/content/campaign-playtest';
import { bindCampaignCore } from '../../src/content/campaign-core-stage1';
import { unpackMetaDeal } from '../../src/content/campaign-meta-pack';
import { independentStep } from './playtest246-policy';
import { runSourceBot } from '../content/hitapps-source-bot';
import { playerActionAllowed } from '../../src/domain/player-actions';
import { playerWitness } from '../content/player-witness';
import { supplementalPlayerRoutes } from '../../src/domain/player-witnesses';
import { hitappsGoals } from '../../src/domain/hitapps-board';
import type { Deal } from '../../src/domain/types';
const rows:any[]=[];
function inspect(d:Deal,reserve:number,seed:number,kind:string){
  let board=d.initial,tail=0;
  for(const action of d.winningPath){
    const remainingHidden=board.tableau.flat().some(id=>!board.faceUp.includes(id));
    tail=!remainingHidden&&!board.stock.length?tail+1:0;
    board=independentStep(board,action,d).board;
  }
  assert.equal(board.phase,'won');
  const player=playerWitness(d,d.winningPath),accept=(b:typeof d.initial,a:typeof d.winningPath[number])=>playerActionAllowed(b,d,a);
  const original=runSourceBot(d,'Priority'),whole=runSourceBot(d,'Priority',500,accept);
  const cards=Object.values(d.initial.hitapps!.cards),physical=d.initial.stock.length+d.initial.tableau.flat().length;
  const playerPaths=[...(player?[player]:[]),...supplementalPlayerRoutes(d),...(whole.status==='WON'?[whole.path]:[])];
  const playerCosts:number[]=[];
  for(const path of playerPaths){let candidate=d.initial;for(const action of path){assert(accept(candidate,action));candidate=independentStep(candidate,action,d).board;}assert.equal(candidate.phase,'won');playerCosts.push(d.initial.movesLeft!-candidate.movesLeft!);}
  rows.push({id:d.id,level:d.campaignLevel,kind,reserve,seed,penalty:d.id.includes('budget-m5')?-5:d.id.includes('budget-p10')?10:0,
    foundations:d.initial.foundations.length,columns:d.initial.tableau.length,tableauDepths:d.initial.tableau.map(p=>p.length),difficultyTier:d.difficultyTier,
    physical,stock:d.initial.stock.length,tableau:d.initial.tableau.flat().length,leaders:Object.values(d.cards).filter(c=>c.leader).length,
    semanticMembers:hitappsGoals(d).filter(id=>!d.cards[id].leader).length,
    specialHalves:cards.filter(c=>c.puzzle).length,starters:cards.filter(c=>c.kind===5||c.kind===6).length,
    witnessActions:d.winningPath.length,
    shortestFoundFiniteCost:Math.min(d.initial.movesLeft!-board.movesLeft!,original.status==='WON'?original.steps:Infinity),
    shortestFoundPlayerFiniteCost:playerCosts.length?Math.min(...playerCosts):null,
    optimality:'UNKNOWN',effectiveBudget:d.initial.movesLeft,
    remainingAfterWitness:board.movesLeft,reservePercent:100*(d.initial.movesLeft!-d.winningPath.length)/d.winningPath.length,
    tailActions:tail,sourceCertificate:player?'REPLAYED_CONVERTED_WITNESS':'ORIGINAL_REQUIRES_PLAYER_ALTERNATIVE',
    playerCertificate:playerCosts.length?'REPLAYED_PLAYER_PROOF':'PROOF_BLOCKED',playerCost:playerCosts.length?Math.min(...playerCosts):null,
    remainingAfterPlayerProof:playerCosts.length?d.initial.movesLeft!-Math.min(...playerCosts):null,
    playerReservePercent:playerCosts.length?100*(d.initial.movesLeft!-Math.min(...playerCosts))/Math.min(...playerCosts):null,
    firstPolicy:{historical:{status:original.status,consumedMoves:original.steps,actions:original.path.length},
      wholePacket:{status:whole.status,consumedMoves:whole.steps,actions:whole.path.length}},
    helpers:0,wallet:'Separate actual-domain PF253 economy scenarios; no human win-rate or time claim'});
}
for(const reserve of [15,25] as const)for(let level=81;level<=101;level++){
  const core=playtestCore(level,'azur21-v1',reserve)!;
  for(const row of core.byLevel.get(level)!)inspect(row.deal,reserve,row.record.seed,'original-A-control');
}
const density=JSON.parse(readFileSync('.authoring/pf253-density/bank.json','utf8')).levels['qa-only-L86-G10-64'] as PlaytestSet;
for(const reserve of [15,25] as const){
  const core=bindCampaignCore(new Map([[density.template.id,density.template]]),new Map(),density.controls[String(reserve) as '15'|'25'].map(row=>unpackMetaDeal(row,density.template)));
  for(const row of core.byLevel.get(86)!){assert.equal(row.deal.initial.stock.length,42);assert.equal(row.deal.initial.tableau.flat().length,22);inspect(row.deal,reserve,row.record.seed,'L86-density-QA-ONLY');}
}
for(const row of rows)row.nominalBudget=rows.find(base=>base.kind===row.kind&&base.level===row.level&&base.seed===row.seed&&base.reserve===row.reserve&&base.penalty===0)!.effectiveBudget;
const groups=['original-A-control','L86-density-QA-ONLY'].flatMap(kind=>[15,25].map(reserve=>{
  const selected=rows.filter(r=>r.kind===kind&&r.reserve===reserve);
  return{kind,reserve,definitions:selected.length,firstPolicyWins:selected.filter(r=>r.firstPolicy.wholePacket.status==='WON').length,
    meanActions:selected.reduce((n,r)=>n+r.firstPolicy.wholePacket.actions,0)/selected.length,
    meanWitnessReserve:selected.reduce((n,r)=>n+r.remainingAfterWitness,0)/selected.length};
}));
mkdirSync('.recording/issue253',{recursive:true});writeFileSync('.recording/issue253/comparison.json',JSON.stringify({authoring:{attemptCap:32,deadlineMs:850,proofStates:2400},rows,groups,
  recommendation:'Keep A25 and original density. Compare the numeric action/resource deltas and owner feel before selecting A15 or dense L86.',activation:'NONE',source:'Structural AZUR551–2000 period7 with own words/counts/budgets. Exact original L81–87 physical counts UNKNOWN.'},null,2));
console.log('PF253_COMPARISON '+JSON.stringify({rows:rows.length,groups}));
