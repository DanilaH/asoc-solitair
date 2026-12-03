import art from '../../config/collection-v1.json' with { type: 'json' };
import { campaignId, completedLevels } from '../progression';
import type { Deal, Save } from '../types';
import { settledFirstWin } from './ledger';

export const COLLECTION_LEVEL = 10;
export const COLLECTION_LIMIT = 200;
export const COLLECTION_PRICES = [1, 1, 2, 2, 3, 3] as const;
export const COLLECTION_ALBUMS = art.albums;
export const COLLECTION_FINAL = art.final;
export const COLLECTION_PICTURES = art.albums.flatMap(album => album.pictures);

const ALL_PARTS = (1 << COLLECTION_PRICES.length) - 1;
const CAMPAIGN_CLEAR_IDS = Array.from({ length: COLLECTION_LIMIT }, (_, i) => campaignId(i + 1));
const canonicalIds = new Set(CAMPAIGN_CLEAR_IDS);

interface CollectionProgress {
  wins: string[];
  parts: Record<string, number>;
  pictures: string[];
  albums: string[];
}
interface CampaignCollection extends CollectionProgress {
  version: 1;
  legacy: number;
  lastWinAttempt?: string;
  final: boolean;
}
interface OccurrenceDefinition {
  id: string;
  version: 1;
  startUtc: number;
  endUtc: number;
  albumIds: string[];
  minLevel: number;
  puzzleGrant: number;
  prices: number[];
  pictureCoins: number;
  albumCoins: number;
  albumHints: number;
}
interface Occurrence extends CollectionProgress {
  definition: OccurrenceDefinition;
}
interface ArchivedOccurrence {
  key: string;
  albumIds: string[];
  // Legacy archives predate accounting. A v1 receipt keeps the terminal balance
  // in its original occurrence, with no exchange or transfer to another wallet.
  puzzles?: { version: 1; earned: number; spent: number };
}
export interface CollectionLedger {
  version: 1;
  campaign?: CampaignCollection;
  occurrences: Occurrence[];
  archived: ArchivedOccurrence[];
}

const emptyProgress = (): CollectionProgress => ({ wins: [], parts: {}, pictures: [], albums: [] });
const emptyLedger = (): CollectionLedger => ({ version: 1, occurrences: [], archived: [] });
const integer = (value: number, maximum = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(value) && value >= 0 && value <= maximum;
const token = (value: unknown) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,72}$/.test(value);
const unique = <T>(array: T[]) => new Set(array).size === array.length;
const selectedAlbums = (ids: string[]) => ids.map(id => COLLECTION_ALBUMS.find(item => item.id === id)!);
const pictureCount = (ids: string[]) => selectedAlbums(ids).reduce((count, album) => count + album.pictures.length, 0);
const allAlbumIds = COLLECTION_ALBUMS.map(album => album.id);
const occurrenceKey = (d: OccurrenceDefinition) => `${d.id}:${d.version}:${d.startUtc}`;
const campaignPolicy = { prices: COLLECTION_PRICES, puzzleGrant: 2, pictureCoins: 100, albumCoins: 200, albumHints: 1 };

function ledger(save: Save) {
  const events = save.events ??= { schema: 1, clocks: {}, events: [] };
  return events.collections ??= emptyLedger();
}

function oldWins(save: Save) {
  const existing = new Set(save.platform?.completedCampaign);
  return CAMPAIGN_CLEAR_IDS.filter(id => existing.has(id));
}

export function initializeCollection(save: Save): boolean {
  const parts = ledger(save);
  if (parts.campaign) return false;
  const wins = oldWins(save);
  parts.campaign = { ...emptyProgress(), version: 1, legacy: wins.length, wins, final: false };
  return true;
}

function spentPuzzles(progress: CollectionProgress, prices: readonly number[]) {
  return Object.values(progress.parts).reduce((sum, mask) =>
    sum + prices.reduce((amount, price, i) => amount + (mask & 1 << i ? price : 0), 0), 0);
}
function puzzleBalance(progress: CollectionProgress, grant: number, prices: readonly number[]) {
  return progress.wins.length * grant - spentPuzzles(progress, prices);
}

