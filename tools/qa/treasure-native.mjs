import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { androidWebView, dismissImmersiveHelp } from './pf253-android-webview.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const out = '.recording/issue266/android';
const events = [];
const permission = 'android.permission.POST_NOTIFICATIONS';
const prefs = 'shared_prefs/solitaire_daily_notification_v1.xml';
mkdirSync(out, { recursive: true });
const record = (stage, data = {}) => {
  events.push({ stage, ...data, at: new Date().toISOString() });
  writeFileSync(out + '/events.json', JSON.stringify(events, null, 2));
};
const fixture = JSON.parse(readFileSync('.recording/issue266/native-fixture.json', 'utf8'));
const log = spawn('adb', ['logcat', '-T', '1', '-v', 'epoch', 'SolitaireAds:D', 'SolitaireAnalytics:I', '*:S']);
let logs = '', browser, page, recorder, recorderPid, recordingEnded;
const remote = '/sdcard/solitaire-266.mp4';
log.stdout.on('data', data => { logs += data; writeFileSync(out + '/logcat.txt', logs); });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(get, maxMs, message) {
  const end = Date.now() + maxMs;
  do {
    const result = await get();
    if (result) return result;
    await delay(330);
  } while (Date.now() < end);
  throw Error(message);
}
const native = (plugin, method, args = {}) => page.evaluate(({ plugin, method, args }) =>
  window.Capacitor.nativePromise(plugin, method, args), { plugin, method, args });
const saved = async () => JSON.parse((await native('SolitaireStorage', 'get', { key: 'asoc-solitaire.save.v1' })).value);
const phase = (offset, step) => new RegExp('\\brewarded treasure-step ' + step + '(?:\\s|$)').test(logs.slice(offset));
const focus = () => adb('shell', 'dumpsys', 'window').split('\n').find(row => row.includes('mCurrentFocus='))?.trim();
async function nativeTap(page, target) {
  const locator = typeof target === 'string' ? page.locator(target) : target;
  await locator.waitFor({ state: 'visible', timeout: 12000 });
  assert(await locator.isEnabled(), 'Actual Android target was disabled');
  await locator.scrollIntoViewIfNeeded();
  const point = await locator.evaluate(element => {
    const r = element.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    return { x, y, viewport: innerWidth, hit: element.contains(document.elementFromPoint(x, y)) };
  });
  assert(point.hit && point.viewport > 0, 'Android target center is obstructed');
  const view = await browser.nativeInfo({ pkg, res: pkg + ':id/webview' });
  const scale = view.bounds.width / point.viewport;
  assert(Number.isFinite(scale) && scale > 0);
  const window = focus();
  assert(window === view.focusedWindow && window.includes(pkg + '/com.danilah.asocsolitair.MainActivity'),
    'Android game window lost focus before touch');
  const x = Math.round(view.bounds.x + scale * point.x), y = Math.round(view.bounds.y + scale * point.y);
  record('Android touch', { target: typeof target === 'string' ? target : 'labelled control', x, y });
  adb('shell', 'input', 'tap', String(x), String(y));
}
const alarm = () => {
  try { return Number(adb('shell', 'run-as', pkg, 'cat', prefs).match(/name="treasureDue" value="(\d+)"/)?.[1] ?? 0); }
  catch { return 0; }
};
const screenshot = label => writeFileSync(out + '/' + label + '.png',
  execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 16 * 1024 * 1024, timeout: 15000 }));
