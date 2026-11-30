import {expect,it} from 'vitest';
import {playtestLatestCore} from '../../src/content/campaign-playtest';
import {release255Core} from '../../src/content/release255';
import {archivedCampaignCore} from '../../src/content/campaign';
import {recordCoreRotation,selectCampaignCore} from '../../src/content/campaign-core-stage1';
import {freshSave} from '../../src/domain/engine';
import {campaignCorePolicy} from '../../src/config/hitapps-r4';
import type {Deal} from '../../src/domain/types';
import {releaseProfile} from '../../src/config/profile';
it.skipIf(!releaseProfile)('A15 changes budgets while retaining exact A25 seed ranking and old rotation history',()=>{
 for(let level=81;level<=101;level++)for(const penalty of [-5,0,10]){
  const baseline=playtestLatestCore(level,'azur21-v1',25)!,rc=release255Core(level,archivedCampaignCore(level)),base=baseline.byLevel.get(level)![0].deal;
  const save=freshSave(base,'same-rotation-seed-'+level);save.difficultyPenalty=penalty;
  let previous=save.attempt,previousDeal:Deal|undefined;
  for(let pass=0;pass<6;pass++){
   const old=selectCampaignCore(baseline,save,base,previous,previousDeal),next=selectCampaignCore(rc,save,base,previous,previousDeal);
   const a=baseline.byId.get(old.id)!,b=rc.byId.get(next.id)!;
   expect(b.record.seed).toBe(a.record.seed);expect(b.geometry).toBe(a.geometry);expect(b.geometryId).toBe(a.geometryId);expect(b.record.cost).toBe(a.record.cost);
   previous=freshSave(old,'same-rotation-'+level+'-'+pass).attempt;
   previous.issuance={version:1,profile:'c8-release-v1',policy:campaignCorePolicy,baseId:a.record.baseId,dealId:old.id,baseBudget:a.record.deal.initial.movesLeft,
    effectiveBudget:old.initial.movesLeft,source:'certified-seed',seed:{value:a.record.seed,inputHash:a.record.sourceHash,boardHash:a.hash,routeHash:a.record.routeHash},
    equality:'unknown-cohort',rotation:recordCoreRotation(a,previousDeal?save.attempt:undefined)};
   // Feed the identical historical A25 rotation into both selectors.
   save.attempt=previous;previousDeal=old;
  }
 }
});
