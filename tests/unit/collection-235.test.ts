import { describe, expect, it } from 'vitest';
import { COLLECTION_ALBUMS, COLLECTION_FINAL, COLLECTION_PICTURES, collectionBalance, collectionView, collectionVisible,
  initializeCollection, observeCollectionOccurrences, recordCollectionOccurrenceWin, recordCollectionWin,
  settleCollection, settleCollectionOccurrence, validCollectionLedger } from '../../src/domain/events/collection';
import { freshAttempt, freshSave } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { campaignDeals, findDeal, selectCampaignDeal } from '../../src/content/campaign';
import { beginDeal } from '../../src/domain/campaign';
import { SaveStore } from '../../src/platform/storage';
import { play, profileAt } from '../fixtures/functional-audit-225';
import type { Deal } from '../../src/domain/types';

function profile(clears: number) {
  const save = freshSave(campaignDeals[0], 'collection-test');
  save.platform = { completedCampaign: Array.from({ length: clears }, (_, i) => campaignId(i + 1)),
    receipts: [], continuedAttempts: [], continueCredits: 0, winsSinceInterstitial: 0, lastFullscreenAt: 0 };
  return save;
}

function clear(level: number) {
  const deal = campaignDeals[level - 1];
  const before = profile(level - 1);
  before.attempt.dealId = deal.id;
  const after = structuredClone(before);
  after.attempt.board.phase = 'won';
  after.attempt.payout = [{ key: 'first-win', label: 'Win', reason: 'win', coins: 25 }];
  after.platform!.completedCampaign.push(campaignId(level));
  return { before, after, deal };
}

const recurring = { id: 'workshop', version: 1 as const, startUtc: 1000, endUtc: 2000, albumIds: ['A01'], minLevel: 1,
  puzzleGrant: 2, prices: [1,1,2,2,3,3], pictureCoins: 12, albumCoins: 24, albumHints: 1 };

