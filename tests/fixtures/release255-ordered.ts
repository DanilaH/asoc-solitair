import cases from './release255-ordered-cases.json' with {type:'json'};
import {findDeal} from '../../src/content/campaign';
import {applyBoard,sourceCards} from '../../src/domain/engine';
import {playerActionAllowed} from '../../src/domain/player-actions';
import type {BoardCommand} from '../../src/domain/types';
/** Exact archived finite prefixes. No invented board or APK fixture navigation. */
export function orderedFixture(size:number){
 const row=(cases as Record<string,{dealId:string;prefix:number;ids:string[];full:BoardCommand;front:BoardCommand}>)[String(size)];
 if(!row)throw Error('No canonical ordered fixture '+size);
 const deal=findDeal(row.dealId)!;let board=deal.initial;
 for(const action of deal.winningPath.slice(0,row.prefix)){const next=applyBoard(board,action,deal);if(typeof next==='string')throw Error(next);board=next.board;}
 if(row.full.type!=='transfer'||row.front.type!=='transfer')throw Error('Malformed gesture fixture');
 const ids=sourceCards(board,row.full.from,deal);if(JSON.stringify(ids)!==JSON.stringify(row.ids))throw Error('Canonical packet identity mismatch');
 for(const action of [row.full,row.front])if(!playerActionAllowed(board,deal,action)||typeof applyBoard(board,action,deal)==='string')throw Error('Fixture action unavailable');
 return {deal,board,ids,full:row.full,front:row.front};
}