export function collectionBalance(save: Save) {
  const current = save.events?.collections?.campaign;
  return current ? puzzleBalance(current, 2, COLLECTION_PRICES) : 0;
}

export const collectionVisible = (save: Save) => completedLevels(save) >= COLLECTION_LEVEL - 1;

export function recordCollectionWin(before: Save, after: Save, deal: Deal) {
  const win = settledFirstWin(before, after, deal);
  if (win?.mode !== 'campaign' || !win.campaignLevel || win.campaignLevel > COLLECTION_LIMIT) return false;
  if (!after.events?.collections?.campaign) {
    const present = ledger(after);
    const wins = oldWins(before);
    present.campaign = { ...emptyProgress(), version: 1, legacy: wins.length, wins, final: false };
  }
  const state = after.events!.collections!.campaign!;
  const id = campaignId(win.campaignLevel);
  if (state.wins.includes(id)) return false;
  state.wins.push(id);
  state.lastWinAttempt = after.attempt.id;
  return true;
}

function currentWork(progress: CollectionProgress, albumIds: string[]) {
  const album = selectedAlbums(albumIds).find(item => !progress.albums.includes(item.id));
  const picture = album?.pictures.find(item => !progress.pictures.includes(item.id));
  const mask = picture ? (progress.parts[picture.id] ?? 0) : 0;
  return { album, picture, mask };
}
function canFinish(save: Save, state: CampaignCollection) {
  return state.albums.length === COLLECTION_ALBUMS.length && state.wins.includes(campaignId(COLLECTION_LIMIT)) &&
    save.platform?.completedCampaign.includes(campaignId(COLLECTION_LIMIT));
}

export function collectionView(save: Save) {
  const state = save.events?.collections?.campaign;
  const view = currentWork(state ?? emptyProgress(), allAlbumIds);
  const balance = collectionBalance(save);
  const complete = view.mask === ALL_PARTS;
  const visible = collectionVisible(save);
  const readyToSpend = Boolean(visible && view.picture && COLLECTION_PRICES.some((price, index) => !(view.mask & (1 << index)) && price <= balance));
  const nextPrice = Math.min(...COLLECTION_PRICES.filter((_, index) => !(view.mask & (1 << index))));
  const remainingWins = COLLECTION_LIMIT - (state?.wins.length ?? 0);
  const additionalWins = Math.max(0, Math.ceil((nextPrice - balance) / 2));
  const finalReady = Boolean(state && !state.final && canFinish(save, state));
  let claim: Exclude<CollectionSelection, { kind: 'fragment' }> | undefined;
  if (state && visible) {
    if (view.picture && complete && integer(save.profile.coins + campaignPolicy.pictureCoins))
      claim = { kind: 'picture', id: view.picture.id };
    if (view.album && !view.picture && integer(save.profile.coins + campaignPolicy.albumCoins) &&
      integer(save.profile.hints + campaignPolicy.albumHints)) claim = { kind: 'album', id: view.album.id };
    if (finalReady) claim = { kind: 'final', id: COLLECTION_FINAL.id };
  }
  return { ...view, balance, complete, readyToSpend, additionalWins: additionalWins <= remainingWins ? additionalWins : undefined,
    finalReady, claim, state };
}

export type CollectionSelection = { kind: 'fragment'; id: string; part: number } | { kind: 'picture' | 'album'; id: string } | { kind: 'final'; id: string };
type CollectionPolicy = Pick<OccurrenceDefinition, 'prices' | 'puzzleGrant' | 'pictureCoins' | 'albumCoins' | 'albumHints'> | typeof campaignPolicy;
function settle(save: Save, progress: CollectionProgress, albumIds: string[], policy: CollectionPolicy, action: Exclude<CollectionSelection, { kind: 'final' }>) {
  const { album, picture, mask } = currentWork(progress, albumIds);
  if (action.kind === 'fragment') {
    const cost = policy.prices[action.part];
    if (!picture || action.id !== picture.id || !integer(action.part, COLLECTION_PRICES.length - 1) || !cost ||
      mask & 1 << action.part || puzzleBalance(progress, policy.puzzleGrant, policy.prices) < cost) return false;
    progress.parts[action.id] = mask | 1 << action.part;
    return true;
  }
  if (action.kind === 'picture') {
    if (picture?.id !== action.id || mask !== ALL_PARTS || !integer(save.profile.coins + policy.pictureCoins)) return false;
    save.profile.coins += policy.pictureCoins;
    progress.pictures.push(action.id);
    return true;
  }
  if (action.kind !== 'album' || album?.id !== action.id || picture || !integer(save.profile.coins + policy.albumCoins) ||
    !integer(save.profile.hints + policy.albumHints)) return false;
  save.profile.coins += policy.albumCoins;
  save.profile.hints += policy.albumHints;
  progress.albums.push(action.id);
  return true;
}

