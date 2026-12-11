import { campaign1000Enabled } from '../config/campaign-extension';
import { M1 } from '../config/economy';
import { CAMPAIGN_CURRICULUM } from '../domain/campaign-curriculum';
import { profileForFutureAttempt, startCampaignDirector } from '../domain/campaign-director';
import type { CampaignDifficultyProfile } from '../domain/campaign-reserve';
import type { Attempt, BoardCommand, CampaignIssuance, Deal, Save } from '../domain/types';
import { recordCoreRotation, rotationCandidates } from './campaign-core-stage1';
import { hitappsGeometry } from './hitapps-r4-bank';
import { EXTENSION_FIRST, EXTENSION_LAST, EXTENSION_PROFILES, extensionId, parseExtensionId, unpackExtension,
  type ExtensionIndexRow, type PackedProof, type PackedShard } from './campaign1000-codec';
import { currentExtensionRevision, editorialCards, editorialPopulation } from './campaign1000-editorial';
import rawReplacement from './campaign1000-data/l604-reselection.json' with { type: 'json' };
import rawIndex from './campaign1000-data/level-index.json' with { type: 'json' };

// The existing synchronous Deal resolver is retained. Raw packed strings are in the
// bundle, but only two neighboring shard dictionaries and four decoded levels are retained.
// Node/Playwright load the historical fixture modules outside Vite. Only an
// enabled extension requires Vite's eager raw imports; it must fail closed.
const shards: Record<string, string> = campaign1000Enabled
  ? import.meta.glob<string>('./campaign1000-data/*-*.txt', { eager: true, query: '?raw', import: 'default' })
  : {};
