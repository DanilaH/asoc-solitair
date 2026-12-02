import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const dir = process.argv[2] ?? '.recording/issue255/issue261-opening';
const buildCode = process.env.ASOC_ANALYTICS_BUILD_CODE ?? '75';
const delivery = JSON.parse(readFileSync(dir + '/analytics-delivery.json', 'utf8'));
const rows = readFileSync(dir + '/analytics-logcat.txt', 'utf8').split('\n').flatMap(line => {
  const record = line.match(/SolitaireAnalytics(?:\(\s*\d+\))?\s*:\s*(\{.*\})$/)?.[1];
  return record ? [JSON.parse(record)] : [];
});
assert(rows.length > 0, 'No native schema-2 captures');
assert(rows.every(row => row.params.schema === 2 && row.params.channel === 'rc' &&
  row.params.build.endsWith('+' + buildCode) && row.event !== 'ad_impression_revenue'));
const active = ['session_start', 'deal_issued', 'level_presented', 'level_start', 'tutorial_step',
  'level_win', 'feature_unlocked', 'resource_changed', 'ad_offer', 'ad_funnel'];
for (const event of active) assert(rows.some(row => row.event === event), 'Missing product event ' + event);
const offers = rows.filter(row => row.event === 'ad_offer');
const grant = rows.find(row => row.event === 'ad_funnel' && row.params.phase === 'grant');
assert(grant?.params.receiptId && grant.params.opportunity !== 'unknown', 'No committed native earned receipt correlation');
for (const phase of ['shown', 'clicked', 'requested'])
  assert(offers.some(row => row.params.opportunity === grant.params.opportunity && row.params.phase === phase),
    'Missing visible ad offer phase ' + phase);
assert(rows.some(row => row.event === 'resource_changed' && row.params.transactionId === grant.params.receiptId),
  'No canonical resource change for the committed rewarded grant');
assert(rows.some(row => row.event === 'ad_funnel' && row.params.opportunity === grant.params.opportunity && row.params.phase === 'earned'),
  'The actual SDK earned callback is missing');
assert.equal(delivery.dropped, 0);
if (!delivery.transport.configured) {
  assert(delivery.pending.length > 0);
  assert(delivery.rows.every(row => row.result.accepted === false && row.result.reason === 'disabled'));
  assert(rows.every(row => row.status === 'disabled'));
} else {
  assert(rows.some(row => row.status === 'reported' && row.id));
}
writeFileSync(dir + '/analytics-summary.json', JSON.stringify({
  status: delivery.transport.configured ? 'LOCAL_SDK_ACCEPTED' : 'BLOCKED_CONFIGURATION',
  cloudDelivery: 'UNVERIFIED', pending: delivery.pending.length, dropped: delivery.dropped,
  rowCount: rows.length, events: [...new Set(rows.map(row => row.event))].sort(),
}, null, 2) + '\n');
