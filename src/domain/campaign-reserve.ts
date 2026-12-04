import type { DifficultyTier } from './types';

export type CampaignDifficultyProfile = 'support' | 'standard' | 'challenge';

const reserveByTier = {
  normal: { fraction: 0.10, min: 8, max: 16, challengeFloor: 3 },
  hard: { fraction: 0.06, min: 4, max: 9, challengeFloor: 1 },
  superhard: { fraction: 0.02, min: 1, max: 4, challengeFloor: 0 },
} as const;

function bounded(value: number, low: number, high: number) {
  return Math.min(high, Math.max(low, Math.round(value)));
}

/** Starting candidate for new authoring only. Cost comes from an independently replayed route. */
export function campaignReserve(cost: number, tier: DifficultyTier, profile: CampaignDifficultyProfile) {
  const limits = reserveByTier[tier];
  const standard = bounded(cost * limits.fraction, limits.min, limits.max);
  if (profile === 'support') return standard + bounded(cost * 0.05, 4, 12);
  if (profile === 'challenge') return Math.max(limits.challengeFloor, Math.round(standard * 0.6));
  return standard;
}
