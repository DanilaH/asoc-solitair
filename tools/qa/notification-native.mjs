import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { activeNotification, shadeNotification } from './notification-records.mjs';
import { adb, installNativeFixture, nativeStatePath } from './native-canonical-fixture.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const treasure = process.env.ASOC_NRE_ANDROID_TREASURE === '1';
const gift = process.env.ASOC_NRE_ANDROID_GIFT === '1';
const reward = process.env.ASOC_NRE_ANDROID_REWARD === '1';
const rollover = process.env.ASOC_NRE_ANDROID_ROLLOVER === '1';
const returnTier = Number(process.env.ASOC_NRE_ANDROID_RETURN ?? 0);
assert([0, 7, 14, 30].includes(returnTier));
const returning = gift || returnTier > 0;
const scenario = returnTier ? 'return-d' + returnTier : rollover ? 'rollover' : gift ? 'gift' : treasure ? 'treasure' : reward ? 'reward' : 'daily';
const daily = scenario === 'daily';
const requireAlarmManager = process.env.ASOC_NRE_REQUIRE_ALARM_MANAGER === '1';
const osWaitAttempts = Number(process.env.ASOC_NRE_OS_WAIT_ATTEMPTS ?? 10);
assert(Number.isInteger(osWaitAttempts) && osWaitAttempts >= 10 && osWaitAttempts <= 600);
const cold = !daily && process.env.ASOC_NRE_ANDROID_WARM !== '1';
const warmIntro = !cold && returnTier > 0;
const out = '.recording/issue274/android/' + scenario + (rollover && !cold ? '-warm' : '');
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
const posted = dump => activeNotification(dump, pkg);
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
function dumpUi(file) {
  if (!adb('shell', 'uiautomator', 'dump', file).includes(file)) return '';
  return adb('shell', 'cat', file);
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
  mark('emulator environment', { android: adb('shell', 'getprop', 'ro.build.version.release'),
    api: Number(adb('shell', 'getprop', 'ro.build.version.sdk')), theme: treasure || rollover ? 'dark' : 'light', textScale: treasure || rollover ? 1.5 : 1 });
  // Set the emulator clock before scheduling. The committed projection and
  // the production alarm/receiver/notification renderer remain in use.
  adb('root');
  adb('wait-for-device');
  adb('shell', 'settings', 'put', 'global', 'auto_time', '0');
  adb('shell', 'settings', 'put', 'global', 'auto_time_zone', '0');
  adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
  adb('shell', 'cmd', 'alarm', 'set-timezone', 'UTC');
  adb('shell', 'cmd', 'uimode', 'night', treasure || rollover ? 'yes' : 'no');
  adb('shell', 'settings', 'put', 'system', 'font_scale', treasure || rollover ? '1.5' : '1.0');
  const giftDay = Date.UTC(2026, 11, 8, 16, 10);
  const stamp = returnTier ? giftDay - (returnTier - 7) * 86_400_000 : gift || reward ? giftDay :
    rollover ? Date.UTC(2026, 11, 13, 16, 10) :
    treasure ? Date.UTC(2026, 11, 13, 11, 58, 20) : Date.UTC(2026, 11, 8, 18, 58, 20);
  const expectedDue = rollover ? Date.UTC(2026, 11, 13, 19) : treasure ? Date.UTC(2026, 11, 13, 12) : Date.UTC(2026, 11, 8, 19);
  const reasonPrefix = returnTier ? 'return.d' + returnTier + ':' : rollover ? 'treasure.chest:' : gift ? 'return.gift:' : treasure ? 'treasure.expiry:' : reward ? 'tasks.chest:' : 'daily.';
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
  const fixture = JSON.parse(readFileSync('.recording/issue266/' +
    (rollover ? 'notification-rollover' : reward ? 'notification-reward' : !daily && !returnTier ? 'notification-treasure' : 'native-fixture') + '.json', 'utf8'));
  fixture.dailyReminder.enabled = daily;
  fixture.dailyReminder.time = '12:15';
  const categories = { daily, rewards: reward, timed: treasure || rollover, return: returning };
  const episode = returnTier ? giftDay + 30 * 60_000 - returnTier * 86_400_000 : stamp - 7 * 86_400_000;
  if (returning || reward) {
    fixture.notifications = {
      version: 1, enabled: true, explicitDaily: false, sound: true, permission: 'granted',
      categories,
      guide: { shown: 0, lastAt: 0, answer: 'enabled', qualifiedAt: 0 },
      lastPlay: returning ? episode : 0, playDays: [], lastGiftClaimAt: 0, workshopSeen: reward ? 200 : 0,
      ...(gift && { gift: { episode, tier: 7 } }),
    };
    if (returnTier) {
      const boot = Number(adb('shell', 'settings', 'get', 'global', 'boot_count'));
      assert(Number.isSafeInteger(boot) && boot > 0);
      // A previous boot permits ordinary entry under the domain policy.
      // The live receiver must use generic copy when it cannot validate same-boot elapsed time.
      fixture.notifications.playClock = { boot: boot - 1, elapsed: 5000 };
    }
  }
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
  assert.equal(before.notifications.explicitDaily, daily);
  assert.deepEqual(before.notifications.categories, categories);
  assert.equal(before.notificationProjection.revision, before.revision);
  if (returnTier) {
    assert.equal(before.notifications.gift, undefined);
    const forecast = before.notificationProjection.facts.find(fact => fact.reason === 'return.d' + returnTier);
    assert.equal(forecast?.forecastTier, returnTier);
    assert.equal(forecast?.target, String(episode));
    mark('committed forecast before entitlement', { tier: returnTier, episode, previousBoot: fixture.notifications.playClock.boot });
  }
  if (!cold && !daily) {
    // A committed projection precedes the last startup writes. Jumping the
    // clock before the game renders can move those writes into the alarm's
    // lead window and replace the envelope while it is being recorded.
    await until(() => {
      try {
        const target = warmIntro ? 'treasure-intro-open' : 'home-play';
        return dumpUi('/sdcard/asoc-nre-startup.xml').includes('resource-id="' + target + '"');
      } catch { return false; }
    }, 'Warm return did not finish the actual Home startup', 15);
    mark('warm activity rendered', { treasureIntroOpen: warmIntro });
  }
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  if (returnTier || rollover) {
    await until(() => {
      const focus = adb('shell', 'dumpsys', 'window').split('\n').find(line => line.includes('mCurrentFocus='));
      return focus && !focus.includes(pkg) && focus;
    }, 'The game did not leave the foreground before changing the clock', 20);
  }
  if (returnTier) {
    const controlled = expectedDue - 60_000;
    adb('shell', 'cmd', 'alarm', 'set-time', String(controlled));
    assert(Math.abs(clockRead() - controlled) < 20_000);
  }
  const alarm = await until(() => {
    const current = readPlan();
    return current.due > 0 && current.key.startsWith(reasonPrefix) && current;
  }, 'No single planned notification for ' + reasonPrefix);
  assert.equal(alarm.due, expectedDue);
  mark('actual scheduled alarm', { ...alarm, testWallClock: true, preservedLegacyTime: '12:15' });
  if (gift || reward || rollover) {
    const controlled = alarm.due - 60_000;
    adb('shell', 'cmd', 'alarm', 'set-time', String(controlled));
    assert(Math.abs(clockRead() - controlled) < 20_000);
    await until(() => readPlan().due === alarm.due && readPlan().key === alarm.key, 'The earned alarm did not survive time reconciliation');
  }
  if (cold) {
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
  }, 'OS delivery is still pending', osWaitAttempts).catch(() => '');
  const actualAlarmManagerDelivery = Boolean(notifications);
  // Inexact OS delivery may be batched beyond a CI job. Replaying the
  // already-armed immutable envelope via the same receiver is explicitly
  // labeled. The shade, posting call and tap are real Android UI.
  if (!notifications) {
    assert.deepEqual(readPlan(), alarm, 'The original alarm was replaced before diagnostic delivery');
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
  const postedRecord = posted(notifications);
  assert(postedRecord);
  const recordText = notifications.slice(notifications.indexOf(postedRecord.line))
    .split(/\n\s*NotificationRecord\(/, 1)[0];
  writeFileSync(out + '/notification-dumpsys.txt', recordText);
  mark('actual active Android notification', { id: postedRecord.id, packageId: pkg });
  if (cold) {
    await endBackgroundProcess('cold tap setup');
    assert(posted(getNotifications()), 'Android must retain the posted notification across process death');
  }
  if (rollover) {
    const boundary = Date.UTC(2026, 11, 14);
    adb('shell', 'cmd', 'alarm', 'set-time', String(boundary));
    assert(Math.abs(clockRead() - boundary) < 20_000);
    await wait(1800);
    assert.equal(posted(getNotifications())?.id, postedRecord.id, 'Keeps the original earned card after rollover');
    if (cold) await endBackgroundProcess('cold tap after rollover reconciliation');
    mark('rollover kept the same signed notification', { boundary, id: postedRecord.id });
  }
  adb('shell', 'cmd', 'statusbar', 'expand-notifications');
  await wait(700);
  const catalog = JSON.parse(readFileSync('public/notifications/ru-v1.json', 'utf8'));
  const labels = catalog.copy[alarm.key.slice(0, alarm.key.indexOf(':'))].map(copy => copy.title);
  const exactPostedTitle = recordText.match(/android\.title=String \(([^\n]*)\)\s*$/m)?.[1];
  assert(labels.includes(exactPostedTitle), 'The active notification must have a catalog title');
  if (returnTier) assert(catalog.copy['return.d' + returnTier].some(copy =>
    copy.title === exactPostedTitle && !copy.giftForecast), 'A cross-boot forecast uses generic copy');
  const readShade = () => {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/asoc-nre-window.xml');
      const tree = adb('shell', 'cat', '/sdcard/asoc-nre-window.xml');
      writeFileSync(out + '/system-shade.xml', tree);
      return shadeNotification(tree, 'Ассоциации · L1 RC', labels, exactPostedTitle);
    } catch { return false; }
  };
  async function shadeMode(want) {
    return until(() => { const current = readShade(); return current?.mode === want && current; },
      'The actual Android notification did not reach ' + want, 5);
  }
  let shade = await until(readShade, 'The actual standard Android shade must show a catalog title', 5);
  if (shade.mode === 'Collapse') { tapNode(shade.toggle); shade = await shadeMode('Expand'); }
  assert.equal(shade.mode, 'Expand');
  assert(shade.largeIcon, 'The compact OS notification must show the large icon');
  screenshot('system-shade-compact');
  tapNode(shade.toggle);
  shade = await shadeMode('Collapse');
  assert(shade.largeIcon || shade.bigPicture, 'The expanded OS notification must show its artwork');
  screenshot('system-shade-expanded');
  mark('visible compact and expanded Android row', { label: shade.label, largeIcon: shade.largeIcon, bigPicture: shade.bigPicture });
  if (cold) assert.equal(appPid(), '', 'The shade tap must start a dead process');
  else assert.match(appPid(), /^\d+$/, 'The warm tap must resume the still-running app');
  tapNode(shade.title);
  if (warmIntro) {
    const later = await until(() => {
      try {
        const tree = dumpUi('/sdcard/asoc-nre-warm-intro.xml');
        return tree.includes('resource-id="treasure-intro-open"') &&
          (tree.match(/<node [^>]+/g) ?? []).find(node => node.includes('text="Позже"'));
      } catch { return false; }
    }, 'Warm tap did not resume the existing Treasure introduction', 12);
    tapNode(later);
    mark('dismissed the existing introduction after the warm shade tap');
  }
  const after = await until(() => {
    try {
      const save = readSave();
      return (returning ? save.notifications.gift?.episode === episode && save.notifications.gift?.tier === (returnTier || 7) :
        rollover ? save.events.treasure.opened && save.events.treasure.archive.some(row => row.kind === 'gift' && row.origin.item === 'helpers-g1') :
        treasure ? save.events.treasure.opened && save.notifications.treasureSeen === save.events.treasure.current.start :
        reward ? save.dailyTasks?.inventory.weeklyChests?.[alarm.key.slice(reasonPrefix.length)] :
        save.attempt.daily?.dayId === '2026-12-08') && save;
    } catch { return false; }
  }, 'Shade tap did not reach the expected committed route');
  if (returning) {
    assert.deepEqual(after.attempt.board, before.attempt.board);
    assert.deepEqual(after.notifications.gift, { episode, tier: returnTier || 7 });
  } else if (treasure) {
    assert.equal(after.events.treasure.current.step, before.events.treasure.current.step);
    assert.deepEqual(after.attempt.board, before.attempt.board);
  } else if (reward || rollover) {
    assert.deepEqual(after.attempt.board, before.attempt.board);
    assert.deepEqual(after.parked, before.parked);
  } else {
    assert.equal(after.attempt.daily?.dayId, '2026-12-08');
    assert.deepEqual(after.parked.campaign.board, before.attempt.board);
  }
  assert.deepEqual(after.profile, before.profile);
  mark('actual Android tap preserved wallet before confirmation', { route: scenario });
  const expectedScene = rollover ? 'Сундук прошлой недели' : returning ? 'С возвращением!' : treasure ? 'Путь сокровищ' : reward ? 'Задания' :
    'ДЕНЬ · ' + after.attempt.daily.dayId;
  await until(() => {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/asoc-nre-route.xml');
      const tree = adb('shell', 'cat', '/sdcard/asoc-nre-route.xml');
      writeFileSync(out + '/actual-route.xml', tree);
      return tree.includes('text="' + expectedScene + '"') && !tree.includes('text="Открываем стол…') &&
        (!daily || tree.includes('resource-id="level-number"') && tree.includes('text="Карточное поле"'));
    } catch { return false; }
  }, 'Committed route never became visible on Android: ' + expectedScene, 14);
  await wait(1800);
  screenshot('actual-route');
  mark('actual destination visible in Android accessibility tree', { scene: expectedScene });
  if (returning) {
    const tree = adb('shell', 'cat', '/sdcard/asoc-nre-route.xml');
    const claim = (tree.match(/<node [^>]+/g) ?? []).find(node => node.includes('text="Забрать подарок"'));
    assert(claim, 'The real gift claim button must be present');
    tapNode(claim);
    const claimed = await until(() => {
      const save = readSave();
      return save.profile.rewards.includes('return-gift:1:' + episode) && save;
    }, 'No committed return-gift receipt');
    const tier = returnTier || 7;
    const gain = { coins: tier === 7 ? 100 : tier === 14 ? 150 : 200, hints: Number(tier !== 7), undos: Number(tier !== 14) };
    for (const [resource, amount] of Object.entries(gain)) assert.equal(claimed.profile[resource], before.profile[resource] + amount);
    assert.equal(claimed.profile.rewards.filter(row => row === 'return-gift:1:' + episode).length, 1);
    assert.deepEqual(claimed.attempt.board, before.attempt.board);
    await until(() => {
      try {
        adb('shell', 'uiautomator', 'dump', '/sdcard/asoc-nre-claimed.xml');
        const tree = adb('shell', 'cat', '/sdcard/asoc-nre-claimed.xml');
        if (!tree.includes('text="Подарок получен"') || tree.includes('text="Забрать подарок"')) return false;
        writeFileSync(out + '/after-claim.xml', tree);
        return true;
      } catch { return false; }
    }, 'The durable gift state must replace its claim control in the actual UI', 8);
    screenshot('claimed');
    mark('one earned gift receipt', { tier, ...gain });
  }
  if (rollover) {
    const tree = adb('shell', 'cat', '/sdcard/asoc-nre-route.xml');
    const claim = (tree.match(/<node [^>]+/g) ?? []).find(node => node.includes('text="Открыть сундук"'));
    assert(claim, 'Archive claim must be visible');
    tapNode(claim);
    const claimed = await until(() => {
      const save = readSave();
      return !save.events.treasure.archive.some(row => row.kind === 'gift' && row.origin.item === 'helpers-g1') && save;
    }, 'Archived Treasure right was not consumed');
    assert.deepEqual(claimed.profile, { ...before.profile, coins: before.profile.coins + 100 });
    assert.deepEqual(claimed.attempt.board, before.attempt.board);
    assert.deepEqual(claimed.parked, before.parked);
    screenshot('claimed');
    mark('original archived right claimed once', { item: 'helpers-g1', coins: 100 });
  }
  if (reward) {
    const key = alarm.key.slice(reasonPrefix.length);
    const tree = adb('shell', 'cat', '/sdcard/asoc-nre-route.xml');
    const claim = (tree.match(/<node [^>]+/g) ?? []).find(node => node.includes('text="Открыть сундук"'));
    assert(claim, 'The earned chest action must be present');
    tapNode(claim);
    const claimed = await until(() => {
      const save = readSave();
      return !save.dailyTasks?.inventory.weeklyChests?.[key] && save;
    }, 'The earned chest was not durably consumed');
    assert.deepEqual(claimed.profile, { ...before.profile, undos: before.profile.undos + 1 });
    assert.deepEqual(claimed.attempt.board, before.attempt.board);
    screenshot('claimed');
    mark('one committed weekly chest', { key, undos: 1 });
  }
  if (requireAlarmManager && !actualAlarmManagerDelivery) {
    mark('scheduling proof blocked within bounded OS wait; shade/receiver route checked separately', {
      status: 'BLOCKED', authority: 'SAME_UID_DIAGNOSTIC', waitAttempts: osWaitAttempts,
    });
    process.exitCode = 1;
  }
} catch (error) {
  let actual;
  try {
    const save = readSave();
    actual = { revision: save.revision, projectionObserved: save.notificationProjection?.observed,
      reasons: save.notificationProjection?.facts?.map(({ key, available, expires }) => ({ key, available, expires })),
      treasure: save.events?.treasure?.current?.start, introSeen: save.events?.treasure?.introSeen,
      gift: save.notifications?.gift, pendingGift: save.notifications?.pendingGift };
  } catch { /* The failure can occur before SaveStore opens. */ }
  mark('failure', { message: String(error), actual, plan: readPlan() });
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
