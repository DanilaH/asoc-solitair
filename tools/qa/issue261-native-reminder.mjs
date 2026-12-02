import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { androidWebView, nativeTap } from './pf253-android-webview.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const out = process.env.QA_EVIDENCE ?? '.recording/issue261-reminder';
const stateFile = 'shared_prefs/solitaire_daily_notification_v1.xml';
const permission = 'android.permission.POST_NOTIFICATIONS';
const canonical = JSON.parse(readFileSync(process.env.ASOC_NATIVE_FIXTURES, 'utf8'));
const events = [];
let browser;
mkdirSync(out, { recursive: true });

function record(stage, details = {}) {
  events.push({ stage, ...details, at: new Date().toISOString() });
  writeFileSync(out + '/events.json', JSON.stringify(events, null, 2));
}
async function waitFor(get, ms, message) {
  const expires = Date.now() + ms;
  do {
    const result = await get();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 1000));
  } while (Date.now() < expires);
  throw Error(message);
}
const prefs = () => {
  try { return adb('shell', 'run-as', pkg, 'cat', stateFile); }
  catch { return ''; }
};
const alarmDue = () => Number(prefs().match(/name="due" value="(\d+)"/)?.[1] ?? 0);
const notification = () => adb('shell', 'dumpsys', 'notification', '--noredact')
  .split('\n').find(line => line.includes('NotificationRecord(') && line.includes('pkg=' + pkg) && line.includes('id=6701'));
const hasPermission = () => adb('shell', 'dumpsys', 'package', pkg).includes(permission + ': granted=true');
const screenshot = label => writeFileSync(out + '/' + label + '.png',
  execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 16 * 1024 * 1024, timeout: 15000 }));
async function connect() {
  adb('shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1');
  browser = await androidWebView(pkg, record, { outDir: out, keepReminderPrompt: true });
  return browser.contexts().flatMap(c => c.pages()).find(p => /^https?:\/\/localhost/.test(p.url()));
}
const saved = page => page.evaluate(async () => JSON.parse((await window.Capacitor.nativePromise(
  'SolitaireStorage', 'get', { key: 'asoc-solitaire.save.v1' })).value));
async function observeSavedChoice(page, action) {
  const evidence = await page.evaluate(async action => {
    const native = (method, options) => window.Capacitor.nativePromise('SolitaireAnalytics', method, options);
    if ((await native('deliveryStatus', {})).configured) return { configured: true };
    const state = JSON.parse((await window.Capacitor.nativePromise('SolitaireStorage', 'get', { key: 'asoc-solitaire.save.v1' })).value);
    const choice = state.analyticsJournal?.pending.find(entry => entry.event === 'engagement_event' && entry.params.action === action);
    if (!choice) return { configured: false };
    return { configured: false, id: choice.id, response: await native('report', choice) };
  }, action);
  if (!evidence.configured) {
    assert(evidence.id, 'Committed reminder choice missing: ' + action);
    assert.deepEqual(evidence.response, { accepted: false, reason: 'disabled' });
  }
  record('reminder-analytics-choice', { action, ...evidence });
}
const prompt = page => page.locator('#daily-reminder-dialog[open]');
async function tapSystemText(text) {
  const bounds = await waitFor(() => {
    try {
      adb('shell', 'uiautomator', 'dump', '/sdcard/solitaire-reminder-qa.xml');
      const xml = adb('shell', 'cat', '/sdcard/solitaire-reminder-qa.xml');
      const node = [...xml.matchAll(/<node\b[^>]*>/g)].find(([item]) => text.test(item));
      return node?.[0].match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
    } catch { return false; }
  }, 25000, 'Native labelled control unavailable: ' + text);
  const [, left, top, right, bottom] = bounds.map(Number);
  adb('shell', 'input', 'tap', String(Math.round((left + right) / 2)), String(Math.round((top + bottom) / 2)));
}

