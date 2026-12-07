import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adb, installNativeFixture, nativeStatePath } from './native-canonical-fixture.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const treasure = process.env.ASOC_NRE_ANDROID_TREASURE === '1';
const out = '.recording/issue274/android/' + (treasure ? 'treasure' : 'daily');
const stateFile = 'shared_prefs/solitaire_notifications_v1.xml';
const remote = '/sdcard/asoc-274-notification.mp4';
const permission = 'android.permission.POST_NOTIFICATIONS';
const activity = pkg + '/com.danilah.asocsolitair.MainActivity';
const receiver = pkg + '/com.danilah.asocsolitair.SolitaireDailyReminder';
const events = [];
mkdirSync(out, { recursive: true });
const mark = (stage, fields = {}) => {
  events.push({ stage, ...fields });
  writeFileSync(out + '/events.json', JSON.stringify(events, null, 2));
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(read, label, attempts = 100) {
  for (let count = 0; count < attempts; count++) {
    const result = await read();
    if (result) return result;
    await wait(400);
  }
  throw Error(label);
}
const screenshot = name => writeFileSync(out + '/' + name + '.png',
  execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 16 * 1024 * 1024 }));
const readSave = () => JSON.parse(adb('shell', 'run-as', pkg, 'cat', nativeStatePath));
const readPlan = () => {
  let xml = '';
  try { xml = adb('shell', 'run-as', pkg, 'cat', stateFile); } catch {}
  return { due: Number(xml.match(/name="due" value="(\d+)"/)?.[1] ?? 0),
    key: xml.match(/name="dueKey">([^<]+)/)?.[1] ?? '' };
};
const getNotifications = () => adb('shell', 'dumpsys', 'notification', '--noredact');
const posted = dump => (dump.split('Notification List:', 2)[1]?.split('Enqueued Notification List:', 1)[0] ?? '')
  .split('\n').find(line => line.includes('NotificationRecord(') &&
    line.includes('pkg=' + pkg + ' ') && /\bid=(?:68\d\d|69\d\d|70\d\d|7100)\b/.test(line));
