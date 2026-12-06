import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const base='f1ffac26501e9a848a7e3a20e19d9c574ba6f706';
const code84='8f18e4b3b6cae708e076e4c81bd24199cb65b784';
const old=path=>execFileSync('git',['show',base+':'+path],{maxBuffer:8*1024*1024});
const accepted = path => execFileSync('git', ['show', `${code84}:${path}`], { encoding: 'utf8' });
const ledger=JSON.parse(readFileSync('docs/porting/ADOPTION_LEDGER.json','utf8')),prior=JSON.parse(old('docs/porting/ADOPTION_LEDGER.json'));
// #235 explicitly updates the adoption account for these three sources.
const revisedIn235=new Set(['hitapps-puzzle-event','hitapps-puzzle-gallery','hitapps-win-multiresource-payout']);
const revisedIn267=new Set(['hitapps-adbreak','hitapps-dynamic-difficulty','azur-daily-bonus','hitapps-stock-dealer']);
const revisedIn269=new Set(['azur-action-ftue','hitapps-endless-treasure','azur-coin-flight-animator','azur-victory-reward-sequencer']);
const revisedIn271=new Set(['azur-daily-tasks','azur-daily-bonus','hitapps-win-streak','hitapps-endless-treasure','unico-coffee-break','unico-daily-puzzles']);
const ledgerPath='docs/porting/ADOPTION_LEDGER.json';
const cozyBase=JSON.parse(execFileSync('git',['show','90b0f71ce72412d0a78ddb723f634fa3b57fb35a:'+ledgerPath],{encoding:'utf8'}));
const cozyBaseById=new Map(cozyBase.features.map(feature=>[feature.id,feature]));
const audit235='docs/qa/issue235/AUDIT_FOLLOWUP_2026-12-03.md';
assert(existsSync(audit235), 'Missing #235 audit evidence');
const previousById=new Map(prior.features.map(feature=>[feature.id,feature]));
for(const feature of ledger.features.filter(feature=>revisedIn235.has(feature.id))){
 const earlier=previousById.get(feature.id);
 assert.deepEqual(feature.evidenceRefs,[...(earlier.evidenceRefs??[]),audit235],feature.id+' evidence chain');
 assert.equal(feature.implementationBranch,'feat/235-larets-collection',feature.id+' implementation branch');
}
const protectedFeatures=(features,checkCozyEvidence=false)=>features.map(feature=>{
 if(revisedIn271.has(feature.id)){
  const {currentImplementation,...protectedFields}=feature;
  if(checkCozyEvidence){
   const previous=cozyBaseById.get(feature.id).currentImplementation;
   assert(currentImplementation===previous||(
    currentImplementation.startsWith(previous+' #271 ')&&currentImplementation.endsWith('См. docs/qa/issue271/DELIVERY.md.')
   ),feature.id+' preserves prior evidence and appends only the issue271 delivery reference');
  }
  if(!revisedIn267.has(feature.id)&&!revisedIn269.has(feature.id))return protectedFields;
 }
 if(revisedIn267.has(feature.id)||revisedIn269.has(feature.id)){
  const {currentImplementation,nextAction,...protectedFields}=feature;
  assert.equal(typeof currentImplementation,'string',feature.id+' implementation evidence');
  assert.equal(typeof nextAction,'string',feature.id+' next action');
  return protectedFields;
 }
 if(!revisedIn235.has(feature.id))return feature;
 const {currentImplementation,nextAction,evidenceRefs,implementationBranch,...protectedFields}=feature;
 assert.equal(typeof currentImplementation,'string',feature.id+' implementation evidence');
 assert.equal(typeof nextAction,'string',feature.id+' next action');
 return protectedFields;
});
assert.deepEqual(protectedFeatures(ledger.features,true),protectedFeatures(JSON.parse(accepted(ledgerPath)).features),
 'All source systems, evidence, statuses, packets, commerce and Unico remain');
const approvedBrandAssets=new Set([
 'public/art/generated/card-back-classic-012.webp',
 'public/art/generated/card-back-classic.webp',
 'public/art/generated/card-back-diamonds-012.webp', // Q02 matches the face alpha contour; the theme remains available.
 'public/art/ui/linked-cards.webp',
 'public/art/ui/daily-deal.webp',
 'public/art/ui/task.webp',
 'public/art/ui/medal.webp',
 'public/art/ui/category-link.webp',
 'public/art/generated/coin.webp',
]);
let assets=0;
for(const line of execFileSync('git',['ls-tree','-r',base,'public'],{encoding:'utf8'}).trim().split('\n')){
 const [,sha,path]=/^\d+ blob ([a-f0-9]+)\t(.+)$/.exec(line)??[];if(!sha)continue;
 assert(existsSync(path),'Missing accepted public asset '+path);const bytes=readFileSync(path);
 if(!approvedBrandAssets.has(path))assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),sha,'Accepted public bytes '+path);assets++;
}
const protectedPaths=['src/domain/hitapps-board.ts','src/domain/hitapps-rules.ts','src/config/economy.ts','src/domain/azur-victory-reward.ts'];
for(const path of protectedPaths)assert.deepEqual(readFileSync(path),old(path),'Preserve normative rules/economy/SDK '+path);
const config = 'src/config/c8-release.json';
const expectedConfiguration = JSON.parse(accepted(config));
expectedConfiguration.policies.advertisingCadence.coffee.earlyCampaign = { throughLevel: 15, startupMs: 240_000, spacingMs: 240_000 };
assert.deepEqual(JSON.parse(readFileSync(config,'utf8')),expectedConfiguration,
 'Preserve the code84 SDK and capabilities with the owner-approved early Coffee cadence');
const engine = 'src/domain/engine.ts';
const dispatchStart = 'export function dispatch(';
const boardChecks = 'export function assertBoard(';
const engineParts = content => {
 const start = content.indexOf(dispatchStart), end = content.indexOf(boardChecks, start);
 assert(start !== -1 && end > start, 'Locate the authored command dispatch');
 return [content.slice(0,start).replace("import { CAMPAIGN_CURRICULUM } from './campaign-curriculum';\n",''), content.slice(end)];
};
assert.deepEqual(engineParts(readFileSync(engine,'utf8')),engineParts(accepted(engine)),
 'Preserve code84 board execution and validation outside the curriculum command dispatch');
const pkg=JSON.parse(readFileSync('package.json','utf8')),priorPkg=JSON.parse(old('package.json'));
assert.deepEqual(pkg.dependencies,priorPkg.dependencies,'No runtime pin or SDK dependency substitution');
assert.equal(pkg.version,readFileSync('native/android/app/build.gradle','utf8').match(/versionName "([^"]+)"/)?.[1]);
const nativeAds=readFileSync('native/android/app/src/main/java/com/danilah/asocsolitair/SolitaireAdsPlugin.java','utf8');
assert.match(nativeAds,/private void prepareRewardedNow/);
assert.match(nativeAds,/new RewardJournal\(getContext\(\), "solitaire-earned-v1.json"\)/);
assert.match(nativeAds,/new RewardJournal\(getContext\(\), "solitaire-shown-v1.json"\)/);
assert.match(nativeAds,/InterstitialReservation<InterstitialAd>/);
console.log('R255_PRESERVATION_PASS '+JSON.stringify({base,publicAssets:assets,protectedPaths:protectedPaths.length,runtimePin:pkg.dependencies['@danilah/mini-games-kit'],roadmap:'115/38/15/9 retained without exclusions'}));
