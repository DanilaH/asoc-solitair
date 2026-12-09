import { readFileSync,writeFileSync } from 'node:fs';
import { findDeal } from '../../src/content/campaign';
import { applyBoard,sourceCards } from '../../src/domain/engine';
import { playerPacket,playerActionAllowed } from '../../src/domain/player-actions';
import { continuationLookup } from '../../src/domain/solver';
import { findReferenceRoute } from '../../src/domain/ordinary-search';
import { independentStep } from './playtest246-policy';
import { authoringHash } from '../content/hitapps-authoring';
import type { Board,BoardCommand,Deal,Location } from '../../src/domain/types';
const previous=JSON.parse(readFileSync('.recording/pf253/packet-owner-alternatives.json','utf8'));
const rows:any[]=[],cache=new Map<string,any>();
const locate=(b:Board,id:string):Location|undefined=>{
  const t=b.tableau.findIndex(p=>p.includes(id));if(t>=0)return{kind:'tableau',index:t};
  const f=b.foundations.findIndex(p=>p.includes(id));if(f>=0)return{kind:'foundation',index:f};
  if(b.waste.includes(id))return{kind:'waste',index:0};
};
function lift(d:Deal){
  let old=d.initial,b=d.initial;const path:BoardCommand[]=[],states=[b];
  for(const original of d.winningPath){
    const oldNext=applyBoard(old,original,d);if(typeof oldNext==='string')throw Error(oldNext);
    if(original.type!=='transfer'){
      const next=applyBoard(b,original,d);if(typeof next==='string')break;b=next.board;path.push(original);states.push(b);
    }else{
      const ids=sourceCards(old,original.from,d,original.root);
      const dest=original.to.kind==='tableau'?old.tableau[original.to.index].at(-1):old.foundations[original.to.index][0];
      let blocked=false;
      // Follow semantic identities after earlier whole-packet relocations.
      for(let n=0;n<=ids.length;n++){
        const pending=ids.filter(id=>!b.collected.includes(id)&&!(original.to.kind==='foundation'&&b.foundations.some(p=>p.includes(id))));
        if(!pending.length)break;
        const from=locate(b,pending.at(-1)!);if(!from){blocked=true;break;}
        const to=(dest?locate(b,dest):undefined)??original.to;
        if(to.kind==='waste'){blocked=true;break;}
        if(from.kind===to.kind&&('index'in from?from.index:0)===('index'in to?to.index:0))break;
        const selected=playerPacket(b,from,d,sourceCards(b,from,d));
        const action={...original,from,to,root:selected.root};
        if(!playerActionAllowed(b,d,action)){blocked=true;break;}
        const next=applyBoard(b,action,d);if(typeof next==='string'){blocked=true;break;}
        b=next.board;path.push(action);states.push(b);
        if(b.phase!=='playing')break;
        if(!pending.some(id=>selected.ids.includes(id))){blocked=true;break;}
        if(!pending.some(id=>b.tableau.some(p=>p.includes(id))||b.waste.includes(id)))break;
        if(original.to.kind==='tableau')break;
      }
      if(blocked)break;
    }
    old=oldNext.board;if(b.phase!=='playing')break;
  }
  return{path,states};
}
for(const row of previous.rows.filter((r:any)=>r.status==='UNKNOWN')){
  const d=findDeal(row.id)!;if(!d)throw Error(row.id);
  const key=authoringHash([d.initial,d.cards,d.hitapps]);let result=cache.get(key);
  if(!result){
    const start=performance.now(),lifted=lift(d),accept=(b:Board,a:BoardCommand)=>playerActionAllowed(b,d,a);
    result={status:'UNKNOWN',prefix:lifted.path.length};
    if(lifted.states.at(-1)!.phase==='won')result={status:'FOUND',path:lifted.path,strategy:'identity-lift'};
    else for(const offset of [0,4,12,24,lifted.path.length]){
      const length=Math.max(0,lifted.path.length-offset),b=lifted.states[length],deadline=performance.now()+60000;
      const found=findReferenceRoute(d,b,30000,true,deadline,'verified-specials',continuationLookup(b,d,deadline,accept),accept);
      if(found.status==='FOUND'){result={status:'FOUND',path:[...lifted.path.slice(0,length),...found.path!],strategy:'prefix-search',offset,visited:found.visited};break;}
    }
    if(result.status==='FOUND'){
      let b=d.initial;for(const a of result.path){if(!accept(b,a))throw Error('Unavailable repair');b=independentStep(b,a,d).board;}if(b.phase!=='won')throw Error('Failed finite repair');
    }
    result.ms=Math.round(performance.now()-start);cache.set(key,result);
  }
  rows.push({id:d.id,...result});writeFileSync('.recording/pf253/packet-repairs.json',JSON.stringify({offlineOnly:true,cap:30000,deadlinePerPrefixMs:60000,rows},null,2));
  console.log('PF253_REPAIR '+JSON.stringify({id:d.id,...result,path:undefined,cost:result.path?.length}));
}
