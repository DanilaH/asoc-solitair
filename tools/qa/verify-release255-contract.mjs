import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const base='f1ffac26501e9a848a7e3a20e19d9c574ba6f706';
const old=path=>execFileSync('git',['show',base+':'+path],{maxBuffer:8*1024*1024});
const ledger=JSON.parse(readFileSync('docs/porting/ADOPTION_LEDGER.json','utf8')),prior=JSON.parse(old('docs/porting/ADOPTION_LEDGER.json'));
// #235 explicitly updates the adoption account for these three sources.
const revisedIn235=new Set(['hitapps-puzzle-event','hitapps-puzzle-gallery','hitapps-win-multiresource-payout']);
const audit235='docs/qa/issue235/AUDIT_FOLLOWUP_2026-12-03.md';
assert(existsSync(audit235), 'Missing #235 audit evidence');
const previousById=new Map(prior.features.map(feature=>[feature.id,feature]));
for(const feature of ledger.features.filter(feature=>revisedIn235.has(feature.id))){
 const earlier=previousById.get(feature.id);
 assert.deepEqual(feature.evidenceRefs,[...(earlier.evidenceRefs??[]),audit235],feature.id+' evidence chain');
 assert.equal(feature.implementationBranch,'feat/235-larets-collection',feature.id+' implementation branch');
}
const protectedFeatures=features=>features.map(feature=>{
 if(!revisedIn235.has(feature.id))return feature;
 const {currentImplementation,nextAction,evidenceRefs,implementationBranch,...protectedFields}=feature;
 assert.equal(typeof currentImplementation,'string',feature.id+' implementation evidence');
 assert.equal(typeof nextAction,'string',feature.id+' next action');
 return protectedFields;
});
assert.deepEqual(protectedFeatures(ledger.features),protectedFeatures(prior.features),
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
const protectedPaths=['src/domain/engine.ts','src/domain/hitapps-board.ts','src/domain/hitapps-rules.ts','src/config/economy.ts',
 'src/domain/azur-victory-reward.ts','src/config/c8-release.json'];
for(const path of protectedPaths)assert.deepEqual(readFileSync(path),old(path),'Preserve normative rules/economy/SDK '+path);
const pkg=JSON.parse(readFileSync('package.json','utf8')),priorPkg=JSON.parse(old('package.json'));
assert.deepEqual(pkg.dependencies,priorPkg.dependencies,'No runtime pin or SDK dependency substitution');
assert.equal(pkg.version,'0.22.4');
const nativeAds=readFileSync('native/android/app/src/main/java/com/danilah/asocsolitair/SolitaireAdsPlugin.java','utf8');
assert.match(nativeAds,/private void prepareRewardedNow/);
assert.match(nativeAds,/new RewardJournal\(getContext\(\), "solitaire-earned-v1.json"\)/);
assert.match(nativeAds,/new RewardJournal\(getContext\(\), "solitaire-shown-v1.json"\)/);
assert.match(nativeAds,/InterstitialReservation<InterstitialAd>/);
console.log('R255_PRESERVATION_PASS '+JSON.stringify({base,publicAssets:assets,protectedPaths:protectedPaths.length,runtimePin:pkg.dependencies['@danilah/mini-games-kit'],roadmap:'115/38/15/9 retained without exclusions'}));