if (campaign1000Enabled && Object.keys(shards).length !== 40) throw Error('Incomplete extension shard bank');
const index = rawIndex as ExtensionIndexRow[];
const cache = new Map<number, PackedShard>();
const levels = new Map<number, { archive: ExtensionEntry[]; editorial?: ExtensionEntry[]; current?: ExtensionEntry[] }>();
type ExtensionEntry = ReturnType<typeof unpackExtension> & { geometry: string; geometryId: string };
const replacement = rawReplacement as unknown as {
  level: number; retiredSeed: number; donorSeed: number; seed: number; cost: number;
  tableau: number[][]; stock: number[]; path: BoardCommand[];
  populationHash: string; structuralHash: string; geometryHash: string; proofs: PackedProof[];
};
function reselect604(editorial: ExtensionEntry[]): ExtensionEntry[] {
  const p = replacement;
  const donor = editorial.find(e => e.seed === p.donorSeed && e.profile === 'standard');
  if (!donor || p.level !== 604 || p.seed === p.retiredSeed || editorial.some(e => e.seed === p.seed) ||
      donor.populationHash !== p.populationHash || p.path.length !== p.cost || p.proofs.length !== 3 ||
      p.tableau.map(x => x.length).join(',') !== '6,7,8,9,10' || p.stock.length !== 80)
    throw Error('Invalid frozen L604 replacement');
  const ids = Object.keys(donor.deal.cards);
  const positions = [...p.tableau.flat(), ...p.stock];
  if (ids.length !== 120 || positions.length !== 120 || new Set(positions).size !== 120 ||
      positions.some(i => !Number.isInteger(i) || i < 0 || i >= ids.length))
    throw Error('Invalid L604 population');
  const tableau = p.tableau.map(pile => pile.map(i => ids[i]));
  return editorial.map(entry => {
    if (entry.seed !== p.retiredSeed) return entry;
    const proof = p.proofs[EXTENSION_PROFILES.indexOf(entry.profile)];
    if (proof[0] !== p.cost + proof[1]) throw Error('Invalid L604 reserve');
    const deal: Deal = { ...entry.deal, id: extensionId(604,p.seed,entry.profile,'r2'), version: entry.deal.version + 1,
      initial: { ...donor.deal.initial, tableau, stock: p.stock.map(i=>ids[i]),
        faceUp: tableau.map(pile=>pile.at(-1)!), movesLeft: proof[0] },
      winningPath: p.path, plannedReserve: proof[1] };
    return { ...entry, deal, seed: p.seed, sourceId: 'campaign-ha4-604-'+p.seed+'-wave-r1',
      mode: 'wave-interleaved-r1', cost:p.cost, populationHash:p.populationHash,
      structuralHash:p.structuralHash, geometryHash:p.geometryHash, proof,
      standardBudget:p.proofs[1][0], geometry:hitappsGeometry(deal), geometryId:'extension1000-604-'+p.seed };
  });
}
const terms = (slots: number, columns: number) => ({
  curriculum: CAMPAIGN_CURRICULUM as typeof CAMPAIGN_CURRICULUM, shufflePolicy: 'hidden-pool-r1' as const, shuffleCost: 'charge' as const,
  randomJokerPreview: 1 as const, extraHelpers: { version: 1 as const, randomJokerCoins: M1.randomJoker, unlimitedCoins: M1.unlimited, unlimitedMs: 60_000 },
  ...((slots === 3 || slots === 4 || columns === 3 || columns === 4) && { bonusSlots: {
    ...(slots === 3 || slots === 4 ? { foundation: { coins: M1.upperSlot } } : {}),
    ...(columns === 3 || columns === 4 ? { tableau: { coins: M1.lowerSlot } } : {}),
  } }),
});
function getShard(level: number): PackedShard {
  const first = EXTENSION_FIRST + Math.floor((level - EXTENSION_FIRST) / 20) * 20;
  let shard = cache.get(first);
  if (!shard) {
    const raw = shards[`./campaign1000-data/${first}-${first + 19}.txt`];
    if (!raw) throw Error(`Missing certified campaign shard L${first}`);
    shard = JSON.parse(raw) as PackedShard;
    if (shard[1].length !== 20 || shard[1].some((row, i) => row[0] !== first + i || row[4].length !== 3)) throw Error('Invalid campaign shard index');
  }
  cache.delete(first); cache.set(first, shard);
  if (cache.size > 2) cache.delete(cache.keys().next().value!);
  return shard;
}
/** Current admissions default to r2 when text changed. Archive lookup never applies the overlay. */
export function extensionEntries(level: number, archived = false, includeRetired = false): readonly ExtensionEntry[] {
  if (!Number.isInteger(level) || level < EXTENSION_FIRST || level > EXTENSION_LAST) return [];
  let result = levels.get(level);
  if (!result) {
    const shard = getShard(level), packed = shard[1][(level - EXTENSION_FIRST) % 20];
    const archive = packed[4].flatMap(record => EXTENSION_PROFILES.map(profile => {
      const entry = unpackExtension(shard, packed, record, profile);
      const deal: Deal = { ...entry.deal, ...terms(packed[2], entry.deal.initial.tableau.length) };
      return { ...entry, deal, geometry: hitappsGeometry(deal), geometryId: `extension1000-${level}-${entry.seed}` };
    }));
    if (new Set(archive.map(entry => entry.deal.id)).size !== 9) throw Error(`Incomplete extension level ${level}`);
    result = { archive };
  }
  levels.delete(level); levels.set(level, result);
  if (levels.size > 4) levels.delete(levels.keys().next().value!);
  if (archived || currentExtensionRevision(level) === 'r1') return result.archive;
  if (!result.editorial) {
    const [original, revised] = editorialPopulation(level);
    if (result.archive.some(e => e.populationHash !== original)) throw Error('Archive population mismatch L' + level);
    const cards = editorialCards(level, result.archive[0].deal.cards, original);
    result.editorial = result.archive.map(entry => ({
      ...entry, populationHash: revised,
      deal: { ...entry.deal, id: extensionId(level, entry.seed, entry.profile, 'r2'),
        version: entry.deal.version + 1, cards, editorialStatus: 'campaign1000-r2-editorial-review-open' },
    }));
  }
  if (level !== replacement.level) return result.editorial;
  result.current ??= reselect604(result.editorial);
  if (result.current.length !== 9 || new Set(result.current.map(e=>e.deal.id)).size !== 9) throw Error('Invalid L604 admission');
  // Existing r2 saves can restore a retired seed; future issues never select it.
  return includeRetired ? [...result.current, ...result.editorial.filter(e=>e.seed===replacement.retiredSeed)] : result.current;
}
export function findExtensionDeal(id: string) {
  const key = parseExtensionId(id);
  if (!key) return;
  return extensionEntries(key.level, key.revision === 'r1', true).find(entry => entry.deal.id === id)?.deal;
}
// Construct only the menu descriptors at startup, not 7200 Deals. Every field used by
// gameplay resolves to the first real Standard certificate when accessed.
export const extensionCampaign: readonly Deal[] = campaign1000Enabled ? index.map(([level, tier, seed, slots, columns, version, title], i) => {
  if (level !== EXTENSION_FIRST + i) throw Error('Invalid extension level index');
  const revision = currentExtensionRevision(level);
  const id = extensionId(level, seed, 'standard', revision);
  const resolve = () => {
    const d = findExtensionDeal(id); if (!d) throw Error(`Missing base ${id}`); return d;
  };
  return { id, version: version + Number(revision === 'r2'), campaignLevel: level, title, difficultyTier: tier, editorialStatus: 'campaign1000-' + revision + '-editorial-review-open',
    ...terms(slots, columns), campaignProfile: 'standard' as const,
    get cards() { return resolve().cards; }, get initial() { return resolve().initial; },
    get winningPath() { return resolve().winningPath; }, get hitapps() { return resolve().hitapps; },
    get plannedReserve() { return resolve().plannedReserve; },
  };
}) : [];
if (campaign1000Enabled && extensionCampaign.length !== EXTENSION_LAST - EXTENSION_FIRST + 1) throw Error('Incomplete extension campaign');