describe('issue235 collection', () => {
  it('reaches all 45 original art states, all 198 fragments and exact economy after L200', () => {
    const save = profile(200);
    const original = { ...save.profile };
    expect(initializeCollection(save)).toBe(true);
    expect(initializeCollection(save)).toBe(false);
    expect(collectionBalance(save)).toBe(400);
    expect(new Set([...COLLECTION_PICTURES.map(art => art.id), ...COLLECTION_ALBUMS.map(x => x.grand.id), COLLECTION_FINAL.id]).size).toBe(45);
    expect(settleCollection(save, { kind: 'final', id: COLLECTION_FINAL.id })).toBe(false);
    for (const album of COLLECTION_ALBUMS) {
      expect(collectionView(save).album?.id).toBe(album.id);
      for (const picture of album.pictures) {
        expect(settleCollection(save, { kind: 'picture', id: picture.id })).toBe(false);
        for (let i = 5; i >= 0; i--) {
          expect(settleCollection(save, { kind: 'fragment', id: picture.id, part: i })).toBe(true);
          expect(settleCollection(save, { kind: 'fragment', id: picture.id, part: i })).toBe(false);
        }
        expect(settleCollection(save, { kind: 'picture', id: picture.id })).toBe(true);
        expect(settleCollection(save, { kind: 'picture', id: picture.id })).toBe(false);
      }
      expect(settleCollection(save, { kind: 'album', id: album.id })).toBe(true);
      expect(settleCollection(save, { kind: 'album', id: album.id })).toBe(false);
    }
    expect(collectionBalance(save)).toBe(4);
    expect(settleCollection(save, { kind: 'final', id: COLLECTION_FINAL.id })).toBe(true);
    expect(settleCollection(save, { kind: 'final', id: COLLECTION_FINAL.id })).toBe(false);
    expect(save.profile.coins - original.coins).toBe(5500);
    expect(save.profile.hints - original.hints).toBe(11);
    expect(validCollectionLedger(save.events!.collections!, save)).toBe(true);
  });

  it.each([[0,0,false],[8,16,false],[9,18,true],[100,200,true],[198,396,true],[200,400,true]])(
    'migrates %i canonical wins exactly once', (clears, expected, visible) => {
    const save = profile(clears);
    save.platform!.completedCampaign.push('fake-900', 'campaign-201', 'campaign-001-variant', 'campaign-0', 'campaign-0100');
    if (clears) save.platform!.completedCampaign.push(campaignId(clears));
    const parked = save.parked, profileBefore = structuredClone(save.profile);
    expect(initializeCollection(save)).toBe(true);
    expect(collectionBalance(save)).toBe(expected);
    expect(collectionVisible(save)).toBe(visible);
    expect(save.parked).toEqual(parked);
    expect(save.profile).toEqual(profileBefore);
  });

  it('credits a unique won campaign board, preserving a canonical identity across variants and declining Daily', () => {
    const { before, after, deal } = clear(10);
    expect(recordCollectionWin(before, after, deal)).toBe(true);
    expect(after.events!.collections!.campaign!.legacy).toBe(9);
    expect(collectionBalance(after)).toBe(20);
    expect(recordCollectionWin(before, after, { ...deal, id: 'another-variant' })).toBe(false);
    expect(recordCollectionWin(before, after, deal)).toBe(false);
    expect(recordCollectionWin(after, after, deal)).toBe(false);
    const daily = structuredClone(after);
    daily.attempt.daily = { dayId: '2026-12-02', contentVersion: 2 };
    expect(recordCollectionWin(before, daily, deal)).toBe(false);
    expect(settleCollection(after, { kind: 'fragment', id: 'A11-03', part: 0 })).toBe(false);
  });

  it('keeps L200 mandatory even when all albums can be fully assembled on 198 wins', () => {
    const save = profile(198);
    initializeCollection(save);
    for (const album of COLLECTION_ALBUMS) {
      for (const picture of album.pictures) {
        for (let part = 0; part < 6; part++) expect(settleCollection(save, { kind: 'fragment', id: picture.id, part })).toBe(true);
        expect(settleCollection(save, { kind: 'picture', id: picture.id })).toBe(true);
      }
      expect(settleCollection(save, { kind: 'album', id: album.id })).toBe(true);
    }
    expect(collectionBalance(save)).toBe(0);
    expect(collectionView(save).finalReady).toBe(false);
    expect(settleCollection(save, { kind: 'final', id: COLLECTION_FINAL.id })).toBe(false);
  });

  it('freezes terms and permits earned spend after expiry without rollback or duplicate occurrence', () => {
    const source = structuredClone(recurring);
    const one = clear(1);
    observeCollectionOccurrences(one.after, [source], 1000);
    const row = one.after.events!.collections!.occurrences[0];
    recordCollectionOccurrenceWin(one.before, one.after, one.deal, [source], 1000);
    recordCollectionOccurrenceWin(one.before, one.after, one.deal, [source], 2000);
    recordCollectionOccurrenceWin(one.before, one.after, one.deal, [source], 1999);
    source.prices[0] = 10;
    expect(row.wins).toEqual([campaignId(1)]);
    expect(row.definition.prices[0]).toBe(1);
    expect(settleCollectionOccurrence(one.after, 'workshop:1:1000', { kind: 'fragment', id: 'A01-01', part: 0 })).toBe(true);
    expect(settleCollectionOccurrence(one.after, 'workshop:1:1000', { kind: 'fragment', id: 'A01-01', part: 0 })).toBe(false);
    observeCollectionOccurrences(one.after, [{ ...source, startUtc: 2000, endUtc: 3000 }], 2000);
    expect(one.after.events!.collections!.occurrences).toHaveLength(2);
    const closedCampaign = profile(200);
    observeCollectionOccurrences(closedCampaign, [source], 1000);
    expect(closedCampaign.events!.collections!.occurrences).toHaveLength(0);
  });

  it.each([18, 19])('settles an isolated SaveStore occurrence with exactly %i first wins', async (wins) => {
    const first = 201 - wins;
    const isolatedDeals = new Map<string, Deal>();
    const select = (level: number, save?: ReturnType<typeof profileAt>) => {
      const base = campaignDeals[level - 1];
      if (base) return selectCampaignDeal(save ?? profileAt(base), base, save?.attempt);
      // The default test profile has a shorter campaign. Use a certified
      // board in this private store while the RC tests use the 200-level bank.
      const id = `a235-isolated-${level}`;
      const deal = { ...campaignDeals[0], id, campaignLevel: level };
      isolatedDeals.set(id, deal);
      return deal;
    };
    const firstDeal = select(first);
    const lookup = (id: string) => isolatedDeals.get(id) ?? findDeal(id);
    let raw: string | null = null;
    const disk = { getItem: async () => raw, setItem: async (_key: string, value: string) => { raw = value; },
      removeItem: async () => { raw = null; } };
    const open = async () => {
      const store = new SaveStore(disk, lookup, () => profileAt(firstDeal), 'a235-private-occurrence');
      await store.open();
      return store;
    };
    const def = { ...recurring, minLevel: first };
    const key = 'workshop:1:1000';
    let store = await open();
    for (let level = first; level <= 200; level++) {
      await store.mutate(save => {
        const deal = level === first ? firstDeal : select(level,save);
        if (level !== first) {
          const id = `isolated-${level}`;
          if (isolatedDeals.has(deal.id)) save.attempt = freshAttempt(deal, id);
          else beginDeal(save, deal, id, lookup(save.attempt.dealId));
        }
        const won = play(save, deal, deal.winningPath);
        const configured = level === first ? def : { ...def, puzzleGrant: 1, prices: [10,10,10,10,10,10], albumCoins: 1 };
        recordCollectionOccurrenceWin(save, won, deal, [configured], 1000 + level);
        recordCollectionOccurrenceWin(save, won, deal, [configured], 1000 + level);
        Object.assign(save, won);
      });
      store = await open();
      expect(store.state.events?.collections?.occurrences[0]?.wins).toHaveLength(level - first + 1);
    }
    expect(store.state.events?.collections?.occurrences[0]?.definition).toEqual(def);
    const coins = store.state.profile.coins;
    const hints = store.state.profile.hints;
    const action = { kind: 'fragment', id: 'A01-01', part: 0 } as const;
    expect(await store.mutate(save => settleCollectionOccurrence(save, key, action))).toBe(true);
    await store.mutate(save => observeCollectionOccurrences(save, [], 2000));
    store = await open();
    expect(store.state.events?.collections?.occurrences[0]?.parts).toEqual({ 'A01-01': 1 });
    expect(await store.mutate(save => settleCollectionOccurrence(save, key, action))).toBe(false);
    await store.mutate(save => {
      for (const picture of COLLECTION_ALBUMS[0].pictures) {
        for (let part = picture.id === action.id ? 1 : 0; part < 6; part++)
          expect(settleCollectionOccurrence(save, key, { kind: 'fragment', id: picture.id, part })).toBe(true);
        expect(settleCollectionOccurrence(save, key, { kind: 'picture', id: picture.id })).toBe(true);
        expect(settleCollectionOccurrence(save, key, { kind: 'picture', id: picture.id })).toBe(false);
      }
      expect(settleCollectionOccurrence(save, key, { kind: 'album', id: 'A01' })).toBe(true);
      observeCollectionOccurrences(save, [def], 2001);
    });
    store = await open();
    expect(store.state.profile.coins - coins).toBe(60);
    expect(store.state.profile.hints - hints).toBe(1);
    expect(store.state.events?.collections?.archived).toEqual([
      { key, albumIds: ['A01'], puzzles: { version: 1, earned: wins * 2, spent: 36 } },
    ]);
    await store.mutate(save => observeCollectionOccurrences(save, [def], 1100));
    expect(store.state.events?.clocks.local).toBe(2001);
    expect(store.state.events?.collections?.occurrences).toEqual([]);
    expect(await store.mutate(save => settleCollectionOccurrence(save, key, { kind: 'album', id: 'A01' }))).toBe(false);
  }, 30_000);

  it('bounds active rows and retains earned rights when the archive is full', () => {
    const first = clear(1);
    const definitions = Array.from({ length: 25 }, (_, i) => ({ ...recurring, id: `workshop-${i}` }));
    recordCollectionOccurrenceWin(first.before, first.after, first.deal, definitions.slice(0, 1), 1000);
    const state = first.after.events!.collections!;
    observeCollectionOccurrences(first.after, definitions, 1000);
    expect(state.occurrences).toHaveLength(24);
    const row = state.occurrences[0];
    row.wins = first.after.platform!.completedCampaign = Array.from({ length: 18 }, (_, i) => campaignId(i + 1));
    const key = 'workshop-0:1:1000';
    for (const picture of COLLECTION_ALBUMS[0].pictures) {
      for (let part = 0; part < 6; part++) expect(settleCollectionOccurrence(first.after, key, { kind: 'fragment', id: picture.id, part })).toBe(true);
      expect(settleCollectionOccurrence(first.after, key, { kind: 'picture', id: picture.id })).toBe(true);
    }
    expect(settleCollectionOccurrence(first.after, key, { kind: 'album', id: 'A01' })).toBe(true);
    state.archived = Array.from({ length: 128 }, (_, i) => ({ key: `legacy-${i}:1:1`, albumIds: ['A01'] }));
    observeCollectionOccurrences(first.after, definitions, 2000);
    expect(state.archived).toHaveLength(128);
    expect(state.occurrences).toEqual([row]);
    expect(validCollectionLedger(state, first.after)).toBe(true);
  });
});