async function connect() {
  adb('shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1');
  let readySince = 0;
  await until(async () => {
    const window = focus();
    if (window?.includes('ImmersiveModeConfirmation')) {
      readySince = 0;
      await dismissImmersiveHelp(out, record);
      return false;
    }
    if (!window?.includes(pkg + '/com.danilah.asocsolitair.MainActivity')) {
      readySince = 0;
      return false;
    }
    let pid;
    try { pid = adb('shell', 'pidof', pkg); } catch { return false; }
    if (!/^\d+$/.test(pid) || !adb('shell', 'cat', '/proc/net/unix').includes('@webview_devtools_remote_' + pid)) return false;
    readySince ||= Date.now();
    return Date.now() - readySince >= 1500;
  }, 60000, 'Game focus and WebView socket did not become ready after SystemUI');
  browser = await androidWebView(pkg, record, { outDir: out, nativeControls: true });
  page = browser.contexts().flatMap(context => context.pages()).find(view => /^https?:\/\/localhost/.test(view.url()));
  assert(page);
  await page.waitForSelector('#app[data-ready=true]', { timeout: 60000 });
}
async function startRecording() {
  adb('shell', 'rm', '-f', remote);
  recorder = spawn('adb', ['shell', 'echo $$; exec screenrecord --size 540x1200 --bit-rate 3000000 --time-limit 180 ' + remote]);
  recordingEnded = once(recorder, 'exit');
  const [data] = await once(recorder.stdout, 'data');
  recorderPid = String(data).match(/^\s*(\d+)/)?.[1];
  assert(recorderPid, 'No Android recording process');
  await until(() => { try { return Number(adb('shell', 'stat', '-c', '%s', remote)) > 1024; } catch { return false; } }, 20000, 'Android video did not start');
}
async function finishRewarded(offset) {
  await until(() => phase(offset, 'show'), 30000, 'SDK did not show Treasure video');
  await until(() => phase(offset, 'earned'), 95000, 'SDK did not earn Treasure receipt');
  let lastTap = 0;
  await until(async () => {
    const window = focus();
    if (window?.includes('MainActivity')) {
      if (!phase(offset, 'dismiss')) return false;
      const state = await native('SolitaireAds', 'fullscreenState');
      return state.foreground && state.session === 'idle';
    }
    if (!window?.includes(pkg + '/com.yandex.mobile.ads.common.AdActivity') || Date.now() - lastTap < 2500) return false;
    lastTap = Date.now();
    const close = /^(close|skip|закрыть|пропустить)$/i;
    for (const selector of [{ text: close }, { desc: close }, { res: /.*(close(?:_button|_with_padding)?|skip|button_close)$/ },
      { observedDemoChrome: true }, { observedDemoVideoAdvance: true }]) {
      const control = await browser.nativeInfo({ pkg, clickable: true, ...selector }).catch(() => undefined);
      if (!control || control.focusedWindow !== focus()) continue;
      const { x, y, width, height } = control.bounds;
      adb('shell', 'input', 'tap', String(Math.round(x + width / 2)), String(Math.round(y + height / 2)));
      record('SDK control', { label: control.desc ?? control.text ?? control.observation });
      break;
    }
    return false;
  }, 150000, 'SDK did not dismiss and return Android focus');
}

