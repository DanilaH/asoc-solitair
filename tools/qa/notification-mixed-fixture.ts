import { strict as assert } from 'node:assert';
import { openDailyBonusRound, revealDailyBonusCard } from '../../src/domain/events/daily-bonus';
import { notificationFacts } from '../../src/domain/notifications/providers';
import { notificationState, recordMeaningfulPlay } from '../../src/domain/notifications/state';
import { treasureFixture } from '../../tests/fixtures/treasure-266';

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
for (const hour of [9, 12, 15, 20, 22]) {
  const save = treasureFixture(), lastPlay = new Date(2026, 9, 31, hour).getTime();
  const state = notificationState(save);
  state.enabled = state.explicitDaily = true;
  state.categories = { daily: true, return: true, rewards: false, timed: false };
  recordMeaningfulPlay(save, lastPlay);
  const bonus = openDailyBonusRound(save, lastPlay, 'mixed-bonus', () => 0);
  assert(bonus);
  for (const index of bonus.slots.flatMap((slot, index) => slot === bonus.slots[0] ? [index] : []))
    revealDailyBonusCard(save, bonus.roundId, index, lastPlay);
  const facts = notificationFacts(save, state, lastPlay);
  assert.equal(facts.filter(fact => fact.priority === 110).length, 31);
  assert.equal(facts.filter(fact => fact.reason === 'bonus.ready').length, 1);
  assert.deepEqual(facts.filter(fact => fact.comeback).map(fact => fact.reason),
    [1, 3, 7, 14, 30].map(day => 'return.d' + day));
  for (const preferred of [25, 38]) {
    console.log(['case', zone, lastPlay, preferred].join('\t'));
    for (const fact of facts) {
      console.log([fact.key, fact.dedup, fact.reason, fact.category, fact.priority, fact.available, fact.expires,
        fact.civilDay ?? '-', !!fact.major, !!fact.repeat, !!fact.comeback].join('\t'));
    }
  }
}