export function selectExtensionDeal(save: Save, level: number, previous?: Attempt, previousDeal?: Deal): Deal {
  const entries = extensionEntries(level);
  const losses = previousDeal?.campaignLevel === level
    ? (previous?.director?.previousLosses ?? 0) + Number(previous?.director?.exhausted || previous?.board.phase === 'exhausted') : 0;
  const profile: CampaignDifficultyProfile = profileForFutureAttempt(save.campaignDirector ?? startCampaignDirector(), level, losses);
  const matching = entries.filter(entry => entry.profile === profile);
  if (matching.length !== 3) throw Error(`Missing ${profile} extension variants at L${level}`);
  const candidates = rotationCandidates(matching, previous, previousDeal);
  if (profile === 'support') candidates.sort((a, b) => a.cost - b.cost);
  return candidates[0].deal;
}
export function extensionPassport(selected: Deal, target: Deal, profile: string, policy: string, previous?: Attempt): CampaignIssuance | undefined {
  const key = parseExtensionId(selected.id);
  if (!key) return;
  const entry = extensionEntries(key.level, key.revision === 'r1', true).find(row => row.deal.id === selected.id);
  if (!entry) throw Error('Unknown extension certificate');
  const base = parseExtensionId(target.id);
  const baseId = base ? extensionId(base.level, base.seed, base.profile, key.revision) : target.id;
  return { version: 1, profile, policy, baseId, dealId: selected.id, baseBudget: entry.standardBudget,
    effectiveBudget: selected.initial.movesLeft, source: 'certified-seed', equality: 'not-eligible',
    rotation: recordCoreRotation(entry, previous), seed: { value: entry.seed, inputHash: entry.populationHash,
      boardHash: entry.proof[2], routeHash: entry.proof[3] } };
}
