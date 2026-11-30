import type {Deal} from '../domain/types';
import {semanticOrder,semanticSequences} from './semantic-sequences';

/** Own authored labels for NEW identities only. Never mutate an issued definition.
 * Opaque card IDs/order/physical geometry, mechanics, frequency and paths are retained. */
export function semantic255(source:Deal,offset=0):Deal {
  const categories=[...new Set(Object.values(source.cards).filter(c=>!c.leader&&
    (source.initial.hitapps?.cards[c.id]?.order??c.rank??0)>0).map(c=>c.category))].sort();
  if(!categories.length)return source;
  if(categories.every(category=>source.orderedSequences?.[category]||semanticSequences.some(s=>s.id===category))){
    categories.forEach(category=>semanticOrder(source,category));return source;
  }
  const cards={...source.cards},orderedSequences={...source.orderedSequences};
  categories.forEach((category,index)=>{
    if(source.orderedSequences?.[category]||semanticSequences.some(s=>s.id===category)){
      semanticOrder(source,category);return;
    }
    const words=Object.values(cards).filter(c=>c.category===category&&!c.leader).sort((a,b)=>
      (source.initial.hitapps?.cards[a.id]?.order??a.rank??0)-(source.initial.hitapps?.cards[b.id]?.order??b.rank??0));
    const outside=new Set(Object.values(cards).filter(c=>c.category!==category).map(c=>c.text));
    const choices=semanticSequences.filter(s=>s.members.length>=words.length&&!s.members.slice(0,words.length).some(m=>outside.has(m.label)));
    if(!choices.length)throw Error('No collision-free own sequence: '+source.id+'/'+category);
    const sequence=choices[((offset+index)%choices.length+choices.length)%choices.length];
    const members=words.map((card,i)=>{
      const member=sequence.members[i],rank=source.initial.hitapps?.cards[card.id]?.order??card.rank;
      if(rank!==i+1)throw Error('Non-contiguous ordered source: '+source.id+'/'+category);
      cards[card.id]={...card,text:member.label,explanation:sequence.criterion};
      return {cardId:card.id,memberId:member.id,value:member.value};
    });
    for(const leader of Object.values(cards).filter(c=>c.category===category&&c.leader))
      cards[leader.id]={...leader,text:sequence.title,explanation:sequence.criterion};
    orderedSequences[category]={registryId:sequence.id,members};
  });
  const result={...source,cards,orderedSequences};
  for(const category of categories)semanticOrder(result,category);
  return result;
}
