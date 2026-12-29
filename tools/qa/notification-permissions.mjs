import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { activeNotification } from './notification-records.mjs';
import { adb, installNativeFixture, nativeStatePath } from './native-canonical-fixture.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const permission = 'android.permission.POST_NOTIFICATIONS';
const activity = pkg + '/com.danilah.asocsolitair.MainActivity';
const out = '.recording/issue274/android/permission';
const evidence = [];
mkdirSync(out, { recursive: true });
const log = (event, details = {}) => {
  evidence.push({ event, ...details });
  writeFileSync(out + '/events.json', JSON.stringify(evidence, null, 2));
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, label, count = 10) {
  for (let i = 0; i < count; i++) {
    const result = await check();
    if (result) return result;
    await wait(400);
  }
  throw Error(label);
}
function state() {
  try { return JSON.parse(adb('shell', 'run-as', pkg, 'cat', nativeStatePath)); } catch {}
}
function dump(label) {
  try {
    adb('shell', 'uiautomator', 'dump', '/sdcard/asoc-276-permission.xml');
    const value = adb('shell', 'cat', '/sdcard/asoc-276-permission.xml');
    writeFileSync(out + '/' + label + '.xml', value);
    return value.match(/<node [^>]+/g) ?? [];
  } catch { return []; }
}
function take(label) {
  writeFileSync(out + '/' + label + '.png',
    execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 16 * 1024 * 1024 }));
}
function tap(node) {
  const box = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  assert(box);
  adb('shell', 'input', 'tap', String((+box[1] + +box[3]) >> 1), String((+box[2] + +box[4]) >> 1));
}
const allowed = () => adb('shell', 'dumpsys', 'package', pkg).includes(permission + ': granted=true');
const pending = () => {
  try {
    return adb('shell', 'run-as', pkg, 'cat', 'shared_prefs/solitaire_notifications_v1.xml')
      .match(/name="due" value="(\d+)"/)?.[1] > 0;
  } catch { return false; }
};

assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
const apk = process.env.ASOC_QA_APK;
assert(apk, 'Exact signed test APK required');
if (process.env.ASOC_NRE_EXTENDED_REVOKE === '1') {
  const manifest = JSON.parse(execFileSync('unzip', ['-p', apk, 'assets/public/release-manifest.json'], { encoding: 'utf8' }));
  assert.equal(manifest.commit, process.env.ASOC_QA_APK_COMMIT);
  assert.equal(manifest.androidVersionCode, Number(process.env.ASOC_QA_APK_CODE));
}
const sha = file => execFileSync('sha256sum', [file], { encoding: 'utf8' }).split(/\s+/)[0];
const installed = adb('shell', 'pm', 'path', pkg).split('\n')[0].replace(/^package:/, '');
assert.equal(adb('shell', 'sha256sum', installed).split(/\s+/)[0], sha(apk));
let failed = false;
for (const mode of ['dismiss', 'deny', 'allow']) {
  try {
    adb('shell', 'cmd', 'statusbar', 'collapse');
    adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
    adb('shell', 'pm', 'clear', pkg);
    adb('shell', 'pm', 'revoke', pkg, permission);
    adb('shell', 'pm', 'clear-permission-flags', pkg, permission, 'user-set', 'user-fixed');
    assert.equal(allowed(), false);
    const now = Number(adb('shell', 'date', '+%s')) * 1000;
    const fixture = JSON.parse(readFileSync('.recording/issue266/notification-treasure.json', 'utf8'));
    fixture.notifications = {
      version: 1, enabled: false, explicitDaily: false, sound: true, permission: 'unknown',
      categories: { daily: false, rewards: false, timed: false, return: false },
      guide: { shown: 0, lastAt: 0, answer: 'pending', qualifiedAt: now - 1000 },
      lastPlay: 0, playDays: [], lastGiftClaimAt: 0, workshopSeen: 0,
    };
    installNativeFixture(pkg, fixture, log);
    adb('shell', 'am', 'start', '-W', '-n', activity);
    const invite = await until(() => dump(mode + '-app-guide').find(n => n.includes('text="Разрешить уведомления"')),
      'The in-game notification invitation was not visible');
    tap(invite);
    const prompt = await until(() => {
      const nodes = dump(mode + '-system-prompt');
      const allow = nodes.find(n => /:id\/permission_allow_button"/.test(n));
      const deny = nodes.find(n => /:id\/permission_deny_button"/.test(n));
      return allow && deny && { allow, deny };
    }, 'Android runtime permission prompt was not visible');
    take(mode + '-system-prompt');
    if (mode === 'dismiss') adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
    else tap(prompt[mode]);
    const after = await until(() => {
      const saved = state();
      return saved?.notifications?.guide.answer === 'enabled' && saved.notifications.permission !== 'unknown' && saved;
    }, 'The application did not record the permission result', 20);
    assert.equal(allowed(), mode === 'allow');
    assert.deepEqual(after.profile, fixture.profile);
    assert.deepEqual(after.attempt.board, fixture.attempt.board);
    if (mode !== 'allow') assert.equal(pending(), false);
    take(mode + '-after');
    log(mode + ' result', { systemAllowed: allowed(), appStatus: after.notifications.permission, profilePreserved: true });
    if (mode === 'allow') {
      adb('shell', 'pm', 'revoke', pkg, permission);
      assert.equal(allowed(), false);
      log('system permission revoked', { systemAllowed: false });
      if (process.env.ASOC_NRE_EXTENDED_REVOKE === '1') {
        adb('shell', 'am', 'start', '-W', '-n', activity);
        const revoked = await until(() => {
          const saved = state();
          return saved?.notifications?.permission === 'system-blocked' && saved;
        }, 'App did not reconcile externally revoked permission on real relaunch', 100);
        assert.deepEqual(revoked.profile, after.profile);
        assert.deepEqual(revoked.attempt.board, after.attempt.board);
        assert.deepEqual(revoked.parked, after.parked);
        await until(() => !pending() && !activeNotification(adb('shell', 'dumpsys', 'notification', '--noredact'), pkg),
          'Notification plan/active notification not cleared after revoked permission', 100);
        take('allow-revoked-relaunch');
        log('external revoke reconciled', { appStatus: revoked.notifications.permission, pending: false, activeNotification: false, boardPreserved: true });
      }
    }
  } catch (error) {
    log(mode + ' failure', { error: String(error) });
    try { take(mode + '-failure'); } catch {}
    failed = true;
  }
}
if (failed) process.exitCode = 1;
