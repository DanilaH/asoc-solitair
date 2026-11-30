/** Offline QA transport only: generate with the real release configuration. */
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {campaignDeals,selectCampaignDeal} from '../../src/content/campaign';
import {playtestLatestCore} from '../../src/content/campaign-playtest';
import {rc255SourceId} from '../../src/content/release255';
import {dailyForDay} from '../../src/content/daily';
import {modifierDeals} from '../../src/content/modifiers';
import {campaignId} from '../../src/domain/progression';
import {profileAt} from '../../tests/fixtures/functional-audit-225';
import {releaseCandidate255} from '../../src/config/release-candidate';
import type {Deal} from '../../src/domain/types';
assert(releaseCandidate255);assert.equal(campaignDeals.length,200);
const ready=['intro:ordered','learn:ordered','intro:bonus-tableau','intro:bonus-foundation','learn:bound','learn:frozen','learn:picture','learn:covered-waste'];
function sample(deal:Deal){const save=profileAt(deal,'r255-visual');save.campaign!.tutorials=[...new Set([...save.campaign!.tutorials,...ready])];save.attempt.teachingAds={version:1,ordinary:2};return {deal,save};}
const comparison=[81,85].map(level=>{
 const base=campaignDeals[level-1],after=selectCampaignDeal(sample(base).save,base);
 const entry=playtestLatestCore(level,'azur21-v1',15)!.byId.get(rc255SourceId(after.id))!;assert(entry);
 const before=[...playtestLatestCore(level,'azur21-v1',25)!.byId.values()].find(r=>r.record.seed===entry.record.seed&&r.penalty===entry.penalty&&r.deal.id.endsWith('-m1'))!.deal;
 assert.deepEqual(before.initial.tableau,after.initial.tableau);assert.deepEqual(before.initial.stock,after.initial.stock);
 return {level,seed:entry.record.seed,before:sample(before),after:sample(after)};
});
const extra=[];
for(let fan=0;fan<4;fan++)extra.push({name:'fan'+fan,fan,...comparison[1].after});
for(const level of [1,81,84]){const base=campaignDeals[level-1];extra.push({name:'level'+level,fan:0,...sample(selectCampaignDeal(sample(base).save,base))});}
for(const [name,day,version]of [['daily','2026-11-30',undefined],['training','2026-11-29',2]]as const){const item=sample(dailyForDay(day,version));item.save.platform!.completedCampaign=Array.from({length:20},(_,i)=>campaignId(i+1));extra.push({name,fan:0,...item});}
const noStock=modifierDeals.find(d=>!d.initial.stock.length&&!d.initial.waste.length)!;assert(noStock);
extra.push({name:'retained-no-stock',fan:0,...sample(noStock)});
const solveBase=campaignDeals[81],solve=sample(selectCampaignDeal(sample(solveBase).save,solveBase));
assert(Object.values(solve.deal.initial.hitapps?.cards??{}).some(c=>c.order>0));
console.log('R255_ORDERED_METADATA',{flagged:Object.values(solve.deal.cards).filter(c=>c.ordered).length,native:Object.values(solve.deal.initial.hitapps?.cards??{}).filter(c=>c.order>0).length});
mkdirSync('.recording/issue255',{recursive:true});writeFileSync('.recording/issue255/visual-fixtures.json',JSON.stringify({comparison,extra,solve}));console.log('R255_VISUAL_FIXTURES',{comparison:comparison.map(r=>({level:r.level,seed:r.seed})),extra:extra.length,solve:solve.deal.id});
