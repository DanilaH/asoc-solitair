import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {findDeal} from '../../src/content/campaign';
import {semanticSequences,semanticOrder} from '../../src/content/semantic-sequences';
import {authoringHash} from '../content/hitapps-authoring';
const inventory=JSON.parse(readFileSync('.recording/pf253/packet-owner-policy.json','utf8')).rows as {id:string;status:string}[];
const rows=new Map<string,{category:string;leader:string;members:{id:string;text:string;rank:number}[];status:string;definitions:string[]}>();
const naturalLabels=[['Один','Два','Три','Четыре','Пять','Шесть','Семь','Восемь','Девять','Десять'],
  ['I','II','III','IV','V','VI','VII','VIII','IX','X'],['Понедельник','Вторник','Среда','Четверг','Пятница','Суббота','Воскресенье'],
  ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']];
for(const item of inventory){
  if(item.status==='NO_CERTIFICATE')continue;
  const deal=findDeal(item.id);if(!deal)throw Error('Missing archived lookup '+item.id);
  const ordered=Object.values(deal.cards).filter(c=>(deal.initial.hitapps?.cards[c.id]?.order??c.rank??0)>0);
  for(const category of new Set(ordered.map(c=>c.category))){
    const members=ordered.filter(c=>c.category===category).map(c=>({id:c.id,text:c.text,rank:deal.initial.hitapps?.cards[c.id]?.order??c.rank!})).sort((a,b)=>a.rank-b.rank);
    const sequence=semanticSequences.find(s=>s.id===category);
    if(sequence){const expected=semanticOrder(deal,category);if(JSON.stringify(expected)!==JSON.stringify(members.map(m=>m.id)))throw Error('Semantic rank mismatch '+item.id);}
    const natural=naturalLabels.some(labels=>members.every((m,i)=>labels.indexOf(m.text)>=0&&(i===0||labels.indexOf(m.text)>labels.indexOf(members[i-1].text))));
    const status=sequence?'VERSIONED_SEMANTIC_VALIDATED':natural?'HISTORICAL_NATURAL_SEQUENCE':'HISTORICAL_ARBITRARY_OR_CRITERION_UNRECOVERED';
    const key=authoringHash([category,members]),previous=rows.get(key);
    if(previous)previous.definitions.push(item.id);
    else rows.set(key,{category,leader:Object.values(deal.cards).find(c=>c.leader&&c.category===category)?.text??category,members,status,definitions:[item.id]});
  }
}
const output={rows:[...rows.values()],policy:'Archived IDs/ranks/budgets remain fixed. Future procedural A/B, ordinary and Daily ordered recipes use semantic253-v1. Historical fixed contracts are not re-ranked; later replacements must be new admitted identities.',
  newRegistry:semanticSequences.map(s=>({id:s.id,title:s.title,criterion:s.criterion,unit:s.unit,members:s.members.map((m,i)=>({...m,fullSequencePosition:i+1}))}))};
mkdirSync('.recording/issue253',{recursive:true});writeFileSync('.recording/issue253/ordered-archive.json',JSON.stringify(output,null,2));
console.log('PF253_ORDERED_ARCHIVE '+JSON.stringify({unique:rows.size,counts:[...rows.values()].reduce<Record<string,number>>((counts,r)=>(counts[r.status]=(counts[r.status]??0)+1,counts),{})}));
