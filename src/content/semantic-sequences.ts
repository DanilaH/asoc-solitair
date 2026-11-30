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
  {id:'r255-numbers-v1',title:'Числа ↑',criterion:'По возрастанию числа',unit:'число',
    members:[1,2,3,4,5,6,7,8,9,10,11,12].map(value=>({id:`r255-numbers-v1-${value}`,label:String(value),value}))},
  {id:'r255-roman-v1',title:'Римские числа ↑',criterion:'По возрастанию римского числа',unit:'число',
    members:[['I',1],['II',2],['III',3],['IV',4],['V',5],['VI',6],['VII',7],['VIII',8],['IX',9],['X',10],['XI',11],['XII',12]].map(([label,value])=>({id:`r255-roman-v1-${value}`,label:String(label),value:Number(value)}))},
  {id:'r255-weekdays-v1',title:'Дни недели ↑',criterion:'От понедельника к воскресенью',unit:'день недели',
    members:[['Понедельник',1],['Вторник',2],['Среда',3],['Четверг',4],['Пятница',5],['Суббота',6],['Воскресенье',7]].map(([label,value])=>({id:`r255-weekdays-v1-${value}`,label:String(label),value:Number(value)}))},
  {id:'r255-months-v1',title:'Месяцы ↑',criterion:'От января к декабрю',unit:'месяц',
    members:[['Январь',1],['Февраль',2],['Март',3],['Апрель',4],['Май',5],['Июнь',6],['Июль',7],['Август',8],['Сентябрь',9],['Октябрь',10],['Ноябрь',11],['Декабрь',12]].map(([label,value])=>({id:`r255-months-v1-${value}`,label:String(label),value:Number(value)}))},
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
  const authored=deal.orderedSequences?.[category];
  const s=semanticSequences.find(row=>row.id===(authored?.registryId??category));
  if(!s)throw Error('Unregistered ordered category '+category);
  validateSequence(s);
  const words=Object.values(deal.cards).filter(c=>c.category===category&&!c.leader);
  if(authored){
    if(authored.members.length!==words.length||new Set(authored.members.map(m=>m.cardId)).size!==words.length||
      authored.members.some((m,i)=>!s.members.some(v=>v.id===m.memberId&&v.value===m.value&&v.label===deal.cards[m.cardId]?.text)||
        !words.some(w=>w.id===m.cardId)||i>0&&m.value<=authored.members[i-1].value))throw Error('Invalid authored semantic mapping '+category);
    return authored.members.map(m=>m.cardId);
  }
  if(!words.length||new Set(words.map(c=>c.id)).size!==words.length||words.some(c=>!s.members.some(m=>m.id===c.id&&m.label===c.text)))throw Error('Unknown semantic member '+category);
  return s.members.filter(m=>words.some(c=>c.id===m.id)).map(m=>m.id);
}
/** A new authored identity; archived IDs, ranks and source replays remain untouched. */
export function semanticOrderedTemplate(template:Deal,sequenceIndex=0):Deal{
  const category=Object.values(template.cards)[0].category,old=Object.values(template.cards).filter(c=>c.category===category);
  // This archival authoring API belongs to PF253; its two-member rotation is immutable.
  const s=semanticSequences[sequenceIndex%2],words=old.filter(c=>!c.leader);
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