try {
  installNativeFixture(pkg, fixture, record);
  adb('shell', 'pm', 'grant', pkg, permission);
  await connect();
  const manifest = await page.evaluate(() => fetch('/release-manifest.json').then(response => response.json()));
  assert.equal(manifest.commit, process.env.ASOC_QA_APK_COMMIT);
  assert.equal(manifest.androidVersionCode, 84);
  assert.equal(manifest.sdkMode, 'test');
  assert.equal(alarm(), 0);
  const intro = page.locator('#treasure-intro[open]');
  record('Startup surface', await page.evaluate(() => ({
    focused: document.hasFocus(), visible: !document.hidden, home: !document.querySelector('#home').hidden,
    dialog: document.querySelector('dialog[open]')?.id,
  })));
  if (!await intro.waitFor({ timeout: 7000 }).then(() => true).catch(() => false)) {
    const boot = await saved();
    assert(!boot.events?.treasure?.introSeen, 'Intro was saved without an observable presentation');
    // System immersive guidance may overlap the cold-start Home. Enter Home
    // through normal game navigation once the Android window is available.
    if (await page.locator('#home-play').isVisible()) await nativeTap(page, '#home-play');
    await page.waitForSelector('#game-root[data-dealing="0"]');
    await nativeTap(page, '#menu');
    await nativeTap(page, '#levels-open');
    await intro.waitFor({ timeout: 15000 });
    record('Intro on first safe Home navigation');
  }
  if (process.env.ASOC_TREASURE_RECORD === '1') await startRecording();
  screenshot('treasure-intro');
  await nativeTap(page, '#treasure-intro-open');
  await page.locator('#treasure-path[open]').waitFor();
  const initial = await saved(), initialPeriod = initial.events.treasure.current;
  assert.equal(await page.locator('.treasure-stop').count(), 9);
  record('Treasure map opened on Android', { week: initialPeriod.start });
  screenshot('treasure-start');
  await nativeTap(page, '#treasure-path [data-close]');
  await nativeTap(page, '#menu');
  if (!await page.locator('#pause-options').evaluate(el => el.open)) await nativeTap(page, '#pause-options summary');
  await nativeTap(page, page.getByLabel('Напоминать о Пути сокровищ'));
  await until(() => alarm() === initialPeriod.end - 24 * 60 * 60 * 1000, 15000, 'Actionable opt-in did not schedule the actual reminder');
  record('Native alarm scheduled at T-24h', { due: alarm() });
  await nativeTap(page, '#settings-done');
  await nativeTap(page, '#shortcut-treasure');
  const claim = '#treasure-claim';
  await nativeTap(page, claim);
  await until(async () => (await saved()).events.treasure.current.step === 1, 10000, 'S1 free remained uncommitted');
  await until(() => alarm() === 0, 15000, 'An ad-only next step left a reminder scheduled');
  record('Native alarm canceled after the free step');
  const prior = await saved(), offset = logs.length;
  await page.waitForFunction(() => !document.querySelector('#treasure-claim').disabled, {}, { timeout: 90000 });
  await nativeTap(page, claim);
  await finishRewarded(offset);
  assert(phase(offset, 'impression'));
  const earned = await until(async () => {
    const value = await saved();
    return value.events.treasure.current.step === 2 ? value : false;
  }, 20000, 'Native earned right did not commit S2');
  assert.equal(earned.platform.receipts.length, prior.platform.receipts.length + 1);
  const checkReward = (before, after, reward) => {
    for (const resource of ['coins', 'hints', 'undos', 'jokers'])
      assert.equal(after.profile[resource] - before.profile[resource], reward[resource] ?? 0);
  };
  checkReward(prior, earned, initialPeriod.config.steps[1].reward);
  record('Rewarded receipt committed', { receipt: earned.platform.receipts.at(-1) });
  await page.locator('#treasure-path[open]').waitFor();
  await nativeTap(page, claim);
  await until(async () => (await saved()).events.treasure.current.step === 3, 10000, 'S3 was not committed');
  const beforeGift = await saved();
  assert.equal(beforeGift.events.treasure.current.progress, 4);
  await nativeTap(page, claim);
  const afterGift = await until(async () => {
    const value = await saved();
    return value.events.treasure.current.gift === 1 ? value : false;
  }, 10000, 'G1 was not committed');
  assert.equal(afterGift.events.treasure.current.progress, 0);
  checkReward(beforeGift, afterGift, initialPeriod.config.gifts[0].reward);
  record('Native S1, S2 earned, S3 and G1 passed', { week: initialPeriod.start, receipt: earned.platform.receipts.at(-1) });
  screenshot('treasure-after-first-chest');
  await browser.close();
  browser = undefined;
  adb('shell', 'am', 'force-stop', pkg);
  await connect();
  const restored = await saved();
  assert.deepEqual(restored.profile, afterGift.profile);
  assert.deepEqual(restored.events.treasure, afterGift.events.treasure);
  assert.deepEqual(restored.platform.receipts, afterGift.platform.receipts);
  record('Restart retained grants and consumed rights');
} catch (error) {
  let currentFocus;
  try { currentFocus = focus(); } catch { /* Preserve the original failure if adb also went offline. */ }
  record('failure', { why: String(error), focus: currentFocus });
  try { screenshot('failure'); } catch { /* The system transport may be unavailable. */ }
  process.exitCode = 1;
} finally {
  if (recorderPid && recorder.exitCode === null) {
    try { adb('shell', 'kill', '-INT', recorderPid); } catch { /* A timed recorder may already have stopped. */ }
  }
  if (recordingEnded) {
    await recordingEnded;
    try { adb('pull', remote, out + '/treasure-flow.mp4'); } catch { process.exitCode = 1; }
  }
  if (browser) await browser.close().catch(() => {});
  log.kill();
}
