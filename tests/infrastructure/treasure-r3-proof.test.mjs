import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  TREASURE_CONFIGS, TREASURE_EPOCH, TREASURE_WEEK_MS, claimTreasure, discardUnfulfilledTreasureRequest,
  observeTreasure, requestTreasureAd, settleEarnedTreasureAd, treasureAction, treasureWindow, validTreasureConfig,
} from '../../src/domain/events/treasure.ts';

const empty = { archive: [] };
const face = { coins: 1, hints: 300, undos: 200, jokers: 800 };
const expected = [
  { supply: { coins: 1450, undos: 1 }, stages: [50, 500, 950, 1650] },
  { supply: { coins: 475, hints: 1, undos: 1, jokers: 1 }, stages: [25, 450, 850, 1775] },
  { supply: { coins: 950, hints: 2, undos: 1 }, stages: [50, 550, 1050, 1750] },
];

for (const [index, config] of TREASURE_CONFIGS.entries()) {
  test(`${config.id} reaches both chests and pays the approved r3 supply`, () => {
    assert(validTreasureConfig(config));
    const at = TREASURE_EPOCH + index * TREASURE_WEEK_MS;
    let state = observeTreasure(empty, at, at, 15);
    const supply = {}, stages = [], order = [];
    let amount = 0;
    while (true) {
      const action = treasureAction(state.current, at, at);
      if (!action) break;
      order.push(action.origin.item.slice(-2));
      let settlement;
      if (action.kind === 'rewarded') {
        stages.push(amount);
        const receipt = { ...action.origin, opportunity: `view-${stages.length}` };
        state = requestTreasureAd(state, action.origin, receipt.opportunity, at, at);
        assert.equal(treasureAction(state.current, at, at), undefined);
        settlement = settleEarnedTreasureAd(state, receipt);
        assert.equal(settleEarnedTreasureAd(settlement.progress, receipt), undefined);
      } else {
        settlement = claimTreasure(state, action.origin, at, at);
        assert.equal(claimTreasure(settlement.progress, action.origin, at, at), undefined);
      }
      state = settlement.progress;
      for (const [key, count] of Object.entries(settlement.reward)) {
        supply[key] = (supply[key] ?? 0) + count;
        amount += count * face[key];
      }
    }
    stages.push(amount);
    assert.deepEqual(order, ['s1', 's2', 's3', 'g1', 's4', 's5', 's6', 's7', 'g2']);
    assert.deepEqual(stages, expected[index].stages);
    assert.deepEqual(supply, expected[index].supply);
    assert.equal(state.current.progress, 0);
    assert.equal(observeTreasure(state, at + 1, at, 15), state);
  });
}

test('Monday boundaries, canonical unlock, missed weeks and monotonic observation', () => {
  const start = TREASURE_EPOCH;
  assert.equal(treasureWindow(start - 1).config.id, 'mixed');
  assert.equal(treasureWindow(start + TREASURE_WEEK_MS - 1).config.id, 'coins');
  assert.equal(treasureWindow(start + TREASURE_WEEK_MS).config.id, 'helpers');
  assert.equal(observeTreasure(empty, start, start, 14), empty);
  const first = observeTreasure(empty, start, start, 15);
  const later = start + 10 * TREASURE_WEEK_MS;
  const restarted = observeTreasure(first, later, later, 15);
  assert.equal(restarted.current.start, later);
  assert.equal(restarted.current.step, 0);
  assert.deepEqual(restarted.archive, []);
  assert.equal(observeTreasure(restarted, start, later, 15), restarted);
  assert.equal(treasureAction(restarted.current, later, later + 1), undefined);
  assert.equal(treasureAction(first.current, first.current.end, first.current.end), undefined);
});

test('earned gift survives rotation and migrated eligibility, then disappears after one claim', () => {
  const start = TREASURE_EPOCH;
  let state = observeTreasure(empty, start, start, 15);
  state = claimTreasure(state, treasureAction(state.current, start, start).origin, start, start).progress;
  const step2 = treasureAction(state.current, start, start).origin;
  state = requestTreasureAd(state, step2, 'ad', start, start);
  state = settleEarnedTreasureAd(state, { ...step2, opportunity: 'ad' }).progress;
  state = claimTreasure(state, treasureAction(state.current, start, start).origin, start, start).progress;
  const gift = treasureAction(state.current, start, start).origin;
  assert.equal(gift.item, 'coins-g1');
  const later = start + TREASURE_WEEK_MS;
  const expired = observeTreasure(JSON.parse(JSON.stringify(state)), later, later, 14);
  assert.equal(expired.current, undefined);
  assert.deepEqual(expired.archive, [{ kind: 'gift', origin: gift, reward: { coins: 100 } }]);
  const claim = claimTreasure(expired, gift, later, later);
  assert.deepEqual(claim.reward, { coins: 100 });
  assert.deepEqual(claim.progress.archive, []);
  assert.equal(claimTreasure(claim.progress, gift, later, later), undefined);
});

