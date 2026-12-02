import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const dir = process.argv[2];
const replay = JSON.parse(readFileSync(dir + '/replay.json', 'utf8'));
const captured = readFileSync(dir + '/analytics-logcat.jsonl', 'utf8').split('\n')
  .filter(line => line.startsWith('{')).map(line => JSON.parse(line));
const rows = captured.filter(row => row.event === 'engagement_event' && row.params.feature === 'reminder');
for (const required of [
  { action: 'prompt_shown' }, { action: 'accepted' }, { action: 'declined' },
  { action: 'permission', result: 'granted' }, { action: 'permission', result: 'denied' },
  { action: 'schedule', result: 'not_scheduled' },
  { action: 'notification_open' },
]) {
  assert(rows.some(row => Object.entries(required).every(([key, value]) => row.params[key] === value)),
    'Missing native reminder telemetry ' + JSON.stringify(required));
}
const scenario = JSON.parse(readFileSync(dir + '/events.json', 'utf8'));
const due = scenario.find(row => row.stage === 'automatic-alarm-at-local-19')?.due;
assert(Number.isSafeInteger(due) && due > 0, 'No actual Android alarm scheduled for the default time');
assert(scenario.some(row => row.stage === 'actual-notification-tap' && row.notificationConsumed), 'No actual notification opened');
assert(rows.some(row => row.params.action === 'schedule' && ['scheduled', 'already_scheduled'].includes(row.params.result)),
  'No successful reminder scheduling observation');
assert(rows.every(row => row.params.schema === 2 && row.params.channel === 'rc' && row.params.build.endsWith('+' + replay.candidate.code)));
const statuses = [...new Set(rows.map(row => row.status))];
writeFileSync(dir + '/reminder-analytics-summary.json', JSON.stringify({
  commit: replay.candidate.commit, sha256: replay.candidate.checksum, automaticAlarmDue: due, statuses,
  events: rows.map(row => ({ action: row.params.action, result: row.params.result, status: row.status })),
}, null, 2) + '\n');
