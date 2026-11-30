import {releaseProfile} from './profile';
/** Explicit reusable issuance policy. It never enables the old L81 checkpoint. */
export const RC255_POLICY='rc255-v1' as const;
const requested=import.meta.env?.VITE_ASOC_ISSUANCE;
if(requested&&requested!==RC255_POLICY)throw Error('Unknown campaign issuance policy');
if(requested&&(!releaseProfile||import.meta.env?.VITE_ASOC_CAMPAIGN_PLAYTEST))throw Error('RC issuance requires the release profile without a checkpoint playtest');
export const releaseCandidate255=requested===RC255_POLICY;
