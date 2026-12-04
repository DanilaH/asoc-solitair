import { curriculumAt } from './campaign-curriculum';
import type { CampaignDifficultyProfile } from './campaign-reserve';
import type { DifficultyTier } from './types';

export const CAMPAIGN_DIRECTOR = 'campaign-director-r1';

const profiles = ['support', 'standard', 'challenge'] as const;

type Outcome = 'confident' | 'neutral' | 'struggle';

export interface CampaignDirectorState {
  policy: typeof CAMPAIGN_DIRECTOR;
  profile: CampaignDifficultyProfile;
  lastLevel: number;
  sinceIncrease: number;
  recent: readonly Outcome[];
}

export interface CampaignFinishEvidence {
  level: number;
  firstClear: boolean;
  mode: 'campaign' | 'daily';
  tier: DifficultyTier;
  guided: boolean;
  actualLosses: number;
  appliedContinue: boolean;
  appliedHelpers: number;
  plannedReserve: number;
  remainingMoves: number;
}

export function validCampaignDirector(state: CampaignDirectorState) {
  return Boolean(state && state.policy === CAMPAIGN_DIRECTOR && profiles.includes(state.profile) &&
    Number.isSafeInteger(state.lastLevel) && state.lastLevel >= 0 &&
    Number.isSafeInteger(state.sinceIncrease) && state.sinceIncrease >= 0 && state.sinceIncrease <= 3 &&
    Array.isArray(state.recent) && state.recent.length <= 4 &&
    state.recent.every(item => ['confident', 'neutral', 'struggle'].includes(item)));
}

export function startCampaignDirector(): CampaignDirectorState {
  return { policy: CAMPAIGN_DIRECTOR, profile: 'standard', lastLevel: 0, sinceIncrease: 0, recent: [] };
}

export function protectedCampaignLesson(level: number) {
  return curriculumAt(level)?.kind === 'lesson';
}

function classify(evidence: CampaignFinishEvidence): Outcome {
  if (evidence.actualLosses || evidence.appliedContinue || evidence.appliedHelpers >= 2) return 'struggle';
  if (evidence.appliedHelpers === 1) return 'neutral';
  const comfortable = evidence.remainingMoves >= Math.ceil(evidence.plannedReserve / 2);
  return comfortable || evidence.tier !== 'normal' && evidence.remainingMoves >= 0 ? 'confident' : 'neutral';
}

export function updateCampaignDirector(state: CampaignDirectorState, evidence: CampaignFinishEvidence): CampaignDirectorState {
  if (!evidence.firstClear || evidence.mode !== 'campaign' || evidence.guided ||
      evidence.level <= state.lastLevel || protectedCampaignLesson(evidence.level)) return state;
  const outcome = classify(evidence);
  const recent = [...state.recent, outcome].slice(-4);
  const sinceIncrease = Math.min(3, state.sinceIncrease + 1);
  const index = profiles.indexOf(state.profile);
  const common = { ...state, recent, lastLevel: evidence.level, sinceIncrease };
  // Increase and relief are decisions about future attempts. Never repeatedly count
  // the same result to push two profile changes through the same window.
  if (outcome === 'struggle' && index > 0 && recent.slice(-3).filter(item => item === 'struggle').length >= 2)
    return { ...common, profile: profiles[index - 1], recent: [] };
  if (outcome === 'confident' && index < 2 && sinceIncrease >= 3 && recent.filter(item => item === 'confident').length >= 3)
    return { ...common, profile: profiles[index + 1], sinceIncrease: 0, recent: [] };
  return common;
}

export function profileForFutureAttempt(state: CampaignDirectorState, level: number, consecutiveLosses: number): CampaignDifficultyProfile {
  if (protectedCampaignLesson(level)) return 'standard';
  return consecutiveLosses >= 2 ? 'support' : state.profile;
}
