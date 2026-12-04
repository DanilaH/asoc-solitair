import { expect, it } from 'vitest';
import { profileForFutureAttempt, startCampaignDirector, updateCampaignDirector, type CampaignFinishEvidence } from '../../src/domain/campaign-director';

const finish = (level: number, patch: Partial<CampaignFinishEvidence> = {}): CampaignFinishEvidence => ({
  level, firstClear: true, mode: 'campaign', tier: 'normal', guided: false,
  actualLosses: 0, appliedContinue: false, appliedHelpers: 0, plannedReserve: 10, remainingMoves: 5, ...patch,
});

it('promotes only after three independent eligible first clears and protects late lessons', () => {
  const initial = startCampaignDirector();
  const first = updateCampaignDirector(initial, finish(9));
  expect(updateCampaignDirector(first, finish(9))).toBe(first);
  expect(updateCampaignDirector(first, finish(11, { mode: 'daily' }))).toBe(first);
  expect(updateCampaignDirector(first, finish(12, { firstClear: false }))).toBe(first);
  expect(updateCampaignDirector(first, finish(12, { guided: true }))).toBe(first);
  expect(updateCampaignDirector(first, finish(80))).toBe(first);
  const second = updateCampaignDirector(first, finish(10));
  expect(second.profile).toBe('standard');
  const third = updateCampaignDirector(second, finish(11));
  expect(third).toMatchObject({ profile: 'challenge', sinceIncrease: 0 });
  expect(profileForFutureAttempt(third, 80, 4)).toBe('standard');
  expect(profileForFutureAttempt(third, 12, 0)).toBe('challenge');
});

it('offers support on the second true loss and distinguishes minor aid from repeated aid', () => {
  const initial = startCampaignDirector();
  expect(profileForFutureAttempt(initial, 9, 1)).toBe('standard');
  expect(profileForFutureAttempt(initial, 9, 2)).toBe('support');
  const neutral = updateCampaignDirector(initial, finish(9, { appliedHelpers: 1 }));
  expect(neutral.recent).toEqual(['neutral']);
  const assisted = updateCampaignDirector(neutral, finish(11, { appliedContinue: true }));
  expect(assisted.profile).toBe('standard');
  const supported = updateCampaignDirector(assisted, finish(12, { appliedHelpers: 2 }));
  expect(supported.profile).toBe('support');
  expect(supported.recent).toEqual([]);
});

it('does not carry the same good streak over two promotions or confuse the last move with failure', () => {
  let state = startCampaignDirector();
  for (const level of [9, 10]) state = updateCampaignDirector(state, finish(level, { actualLosses: 1 }));
  expect(state.profile).toBe('support');
  for (const level of [11, 12, 14]) state = updateCampaignDirector(state, finish(level, { tier: 'hard', remainingMoves: 0 }));
  expect(state.profile).toBe('standard');
  state = updateCampaignDirector(state, finish(15));
  expect(state.profile).toBe('standard');
  expect(state.sinceIncrease).toBe(1);
});