try {
  let page = await connect();
  await prompt(page).waitFor({ state: 'visible' });
  const opening = await saved(page);
  assert.equal(opening.attempt.issuance?.baseId ?? opening.attempt.dealId, canonical.freshL1.baseId);
  assert.equal(opening.platform?.completedCampaign.length ?? 0, canonical.freshL1.completed);
  assert.equal(await page.locator('#daily-reminder-settings, #daily-reminder-time, #daily-reminder-on, #daily-reminder-invite').count(), 0);
  assert.equal(hasPermission(), false);
  screenshot('entry-reminder-consent');
  await nativeTap(page, '#daily-reminder-decline');
  await prompt(page).waitFor({ state: 'hidden' });
  const declined = (await saved(page)).dailyReminder;
  assert.equal(declined.enabled, false);
  assert.equal(declined.entryAnswered, true);
  await observeSavedChoice(page, 'declined');
  assert.equal(hasPermission(), false);
  assert.equal(alarmDue(), 0);
  await browser.close();
  browser = undefined;
  adb('shell', 'am', 'force-stop', pkg);
  page = await connect();
  assert.equal(await prompt(page).count(), 0);
  record('declined-before-Android-permission-and-no-repeat-on-relaunch');
  await browser.close();
  browser = undefined;
  assert.equal(adb('shell', 'pm', 'clear', pkg), 'Success');

  page = await connect();
  await prompt(page).waitFor({ state: 'visible' });
  await nativeTap(page, '#daily-reminder-consent');
  await tapSystemText(/resource-id="com\.(?:android|google\.android)\.permissioncontroller:id\/permission_allow_button"/);
  await waitFor(hasPermission, 15000, 'Android notification permission was not granted by the user action');
  await prompt(page).waitFor({ state: 'hidden' });
  assert.deepEqual((await saved(page)).dailyReminder, { enabled: true, time: '19:00', invited: true, entryAnswered: true });
  assert.equal(alarmDue(), 0, 'A locked Daily may not schedule its reminder');
  await observeSavedChoice(page, 'accepted');
  record('actual-Android-permission-and-locked-daily', { granted: true, due: 0, time: '19:00' });
  await browser.close();
  browser = undefined;

  const campaign = structuredClone(canonical.heritage.save);
  // The existing heritage fixture includes an older Daily. Leave its campaign
  // intact and make this emulator the player's first available Daily today.
  delete campaign.parked.daily;
  campaign.dailyReminder = { enabled: true, time: '19:00', invited: true };
  installNativeFixture(pkg, campaign, record);
  page = await connect();
  assert.equal(await prompt(page).count(), 0);
  const defaultAlarm = await waitFor(alarmDue, 15000, 'An unlocked Daily did not schedule a reminder');
  assert.equal(await page.evaluate(due => new Date(due).toTimeString().slice(0, 5), defaultAlarm), '19:00');
  record('automatic-alarm-at-local-19', { due: defaultAlarm });
  await browser.close();
  browser = undefined;

  const now = Number(adb('shell', 'date', '+%s')) * 1000;
  const twoMinutesLater = Math.floor(now / 60000) * 60000 + 120000;
  const time = adb('shell', 'date', '-d', `@${twoMinutesLater / 1000}`, '+%H:%M');
  // An existing opt-in keeps its saved time across the change. This lets the real
  // Android alarm fire promptly without changing the new opt-in or the device clock.
  campaign.dailyReminder.time = time;
  installNativeFixture(pkg, campaign, record);
  page = await connect();
  await waitFor(() => alarmDue() === twoMinutesLater, 15000, 'The legacy reminder time did not schedule the Android alarm');
  assert.equal((await saved(page)).dailyReminder.time, time);
  record('legacy-time-preserved-and-scheduled', { due: twoMinutesLater, time });
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  await waitFor(notification, 240000, 'Android did not deliver its actual scheduled notification');
  adb('shell', 'cmd', 'statusbar', 'expand-notifications');
  screenshot('native-notification');
  await tapSystemText(/text="Ежедневный уровень"/);
  const daily = await waitFor(async () => {
    try { const value = await saved(page); return value.attempt.daily ? value : false; } catch { return false; }
  }, 25000, 'Tapping the actual Android notification did not open Daily');
  const deviceDay = adb('shell', 'date', '+%Y-%m-%d');
  assert.equal(daily.attempt.daily.dayId, deviceDay);
  assert.equal(daily.parked.campaign.id, campaign.attempt.id);
  assert.deepEqual(daily.parked.campaign.board, campaign.attempt.board);
  assert.equal(daily.profile.coins, campaign.profile.coins);
  assert.equal(notification(), undefined);
  record('actual-notification-tap', { deviceDay, campaignParked: true, notificationConsumed: true });
  screenshot('daily-after-notification');
  adb('shell', 'pm', 'revoke', pkg, permission);
  await browser.close();
  browser = undefined;
  page = await connect();
  await waitFor(() => alarmDue() === 0, 10000, 'System notification opt-out left an inexact alarm scheduled');
  assert.equal(await prompt(page).count(), 0);
  record('Android-permission-revocation-cancels-alarm');
} catch (error) {
  record('failure', { reason: String(error), stack: error.stack });
  try { screenshot('failure'); } catch {}
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
}
