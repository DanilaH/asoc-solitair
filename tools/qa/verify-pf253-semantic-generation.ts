import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import playtest from '../../src/content/playtest253-semantic-bank';
import meta from '../../src/content/meta253-semantic-bank';
import type {PlaytestSet} from '../../src/content/campaign-playtest';
import type {Deal} from '../../src/domain/types';
import type {PackedMetaDeal} from '../../src/content/campaign-meta-pack';
import {sourceCardOrder,prepareSourceInput} from '../content/hitapps-source-authoring';
import {featuresFor} from '../content/hitapps-feature-recipes';
import {authoringHash} from '../content/hitapps-authoring';
type MetaSet={template:Deal;entries:PackedMetaDeal[]};
const played=JSON.parse(playtest) as Record<string,PlaytestSet>;
const calendar=JSON.parse(meta) as {campaign:Record<string,MetaSet>;daily:Record<string,MetaSet>};
const sets=[...Object.entries(played).map(([key,set])=>({key,template:set.template,entries:set.controls['25'],dealer:'azur-exclusive-fy-v1' as const})),
  ...Object.entries(calendar.campaign).map(([key,set])=>({key:'ordinary-'+key,...set,dealer:undefined})),
  ...Object.entries(calendar.daily).map(([key,set])=>({key:'daily-'+key,...set,dealer:undefined}))];
const rows=[];
for(const set of sets)for(const row of set.entries){
  const template=set.template,features=featuresFor(template,{feature:'ordered',budget:template.initial.movesLeft!},row.seed,set.dealer)!;
  const prepared=prepareSourceInput(template,{version:'hitapps-input-v2',layout:'random',stable:true,levelPenalty:0,cardOrder:sourceCardOrder(template),features,...(set.dealer&&{dealer:set.dealer})},template.initial.movesLeft!);
  const generated=prepared.prepare(row.seed,'None',()=>{throw Error('Recorded seed required');}).finish().deal;
  assert.equal(prepared.sourceHash,row.sourceHash,set.key+' source input');
  assert.equal(authoringHash([{...generated.initial,movesLeft:row.deal.initial.movesLeft},generated.cards,generated.hitapps]),row.boardHash,set.key+' exact generated geometry');
  rows.push({key:set.key,seed:row.seed,sourceHash:row.sourceHash,boardHash:row.boardHash,status:'EXACT_SEED_REPLAY'});
}
assert.equal(rows.length,43);
mkdirSync('.recording/issue253',{recursive:true});writeFileSync('.recording/issue253/semantic-generation.json',JSON.stringify({rows},null,2));
console.log('PF253_SEMANTIC_GENERATION '+JSON.stringify({sets:sets.length,geometries:rows.length,status:'EXACT_SEED_REPLAY'}));