export function settleCollection(save: Save, action: CollectionSelection) {
  const state = save.events?.collections?.campaign;
  if (!state || !collectionVisible(save)) return false;
  if (action.kind !== 'final') return settle(save, state, allAlbumIds, campaignPolicy, action);
  if (action.id !== COLLECTION_FINAL.id || state.final || !canFinish(save, state)) return false;
  state.final = true;
  return true;
}

function validOccurrenceDefinition(definition: OccurrenceDefinition) {
  return Boolean(definition && definition.version === 1 && token(definition.id) &&
    integer(definition.startUtc, 8.64e15) && integer(definition.endUtc, 8.64e15) && definition.startUtc < definition.endUtc &&
    Array.isArray(definition.albumIds) && definition.albumIds.length && unique(definition.albumIds) &&
    definition.albumIds.every(id => allAlbumIds.includes(id)) && integer(definition.minLevel, COLLECTION_LIMIT) &&
    definition.minLevel > 0 && integer(definition.puzzleGrant, 10) && definition.puzzleGrant > 0 &&
    Array.isArray(definition.prices) && definition.prices.length === COLLECTION_PRICES.length &&
    definition.prices.every(price => integer(price, 10) && price > 0) &&
    integer(definition.pictureCoins, 10_000) && integer(definition.albumCoins, 10_000) && integer(definition.albumHints, 100));
}

function validProgress(progress: CollectionProgress, ids: string[], policy: CollectionPolicy) {
  if (!Array.isArray(progress.wins) || !unique(progress.wins) || !progress.wins.every(id => canonicalIds.has(id)) ||
    !progress.parts || typeof progress.parts !== 'object' || Array.isArray(progress.parts) ||
    !Array.isArray(progress.pictures) || !Array.isArray(progress.albums)) return false;
  const pictures = selectedAlbums(ids).flatMap(album => album.pictures);
  const next = currentWork(progress, ids).picture;
  return progress.pictures.every((id, index) => id === pictures[index]?.id && progress.parts[id] === ALL_PARTS)
    && progress.albums.every((id, index) => id === ids[index] && selectedAlbums([id])[0].pictures.every(p => progress.pictures.includes(p.id)))
    && Object.entries(progress.parts).every(([id, mask]) =>
       integer(mask, ALL_PARTS) && mask > 0 && (progress.pictures.includes(id) || next?.id === id))
    && puzzleBalance(progress, policy.puzzleGrant, policy.prices) >= 0;
}

