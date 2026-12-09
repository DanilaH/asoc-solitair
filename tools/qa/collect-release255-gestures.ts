import {writeFileSync} from 'node:fs';
import {campaignCoreDeals,findDeal} from '../../src/content/campaign';
import {playtestLatestCore} from '../../src/content/campaign-playtest';
import {applyBoard,legalCommands,sourceCards} from '../../src/domain/engine';
import {playerActionAllowed} from '../../src/domain/player-actions';
const entries=[...campaignCoreDeals()];
for(let level=81;level<=101;level++)entries.push(...playtestLatestCore(level,'azur21-v1',25)!.byLevel.get(level)!);
const cases:Record<string,unknown>={};
for(const e of entries){
 if(e.penalty||!Object.values(e.deal.initial.hitapps?.cards??{}).some(c=>c.order>0))continue;
 const deal=findDeal(e.deal.id+'-m1')??e.deal;let board=deal.initial;
 for(let prefix=0;prefix<deal.winningPath.length;prefix++){
  const actions=legalCommands(board,deal).filter(a=>playerActionAllowed(board,deal,a));
  for(const full of actions){
   if(full.type!=='transfer'||full.scissors||full.root!==undefined||full.from.kind!=='tableau'||full.to.kind!=='tableau')continue;
   const ids=sourceCards(board,full.from,deal),n=ids.length;
   if(n<2||n>5||cases[n]||!ids.some(id=>board.hitapps!.cards[id].order))continue;
   const root=board.tableau[full.from.index].length-1;
   const front=actions.find(a=>a.type==='transfer'&&!a.scissors&&a.from.kind==='tableau'&&a.from.index===full.from.index&&a.root===root&&sourceCards(board,a.from,deal,a.root).length===1);
   if(front)cases[n]={dealId:deal.id,prefix,ids,full,front};
  }
  if(Object.keys(cases).length===4)break;
  const next=applyBoard(board,deal.winningPath[prefix],deal);if(typeof next==='string')throw Error(next);board=next.board;
 }
 if(Object.keys(cases).length===4)break;
}
console.log('R255_CANONICAL_GESTURES '+JSON.stringify(cases));
if(Object.keys(cases).length!==4)throw Error('Missing actual canonical gesture fixture');
writeFileSync('tests/fixtures/release255-ordered-cases.json',JSON.stringify(cases,null,2)+'\n');
