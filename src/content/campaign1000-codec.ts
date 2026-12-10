/** Lossless transport of the research bank. Only the requested 20-level shard is parsed.
 * Keep the field order of the initial state and route: their JSON SHA256 is certified. */
import type { Board, BoardCommand, Card, Deal, DifficultyTier, Location } from '../domain/types';
import type { CampaignDifficultyProfile } from '../domain/campaign-reserve';
export const EXTENSION_FIRST = 201;
export const EXTENSION_LAST = 1000;
export const EXTENSION_VERSION = 'extension1000-r1';
export type ExtensionRevision = 'r1' | 'r2';
export const EXTENSION_PROFILES = ['support', 'standard', 'challenge'] as const;
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_.~!@';
type Metadata = NonNullable<Board['hitapps']>['cards'][string];
export type PackedProof = [budget: number, reserve: number, boardHash: string, routeHash: string, traceHash: string];
export type PackedRecord = [seed: number, sourceId: string, version: number, title: string, editorialStatus: string,
  mode: string, kind: string, feature: string | null, structuralHash: string, geometryHash: string, populationHash: string,
  cost: number, tableau: number[][], stock: number[], metadata: [number, Metadata][], generatedGold: number,
  config: NonNullable<Deal['hitapps']>, route: string, proofs: PackedProof[]];
export type PackedLevel = [level: number, tier: DifficultyTier, slots: number, cards: number[], records: PackedRecord[]];
export type PackedShard = [Card[], PackedLevel[]];
export type ExtensionIndexRow = [level: number, tier: DifficultyTier, seed: number, slots: number, columns: number, version: number, title: string];
export const extensionId = (level: number, seed: number, profile: CampaignDifficultyProfile, revision: ExtensionRevision = 'r1') =>
  `campaign-ha4-${level}-${seed}-extension1000-${revision}-${profile}`;
export function parseExtensionId(id: string) {
  const match = /^campaign-ha4-(\d+)-(\d+)-extension1000-(r1|r2)-(support|standard|challenge)$/.exec(id);
  if (!match) return;
  const level = Number(match[1]), seed = Number(match[2]), revision = match[3] as ExtensionRevision, profile = match[4] as CampaignDifficultyProfile;
  if (!Number.isSafeInteger(level) || level < EXTENSION_FIRST || level > EXTENSION_LAST || !Number.isSafeInteger(seed) || seed < 1 || extensionId(level, seed, profile, revision) !== id) return;
  return { level, seed, profile, revision };
}
export function decodeExtensionRoute(s: string): BoardCommand[] {
  if (s.length % 2) throw Error('Invalid extension route length');
  const result: BoardCommand[] = [];
  for (let i = 0; i < s.length; i += 2) {
    const n = alphabet.indexOf(s[i]), e = alphabet.indexOf(s[i + 1]);
    if (n < 0 || e < 0 || e > 18 || (n >= 66 && e !== 0)) throw Error('Invalid extension route opcode');
    if (n >= 66) { result.push({ type: n === 66 ? 'draw' : 'recycle' }); continue; }
    const a = Math.floor(n / 11), b = n % 11;
    const from: Location = a === 5 ? { kind: 'waste', index: 0 } : { kind: 'tableau', index: a };
    const to: Location = b < 5 ? { kind: 'foundation', index: b } : b === 10 ? { kind: 'waste', index: 0 } : { kind: 'tableau', index: b - 5 };
    const scissors = (['cut', 'discard', 'unbind'] as const)[e - 16];
    result.push({ type: 'transfer', from, to, ...(e >= 16 ? { scissors } : e ? { root: e - 1 } : {}) });
  }
  return result;
}
export function unpackExtension(shard: PackedShard, level: PackedLevel, record: PackedRecord, profile: CampaignDifficultyProfile) {
  const [number, tier, slots, refs] = level;
  const [seed, sourceId, version, title, , mode, kind, feature, structuralHash, geometryHash, populationHash, cost,
    tb, stock, overrides, generatedGold, hitapps, route, proofs] = record;
  const proof = proofs[EXTENSION_PROFILES.indexOf(profile)];
  if (!proof || proof[0] !== cost + proof[1]) throw Error('Missing certified extension budget');
  const cards = Object.fromEntries(refs.map(i => [shard[0][i].id, shard[0][i]]));
  const ids = Object.keys(cards);
  const metadata: Record<string, Metadata> = Object.fromEntries(ids.map(id => [id, {
    kind: cards[id].leader ? 0 : 1, order: 0, puzzle: 0, bound: 0, scissors: false, ice: 0, changedAt: 0, changed: 0,
  } as Metadata]));
  for (const [i, value] of overrides) metadata[ids[i]] = value;
  const tableau = tb.map(pile => pile.map(i => ids[i]));
  const initial: Board = { rulesVersion: 4, phase: 'playing', tableau, stock: stock.map(i => ids[i]), waste: [], collected: [],
    foundations: Array.from({ length: slots }, () => []), faceUp: tableau.map(pile => pile.at(-1)!), movesLeft: proof[0],
    hitapps: { move: 0, cards: metadata, spent: [], generatedGold } };
  const deal: Deal = { id: extensionId(number, seed, profile), version: version + 1, campaignLevel: number, title,
    difficultyTier: tier, editorialStatus: 'campaign1000-r1-editorial-review-open', cards, initial,
    winningPath: decodeExtensionRoute(route), hitapps, plannedReserve: proof[1], campaignProfile: profile };
  return { deal, profile, proof, sourceId, seed, mode, kind, feature, structuralHash, geometryHash, populationHash, cost,
    standardBudget: proofs[1][0] };
}
