import { M1 } from '../config/economy';
import { CAMPAIGN_CURRICULUM, campaignFeatureAvailable, type CurriculumRule } from '../domain/campaign-curriculum';
import { profileForFutureAttempt, startCampaignDirector } from '../domain/campaign-director';
import type { CampaignDifficultyProfile } from '../domain/campaign-reserve';
import type { Attempt, CampaignIssuance, Deal, Save } from '../domain/types';
import { recordCoreRotation, rotationCandidates } from './campaign-core-stage1';
import { hitappsGeometry } from './hitapps-r4-bank';
import { issue267Rows } from './issue267-bank/index';

interface Proof {
  budget: number;
  reserve: number;
  routeHash: string;
  traceHash: string;
  boardHash: string;
}

interface SourceRoute {
  seed: number;
  cost: number;
  inputHash: string;
  variants: Partial<Record<CampaignDifficultyProfile, Proof>> & { standard: Proof };
  rule?: CurriculumRule;
  deal: Deal;
}

const byId = new Map<string, typeof entries[number]>();
const byLevel = new Map<number, typeof entries>();
const entries = (issue267Rows as readonly SourceRoute[]).flatMap(row => {
  const level = row.deal.campaignLevel!;
  const geometryId = `hybrid267-${level}-${row.seed}`;
  const geometry = hitappsGeometry(row.deal);
  const available = (feature: Parameters<typeof campaignFeatureAvailable>[0]) => campaignFeatureAvailable(feature, level - 1);
  const foundation = available('foundationSlot') && [3, 4].includes(row.deal.initial.foundations.length);
  const tableau = available('tableauSlot') && [3, 4].includes(row.deal.initial.tableau.length);
  const randomJoker = available('randomJoker');
  return (['standard', 'support', 'challenge'] as const).flatMap(profile => {
    const proof = row.variants[profile];
    if (!proof) return [];
    const deal: Deal = {
      ...row.deal,
      id: `campaign-ha4-${level}-${row.seed}-hybrid267-r1-${profile}`,
      version: row.deal.version + 1,
      curriculum: CAMPAIGN_CURRICULUM,
      editorialStatus: 'issue267-certified-hybrid-r1',
      initial: { ...row.deal.initial, movesLeft: proof.budget },
      plannedReserve: proof.reserve,
      ...(row.variants.support && { campaignProfile: profile }),
      bonusSlots: foundation || tableau ? {
        ...(foundation && { foundation: { coins: M1.upperSlot } }),
        ...(tableau && { tableau: { coins: M1.lowerSlot } }),
      } : undefined,
      ...(available('shuffle') && { shufflePolicy: 'hidden-pool-r1', shuffleCost: 'charge' }),
      ...(randomJoker && { randomJokerPreview: 1 }),
      extraHelpers: {
        version: 1, unlimitedCoins: M1.unlimited, unlimitedMs: 60_000,
        ...(randomJoker && { randomJokerCoins: M1.randomJoker }),
      },
    };
    return { deal, profile, proof, row, geometryId, geometry };
  });
});

for (const entry of entries) {
  if (byId.has(entry.deal.id)) throw Error(`Duplicate authored campaign deal ${entry.deal.id}`);
  byId.set(entry.deal.id, entry);
  const level = entry.deal.campaignLevel!;
  const family = byLevel.get(level) ?? [];
  family.push(entry);
  byLevel.set(level, family);
}

export const issue267AuthoredEntries = () => entries.values();
export const findIssue267AuthoredDeal = (id: string) => byId.get(id)?.deal;

export function selectIssue267AuthoredDeal(save: Save, level: number, previous?: Attempt, previousDeal?: Deal): Deal | undefined {
  const entries = byLevel.get(level);
  if (!entries) return;
  const sameLevel = previousDeal?.campaignLevel === level;
  const failures = sameLevel ? (previous?.director?.previousLosses ?? 0) +
    Number(previous?.director?.exhausted || previous?.board.phase === 'exhausted') : 0;
  const profile = profileForFutureAttempt(save.campaignDirector ?? startCampaignDirector(), level, failures);
  const matching = entries.filter(entry => entry.profile === profile);
  const candidates = rotationCandidates(matching.length ? matching : entries, previous, previousDeal);
  if (profile === 'support') candidates.sort((a, b) => a.row.cost - b.row.cost);
  return candidates[0].deal;
}

export function issue267AuthoredPassport(selected: Deal, target: Deal, profile: string, policy: string,
    previous?: Attempt): CampaignIssuance | undefined {
  const entry = byId.get(selected.id);
  if (!entry) return;
  return {
    version: 1, profile, policy, baseId: target.id, dealId: selected.id,
    baseBudget: entry.row.variants.standard.budget, effectiveBudget: selected.initial.movesLeft,
    source: 'certified-seed', equality: 'not-eligible', rotation: recordCoreRotation(entry, previous),
    seed: { value: entry.row.seed, inputHash: entry.row.inputHash, boardHash: entry.proof.boardHash, routeHash: entry.proof.routeHash },
  };
}