test('late earned receipt pays frozen old step, never advances the new week or replays', () => {
  const start = TREASURE_EPOCH;
  let state = observeTreasure(empty, start, start, 15);
  state = claimTreasure(state, treasureAction(state.current, start, start).origin, start, start).progress;
  const action = treasureAction(state.current, start, start);
  const receipt = { ...action.origin, opportunity: 'late' };
  const pending = requestTreasureAd(state, action.origin, receipt.opportunity, start, start);
  assert.equal(requestTreasureAd(pending, action.origin, 'extra', start, start), pending);
  assert.equal(settleEarnedTreasureAd(pending, { ...receipt, version: 2 }), undefined);
  assert.equal(settleEarnedTreasureAd(pending, { ...receipt, opportunity: 'unrelated' }), undefined);

  const later = start + TREASURE_WEEK_MS;
  const rotated = observeTreasure(JSON.parse(JSON.stringify(pending)), later, later, 15);
  assert.deepEqual(rotated.archive.map(({ kind, request, reward }) => ({ kind, request, reward })),
    [{ kind: 'rewarded', request: receipt, reward: { coins: 300 } }]);
  const expiredFree = { ...action.origin, item: 'coins-s3' };
  assert.equal(claimTreasure(rotated, expiredFree, later, later), undefined);
  const settled = settleEarnedTreasureAd(rotated, receipt);
  assert.deepEqual(settled.reward, { coins: 300 });
  assert.equal(settled.progress.current.step, 0);
  assert.deepEqual(settled.progress.archive, []);
  assert.equal(settleEarnedTreasureAd(settled.progress, receipt), undefined);

  const failed = discardUnfulfilledTreasureRequest(pending, receipt);
  assert.equal(failed.current.step, 1);
  assert.equal(failed.current.progress, 1);
  assert.equal(treasureAction(failed.current, start, start).kind, 'rewarded');
});

test('an archived step that earns a chest leaves only the unclaimed chest right', () => {
  const start = TREASURE_EPOCH;
  const original = observeTreasure(empty, start, start, 15);
  const config = structuredClone(original.current.config);
  config.gifts[0].target = 3;
  config.gifts[1].target = 7;
  assert(validTreasureConfig(config));
  let state = { ...original, current: { ...original.current, config } };
  state = claimTreasure(state, treasureAction(state.current, start, start).origin, start, start).progress;
  const receipt = { ...treasureAction(state.current, start, start).origin, opportunity: 'earns-old-chest' };
  state = requestTreasureAd(state, receipt, receipt.opportunity, start, start);
  const later = start + TREASURE_WEEK_MS;
  const rotated = observeTreasure(state, later, later, 15);
  const settled = settleEarnedTreasureAd(rotated, receipt);
  assert.deepEqual(settled.reward, { coins: 300 });
  const gift = { start, version: config.version, item: 'coins-g1' };
  assert.deepEqual(settled.progress.archive, [{ kind: 'gift', origin: gift, reward: { coins: 100 } }]);
  assert.equal(settleEarnedTreasureAd(settled.progress, receipt), undefined);
  assert.deepEqual(claimTreasure(settled.progress, gift, later, later).progress.archive, []);
});

test('config rejects unreachable chests, unknown resources, duplicates and overflow', () => {
  const original = TREASURE_CONFIGS[0];
  const variants = [
    config => { config.steps[0].reward.coins = 0; },
    config => { config.steps[0].reward.coins = Number.MAX_SAFE_INTEGER; },
    config => { config.steps[0].reward.lives = 1; },
    config => { config.steps[0].reward = { coins: 1, undos: 1, hints: 1, jokers: 1 }; },
    config => { config.steps[0].kind = 'paid'; },
    config => { config.steps[0].id = config.gifts[0].id; },
    config => { config.gifts[0].target = 5; },
    config => { config.gifts[1].target = 10; },
    config => { config.gifts.pop(); },
  ];
  for (const alter of variants) {
    const config = structuredClone(original);
    alter(config);
    assert.equal(validTreasureConfig(config), false);
  }
});
