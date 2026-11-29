import type { Card, Deal } from '../domain/types';
export interface SemanticSequence {
  id:string; title:string; criterion:string; unit:string;
  members:readonly {id:string;label:string;value:number}[];
}
/** Own explicit values. Semantic order is never inferred from arbitrary vocabulary. */
export const semanticSequences:readonly SemanticSequence[]=[
  {id:'pf253-length-cm-v1',title:'Длина · см ↑',criterion:'По возрастанию длины в сантиметрах',unit:'см',
    members:Array.from({length:10},(_,n)=>({id:`pf253-length-cm-v1-${n+1}`,label:`${(n+1)*10} см`,value:(n+1)*10}))},
  {id:'pf253-mass-g-v1',title:'Масса · г ↑',criterion:'По возрастанию массы в граммах',unit:'г',
    members:Array.from({length:10},(_,n)=>({id:`pf253-mass-g-v1-${n+1}`,label:`${(n+1)*100} г`,value:(n+1)*100}))},
];
export function validateSequence(s:SemanticSequence){
  if(!s.id||!s.title||!s.criterion||!s.unit||s.members.length<2||
    new Set(s.members.map(m=>m.id)).size!==s.members.length||new Set(s.members.map(m=>m.label)).size!==s.members.length||
    s.members.some((m,i)=>!m.id||!m.label||!Number.isFinite(m.value)||i>0&&m.value<=s.members[i-1].value))
    throw Error('Invalid semantic sequence '+s.id);
  return s;
}
semanticSequences.forEach(validateSequence);
export function semanticOrder(deal:Deal,category:string):string[]{
  const s=semanticSequences.find(row=>row.id===category);
  if(!s)throw Error('Unregistered ordered category '+category);
  validateSequence(s);
  const words=Object.values(deal.cards).filter(c=>c.category===category&&!c.leader);
  if(!words.length||new Set(words.map(c=>c.id)).size!==words.length||words.some(c=>!s.members.some(m=>m.id===c.id&&m.label===c.text)))throw Error('Unknown semantic member '+category);
  return s.members.filter(m=>words.some(c=>c.id===m.id)).map(m=>m.id);
}
/** A new authored identity; archived IDs, ranks and source replays remain untouched. */
export function semanticOrderedTemplate(template:Deal,sequenceIndex=0):Deal{
  const category=Object.values(template.cards)[0].category,old=Object.values(template.cards).filter(c=>c.category===category);
  const s=semanticSequences[sequenceIndex%semanticSequences.length],words=old.filter(c=>!c.leader);
  if(words.length>s.members.length)throw Error('Sequence capacity');
  const map=new Map<string,string>(),replacement:Record<string,Card>={};
  map.set(old.find(c=>c.leader)!.id,s.id);replacement[s.id]={id:s.id,category:s.id,leader:true,text:s.title,explanation:s.criterion};
  words.forEach((c,i)=>{const m=s.members[i];map.set(c.id,m.id);replacement[m.id]={id:m.id,category:s.id,text:m.label,explanation:s.criterion};});
  const id=(c:string)=>map.get(c)??c;
  return {...template,id:template.id+'-semantic253-v1',version:template.version+1,
    cards:Object.fromEntries(Object.values(template.cards).map(c=>[id(c.id),replacement[id(c.id)]??c])),winningPath:[],
    initial:{...structuredClone(template.initial),tableau:template.initial.tableau.map(p=>p.map(id)),stock:template.initial.stock.map(id),
      waste:template.initial.waste.map(id),faceUp:template.initial.faceUp.map(id),foundations:template.initial.foundations.map(p=>p.map(id)),collected:template.initial.collected.map(id)}};
}
