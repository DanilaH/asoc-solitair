import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeNotification, shadeNotification } from '../../tools/qa/notification-records.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const row = (name, id) => `    NotificationRecord(0x444: pkg=${name} user=UserHandle{0} id=${id} tag=null)`;
const dump = (visible, queued = []) => 'Current Notification Manager state:\n\n  Notification List:\n' +
  visible.join('\n') + '\n  Enqueued Notification List:\n' + queued.join('\n');

test('Android XML emoji and entities match only the exact app title inside the shade row', () => {
  const label = 'Ассоциации · L1 RC';
  const row = (app, text, mode) => '<node resource-id="com.android.systemui:id/expandableNotificationRow">' +
    `<node text="${app}" resource-id="android:id/app_name_text"/>` +
    `<node text="${text}" resource-id="android:id/title"/>` +
    `<node content-desc="${mode}" resource-id="android:id/expand_button"/>` +
    '<node resource-id="android:id/right_icon"/><node resource-id="android:id/big_picture"/></node>';
  const titles = ['🎁 Подарок & отмена'];
  const anotherApp = row('Другие','&#x1f381; Подарок &amp; отмена','Expand');
  assert.equal(shadeNotification(anotherApp,label,titles), undefined);
  const found = shadeNotification(anotherApp + row(label,'&#127873; Подарок &amp; отмена','Collapse'),label,titles);
  assert.equal(found.label,titles[0]);
  assert.equal(found.mode,'Collapse');
  assert(found.largeIcon && found.bigPicture);
  const compact = row('', '&#127873; Подарок &amp; отмена','Expand');
  assert.equal(shadeNotification(compact,label,titles), undefined);
  assert.equal(shadeNotification(compact,label,titles,titles[0])?.mode, 'Expand');
  assert.equal(shadeNotification(compact + compact,label,titles,titles[0]), undefined);
});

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
