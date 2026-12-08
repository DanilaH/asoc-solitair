import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeNotification } from '../../tools/qa/notification-records.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const row = (name, id) => `    NotificationRecord(0x444: pkg=${name} user=UserHandle{0} id=${id} tag=null)`;
const dump = (visible, queued = []) => 'Current Notification Manager state:\n\n  Notification List:\n' +
  visible.join('\n') + '\n  Enqueued Notification List:\n' + queued.join('\n');

test('real package and ID match only a posted active Android record', () => {
  const data = dump([row(pkg + '.other', 6800), row(pkg, 16800), row(pkg, 6802), row(pkg, 6801)]);
  assert.equal(activeNotification(data, pkg)?.id, 6802);
  assert.equal(activeNotification(data, pkg, 6801)?.id, 6801);
  assert.equal(activeNotification(data, pkg, 6800), undefined);
});
test('diagnostic enqueues and history cannot stand in for a notification', () => {
  assert.equal(activeNotification(dump([], [row(pkg, 6801)]), pkg), undefined);
  assert.equal(activeNotification(dump([]) + '\n  Notification History:\n' + row(pkg, 6801), pkg), undefined);
  assert.equal(activeNotification(row(pkg, 6801), pkg), undefined);
});