export function validCollectionLedger(value: CollectionLedger, save: Save) {
  if (!value || value.version !== 1 || !Array.isArray(value.occurrences) || !Array.isArray(value.archived)) return false;
  const state = value.campaign;
  if (state && (state.version !== 1 || !validProgress(state, allAlbumIds, campaignPolicy) ||
    !integer(state.legacy, state.wins.length) || state.wins.some(id => !save.platform?.completedCampaign.includes(id)) ||
    !(state.lastWinAttempt === undefined || token(state.lastWinAttempt)) || typeof state.final !== 'boolean' || state.final && !canFinish(save, state))) return false;
  if (value.occurrences.length > 24 || value.archived.length > 128) return false;
  const cleared = new Set(oldWins(save));
  if (!value.occurrences.every(row => row && validOccurrenceDefinition(row.definition) &&
    validProgress(row, row.definition.albumIds, row.definition) &&
    row.wins.every(id => cleared.has(id) && CAMPAIGN_CLEAR_IDS.indexOf(id) + 1 >= row.definition.minLevel))) return false;
  if (!value.archived.every(row => row && typeof row.key === 'string' &&
    /^[a-zA-Z0-9_-]{1,72}:1:\d{1,16}$/.test(row.key) && Array.isArray(row.albumIds) &&
    row.albumIds.length > 0 && unique(row.albumIds) && row.albumIds.every(id => allAlbumIds.includes(id)) &&
    (row.puzzles === undefined || row.puzzles && row.puzzles.version === 1 &&
      integer(row.puzzles.earned, COLLECTION_LIMIT * 10) && integer(row.puzzles.spent, row.puzzles.earned) &&
      row.puzzles.spent >= pictureCount(row.albumIds) * COLLECTION_PRICES.length))) return false;
  return unique([...value.occurrences.map(row => occurrenceKey(row.definition)), ...value.archived.map(row => row.key)]);
}

/** Only issued definitions supplied by the caller can open an occurrence. The release passes no dated definitions. */
export function observeCollectionOccurrences(save: Save, definitions: readonly OccurrenceDefinition[], now: number) {
  observeOccurrences(save, definitions, now, save);
}

function observeOccurrences(save: Save, definitions: readonly OccurrenceDefinition[], now: number, beforeWin: Save) {
  if (!integer(now, 8.64e15)) return;
  const state = ledger(save);
  const clocks = save.events!.clocks;
  if (now < (clocks.local ?? 0)) return;
  clocks.local = now;
  state.occurrences = state.occurrences.filter(row => {
    if (now < row.definition.endUtc) return true;
    if (!row.wins.length) return false;
    if (row.albums.length !== row.definition.albumIds.length || state.archived.length >= 128) return true;
    state.archived.push({ key: occurrenceKey(row.definition), albumIds: [...row.albums],
      puzzles: { version: 1, earned: row.wins.length * row.definition.puzzleGrant, spent: spentPuzzles(row, row.definition.prices) } });
    return false;
  });
  const cleared = new Set(oldWins(beforeWin));
  for (const definition of definitions) {
    if (!validOccurrenceDefinition(definition) || now < definition.startUtc || now >= definition.endUtc ||
      state.occurrences.length >= 24 || rowExists(state, occurrenceKey(definition))) continue;
    const possible = CAMPAIGN_CLEAR_IDS.slice(definition.minLevel - 1).filter(id => !cleared.has(id)).length;
    const cost = pictureCount(definition.albumIds) * definition.prices.reduce((a, b) => a + b, 0);
    if (possible * definition.puzzleGrant < cost) continue;
    state.occurrences.push({ ...emptyProgress(), definition: structuredClone(definition) });
  }
}

function rowExists(state: CollectionLedger, key: string) {
  return state.occurrences.some(row => occurrenceKey(row.definition) === key) || state.archived.some(row => row.key === key);
}

export function recordCollectionOccurrenceWin(before: Save, after: Save, deal: Deal, definitions: readonly OccurrenceDefinition[], now: number) {
  const win = settledFirstWin(before, after, deal);
  if (!win?.campaignLevel || win.campaignLevel > COLLECTION_LIMIT || !integer(now, 8.64e15)) return;
  observeOccurrences(after, definitions, now, before);
  if (now < (after.events!.clocks.local ?? 0)) return;
  for (const row of after.events!.collections!.occurrences) {
    const { definition } = row;
    const id = campaignId(win.campaignLevel);
    if (now >= definition.startUtc && now < definition.endUtc && win.campaignLevel >= definition.minLevel &&
      definitions.some(active => validOccurrenceDefinition(active) && occurrenceKey(active) === occurrenceKey(definition)) &&
      !row.wins.includes(id)) row.wins.push(id);
  }
}

export function settleCollectionOccurrence(save: Save, key: string, action: Exclude<CollectionSelection, { kind: 'final' }>) {
  const row = save.events?.collections?.occurrences.find(item => occurrenceKey(item.definition) === key);
  return Boolean(row && settle(save, row, row.definition.albumIds, row.definition, action));
}