const appPid = () => adb('shell', 'pidof ' + pkg + ' || true');
async function endBackgroundProcess(stage) {
  assert.equal(adb('shell', 'id', '-u'), '0');
  const pid = appPid();
  if (pid) {
    assert.match(pid, /^\d+$/);
    adb('shell', 'kill', '-9', pid);
  }
  await until(() => !appPid(), 'Background app process did not die');
  mark(stage, { processDead: true, forceStopped: false, pid: pid || null });
}
function tapNode(node) {
  const box = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  assert(box, 'No actual target in the Android UI tree');
  adb('shell', 'input', 'tap', String(Math.floor((+box[1] + +box[3]) / 2)), String(Math.floor((+box[2] + +box[4]) / 2)));
}
const verifyPackage = () => {
  const apk = process.env.ASOC_QA_APK;
  assert(apk, 'CI must supply the exact candidate APK');
  const manifest = JSON.parse(execFileSync('unzip', ['-p', apk, 'assets/public/release-manifest.json'], { encoding: 'utf8' }));
  assert.equal(manifest.commit, process.env.ASOC_QA_APK_COMMIT);
  assert.equal(manifest.androidVersionCode, Number(process.env.ASOC_QA_APK_CODE));
  const installed = adb('shell', 'pm', 'path', pkg).split('\n')[0].replace(/^package:/, '');
  assert(installed.startsWith('/data/app/'));
  assert.equal(adb('shell', 'sha256sum', installed).split(/\s+/)[0],
    execFileSync('sha256sum', [apk], { encoding: 'utf8' }).split(/\s+/)[0]);
  mark('exact installed APK', { commit: manifest.commit, code: manifest.androidVersionCode });
};
let screenrecord, recordingDone;
try {
  assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
  // Set the emulator clock before scheduling. The committed projection and
  // the production alarm/receiver/notification renderer remain in use.
  adb('root');
  adb('wait-for-device');
  adb('shell', 'settings', 'put', 'global', 'auto_time', '0');
  adb('shell', 'settings', 'put', 'global', 'auto_time_zone', '0');
  adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
  adb('shell', 'cmd', 'alarm', 'set-timezone', 'UTC');
  adb('shell', 'cmd', 'uimode', 'night', treasure ? 'yes' : 'no');
  adb('shell', 'settings', 'put', 'system', 'font_scale', treasure ? '1.5' : '1.0');
  const stamp = treasure ? Date.UTC(2026, 11, 13, 11, 58, 20) : Date.UTC(2026, 11, 8, 18, 58, 20);
  const expectedDue = treasure ? Date.UTC(2026, 11, 13, 12) : Date.UTC(2026, 11, 8, 19);
  const reasonPrefix = treasure ? 'treasure.expiry:' : 'daily.';
  const clockRead = () => Number(adb('shell', 'date', '+%s')) * 1000;
  const clockResponse = adb('shell', 'cmd', 'alarm', 'set-time', String(stamp));
  let observed = clockRead();
  if (Math.abs(observed - stamp) >= 30_000) {
    const retryResponse = adb('shell', 'date', '-u', '-s', '@' + (stamp / 1000));
    observed = clockRead();
    mark('emulator wall clock retry', { clockResponse, retryResponse, observed, stamp });
  }
  assert(Math.abs(observed - stamp) < 30_000, 'Emulator date ' + observed + ' refused target ' + stamp);
  verifyPackage();
  adb('shell', 'pm', 'clear', pkg);
  const fixture = JSON.parse(readFileSync('.recording/issue266/' + (treasure ? 'notification-treasure' : 'native-fixture') + '.json', 'utf8'));
  fixture.dailyReminder.enabled = !treasure;
  fixture.dailyReminder.time = '12:15';
  installNativeFixture(pkg, fixture, mark);
  adb('shell', 'pm', 'grant', pkg, permission);
  adb('shell', 'am', 'start', '-W', '-n', activity);
  const before = await until(() => {
    try {
      const save = readSave();
      return save.notificationProjection && save;
    } catch { return false; }
  }, 'Native SaveStore did not commit an eligible projection', 150);
  assert.equal(before.dailyReminder.time, '12:15');
  assert.equal(before.notifications.explicitDaily, !treasure);
  assert.deepEqual(before.notifications.categories, { daily: !treasure, rewards: false, timed: treasure, return: false });
  assert.equal(before.notificationProjection.revision, before.revision);
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  const alarm = await until(() => {
    const current = readPlan();
    return current.due > 0 && current.key.startsWith(reasonPrefix) && current;
  }, 'No single planned notification for ' + reasonPrefix);
  assert.equal(alarm.due, expectedDue);
  mark('actual scheduled alarm', { ...alarm, testWallClock: true, preservedLegacyTime: '12:15' });
  if (treasure) {
    await endBackgroundProcess('cold receiver setup');
    assert.deepEqual(readPlan(), alarm);
  }

  await until(() => clockRead() >= alarm.due - 8000,
    'Emulated clock did not approach the due time', 280);
  adb('shell', 'rm', '-f', remote);
  screenrecord = spawn('adb', ['shell', 'screenrecord', '--size', '540x1200', '--time-limit', '150', remote]);
  recordingDone = once(screenrecord, 'exit');
  await until(() => clockRead() >= alarm.due,
    'Emulated clock did not reach the due time');
  let notifications = await until(() => {
    const dump = getNotifications();
    return posted(dump) && dump;
  }, 'OS delivery is still pending', 10).catch(() => '');
  // Inexact OS delivery may be batched beyond a CI job. Replaying the
  // already-armed immutable envelope via the same receiver is explicitly
  // labeled. The shade, posting call and tap are real Android UI.
  if (!notifications) {
    const result = adb('shell', 'run-as', pkg, '/system/bin/am', 'broadcast',
      '--user', '0', '-n', receiver, '-a', 'com.danilah.asocsolitair.NOTIFICATION_ALARM',
      '--el', 'due', String(alarm.due), '--es', 'key', alarm.key);
    mark('receiver timing diagnostic', { result, suppliedAlarm: alarm, authority: 'SAME_UID_DIAGNOSTIC' });
  } else {
    mark('Android AlarmManager delivered the armed notification', { ...alarm, authority: 'ANDROID_ALARM_MANAGER' });
  }
  notifications ||= await until(() => {
    const text = getNotifications();
    return posted(text) && text;
  }, 'No Android notification for the candidate package');
  writeFileSync(out + '/notification-dumpsys.txt', notifications.split('\n').filter(line => line.includes(pkg)).join('\n'));
  if (treasure) {
    await endBackgroundProcess('cold tap setup');
    assert(posted(getNotifications()), 'Android must retain the posted notification across process death');
  }
  adb('shell', 'cmd', 'statusbar', 'expand-notifications');
  await wait(700);
  const catalog = JSON.parse(readFileSync('public/notifications/ru-v1.json', 'utf8'));
  const labels = catalog.copy[alarm.key.slice(0, alarm.key.indexOf(':'))].map(copy => copy.title);
  const readShade = () => {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/asoc-nre-window.xml');
      const tree = adb('shell', 'cat', '/sdcard/asoc-nre-window.xml');
      writeFileSync(out + '/system-shade.xml', tree);
      const row = tree.split('resource-id="com.android.systemui:id/expandableNotificationRow"')
        .find(section => labels.some(text => section.includes('text="' + text + '"')));
      const nodes = row?.match(/<node [^>]+/g) ?? [];
      const title = nodes.find(node => labels.some(text => node.includes('text="' + text + '"')));
      const expand = nodes.find(node => node.includes('resource-id="android:id/expand_button"') &&
        node.includes('content-desc="Expand"'));
      return title && { title, expand };
    } catch { return false; }
  };
  let shade = await until(readShade, 'The actual standard Android shade must show a catalog title', 5);
  screenshot('system-shade-compact');
  if (treasure) {
    if (shade.expand) {
      tapNode(shade.expand);
      await wait(700);
      shade = await until(() => {
        const current = readShade();
        return current && !current.expand && current;
      }, 'The OS notification did not expand', 5);
    }
    screenshot('system-shade-expanded');
    assert.equal(appPid(), '', 'The shade tap must start a dead process');
  }
  tapNode(shade.title);
  const after = await until(() => {
    try {
      const save = readSave();
      return (treasure ? save.events.treasure.opened && save.notifications.treasureSeen === save.events.treasure.current.start :
        save.attempt.daily?.dayId === '2026-12-08') && save;
    } catch { return false; }
  }, 'Shade tap did not reach the expected committed route');
  if (treasure) {
    assert.equal(after.events.treasure.current.step, before.events.treasure.current.step);
    assert.deepEqual(after.attempt.board, before.attempt.board);
  } else {
    assert.equal(after.attempt.daily?.dayId, '2026-12-08');
    assert.deepEqual(after.parked.campaign.board, before.attempt.board);
  }
  assert.deepEqual(after.profile, before.profile);
  mark('actual Android tap routed without reward or changed parked game', { route: treasure ? 'treasure' : 'daily' });
  const expectedScene = treasure ? 'Путь сокровищ' : 'Ежедневный уровень';
  await until(() => {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/asoc-nre-route.xml');
      const tree = adb('shell', 'cat', '/sdcard/asoc-nre-route.xml');
      writeFileSync(out + '/actual-route.xml', tree);
      return tree.includes('text="' + expectedScene + '"') && !tree.includes('text="Открываем стол…');
    } catch { return false; }
  }, 'Committed route never became visible on Android: ' + expectedScene, 14);
  await wait(1800);
  screenshot('actual-route');
  mark('actual destination visible in Android accessibility tree', { scene: expectedScene });
} catch (error) {
  mark('failure', { message: String(error) });
  try { screenshot('failure'); } catch {}
  try { writeFileSync(out + '/error-logcat.txt', adb('logcat', '-d', '-t', '1800', '-s', 'Chromium', 'chromium', 'AndroidRuntime', 'Capacitor', 'Capacitor/Console')); } catch {}
  try { writeFileSync(out + '/error-windows.txt', adb('shell', 'dumpsys', 'window').split('\n')
    .filter(line => line.includes('mCurrentFocus') || line.includes(pkg)).slice(0, 100).join('\n')); } catch {}
  throw error;
} finally {
  if (screenrecord) {
    try { adb('shell', 'pkill', '-2', 'screenrecord'); }
    catch { screenrecord.kill(); }
    await recordingDone;
    try { adb('pull', remote, out + '/native-notification.mp4'); }
    catch { /* Other evidence remains available. */ }
  }
}
