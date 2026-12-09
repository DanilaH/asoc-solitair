import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { androidWebView, nativeDrag, nativeTap, nativeTouch } from './pf253-android-webview.mjs';
import { once } from 'node:events';
import { inspectInitialActions } from './critical-actions-check.mjs';
import { enterOpening, savedOpeningMove } from './android-opening-checks.mjs';
import { recordAndroidTransition } from './android-transition-video.mjs';
import { installNativeFixture } from './native-canonical-fixture.mjs';

const { openingMove, openingRoute } = await import(pathToFileURL(resolve(process.env.ASOC_OPENING_ROUTE)));
const out = '.recording/issue255/issue261-opening';
const pkg = 'com.danilah.asocsolitair.debug.rc', rows = [];
mkdirSync(out, { recursive: true });
const adb = (...args) => execFileSync('adb', args, { encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024 }).trim();
const rewardedOnly = process.env.ASOC_EARLY_REWARDED_ONLY === '1';
const auditSurfaces = process.env.ASOC_AUDIT_BANNER === '1';
const recordTransitions = process.env.ASOC_FINAL_RECORD_ADS === '1';
const traceTerminal = process.env.ASOC_TRACE_AD_TERMINAL === '1';
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const record = (stage, detail = {}) => {
  rows.push({ stage, at: new Date().toISOString(), ...detail });
  writeFileSync(out + '/events.json', JSON.stringify(rows, null, 2));
};
const log = spawn('adb', ['logcat', '-T', '1', '-v', 'epoch', 'SolitaireAds:D', 'SolitaireReview:I', '*:S']);
let logs = '', browser, page;
log.stdout.on('data', data => { logs += data; writeFileSync(out + '/logcat.txt', logs); });
const phase = (text, kind, step) => new RegExp('\\b' + kind + '\\s+\\S+\\s+' + step + '(?:\\s|$)').test(text);
async function until(check, ms, reason) {
  const end = Date.now() + ms;
  do {
    const result = await check();
    if (result) return result;
    await pause(200);
  } while (Date.now() < end);
  throw Error(reason);
}
const native = (plugin, method, args = {}) => page.evaluate(({ plugin, method, args }) =>
  window.Capacitor.nativePromise(plugin, method, args), { plugin, method, args });
const status = () => native('SolitaireAds', 'status');
const saved = async () => JSON.parse((await native('SolitaireStorage', 'get', { key: 'asoc-solitaire.save.v1' })).value);
const banner = () => native('SolitaireAds', 'bannerDiagnostics');
async function connect() {
  adb('shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1');
  browser = await androidWebView(pkg, record, { outDir: out, nativeControls: true, readyTimeout: 25000 });
  page = browser.contexts().flatMap(context => context.pages()).find(p => /^https?:\/\/localhost/.test(p.url()));
  assert(page);
  await page.waitForSelector('#app[data-ready=true]', { timeout: 60000 });
}
async function capture(label) {
  const diagnostics = await banner();
  const ui = await page.evaluate(() => ({
    screen: document.querySelector('#app').dataset.screen,
    dialog: document.querySelector('dialog[open]')?.id,
    slot: document.querySelector('#banner-slot').getBoundingClientRect().toJSON(),
    panel: document.querySelector('dialog[open]')?.getBoundingClientRect().toJSON(),
    renderer: {
      dpr: devicePixelRatio,
      canvas: [...document.querySelectorAll('#game-surface canvas')].map(c => ({
        backing: [c.width,c.height], css: [c.clientWidth,c.clientHeight],
      })),
      stock: document.querySelector('#stock-count:not([hidden])')?.getBoundingClientRect().toJSON(),
    },
  }));
  if (diagnostics.visible && ui.panel) assert(ui.panel.bottom <= ui.slot.top + 0.5);
  record(label, { diagnostics, ui });
  writeFileSync(out + '/' + label + '.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { timeout: 30000, maxBuffer: 16 * 1024 * 1024 }));
  return diagnostics;
}
async function sameBanner(label, baseline, afterFullscreen = false) {
  if (afterFullscreen) await until(async () => (await banner()).visible, 8000, 'Banner not restored after fullscreen');
  const actual = await capture(label);
  assert.equal(actual.visible, true, label);
  for (const key of ['view', 'requests', 'loads']) assert.equal(actual[key], baseline[key], label + ' ' + key);
  if (!afterFullscreen) assert.equal(actual.hiddenTransitions, baseline.hiddenTransitions, label + ' native hide');
  return actual;
}
async function bannerSurfaces(baseline) {
  await nativeTap(page, '#helpers-open');
  await sameBanner('L2-helpers', baseline);
  await nativeTap(page, '#helper-return');
  await nativeTap(page, '#wallet-open');
  await sameBanner('L2-wallet', baseline);
  await nativeTap(page, '#coins-return');
  await nativeTap(page, '#menu');
  await nativeTap(page, '#levels-open');
  await page.waitForSelector('#home:not([hidden])');
  await sameBanner('L2-home', baseline);
  await nativeTap(page, '#home-play');
  const [width, height] = adb('shell', 'wm', 'size').split('\n').at(-1).match(/(\d+)x(\d+)/).slice(1).map(Number);
  const before = await page.evaluate(() => innerHeight);
  try {
    adb('shell', 'wm', 'size', `${width}x${height - 240}`);
    await page.waitForFunction(value => innerHeight < value, before);
    await sameBanner('L2-resize-height', baseline);
  } finally {
    adb('shell', 'wm', 'size', 'reset');
    await page.waitForFunction(value => Math.abs(innerHeight - value) < 1, before);
  }
  await sameBanner('L2-game-return', baseline);
}
async function finishFullscreen(kind, offset, earn = false) {
  let mostRecentControl = 0, backSent = false;
  await until(() => phase(logs.slice(offset), kind, 'show'), 30000, kind + ' actual onAdShown absent');
  const openedAt = Date.now();
  const terminalTrace = traceTerminal && kind === 'rewarded';
  let previousSample = '';
  function recordTerminal(focus, state, text) {
    const flags = Object.fromEntries(['show', 'impression', 'earned', 'dismiss', 'foreground_recovered']
      .map(step => [step, phase(text, kind, step)]));
    const sample = JSON.stringify({ focus, flags, state, backSent });
    if (sample === previousSample) return;
    previousSample = sample;
    let earnedReceipt = null;
    try {
      const receipt = JSON.parse(adb('shell', 'run-as', pkg, 'cat', 'no_backup/solitaire-earned-v1.json'));
      earnedReceipt = { id: receipt.id, attempt: receipt.attempt, dealId: receipt.dealId, placement: receipt.placement };
    } catch { /* The journal can be absent before earn or after acknowledgement. */ }
    record('rewarded-terminal-observation', { elapsedMs: Date.now() - openedAt, focus, flags, state, backSent, earnedReceipt });
  }
  try {
    await until(async () => {
      const text = logs.slice(offset);
      const focus = adb('shell', 'dumpsys', 'window').split('\n').find(row => row.includes('mCurrentFocus='))?.trim();
      if (focus?.includes('MainActivity')) {
        const state = await native('SolitaireAds', 'fullscreenState');
        if (terminalTrace) recordTerminal(focus, state, text);
        return state.foreground && state.session === 'idle' && phase(text, kind, 'dismiss');
      }
      if (terminalTrace) recordTerminal(focus, undefined, text);
      if ((!earn || phase(text, kind, 'earned')) && Date.now() - mostRecentControl >= 5000) {
        mostRecentControl = Date.now();
        for (const selector of [
          { text: /^(skip|close|пропустить|закрыть)$/i }, { desc: /^(skip|close|пропустить|закрыть)$/i },
          { res: /.*(close(?:_button|_with_padding)?|skip|button_close)$/ }, { observedDemoChrome: true },
          { observedDemoVideoAdvance: true },
        ]) {
          let control;
          try { control = await browser.nativeInfo({ pkg, enabled: true, clickable: true, ...selector }); } catch { continue; }
          if (!control || control.focusedWindow !== focus) continue;
          const b = control.bounds;
          adb('shell', 'input', 'tap', String(Math.round(b.x + b.width / 2)), String(Math.round(b.y + b.height / 2)));
          record('actual-ad-control', { kind, resource: control.res ?? '', text: control.text ?? '' });
          break;
        }
      }
      if (!backSent && (!earn || phase(text, kind, 'earned')) && Date.now() - openedAt >= 90_000 &&
          focus?.includes(pkg + '/com.yandex.mobile.ads.common.AdActivity')) {
        backSent = true;
        adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
        record('actual-sdk-system-back', { kind, earned: earn, focus });
      }
      return false;
    }, 150000, kind + ' actual terminal callback or native foreground absent');
  } catch (error) {
    if (terminalTrace) {
      const focus = adb('shell', 'dumpsys', 'window').split('\n').find(row => row.includes('mCurrentFocus='))?.trim();
      writeFileSync(out + '/rewarded-terminal-window.txt', adb('shell', 'dumpsys', 'activity', 'activities'));
      writeFileSync(out + '/rewarded-terminal.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { timeout: 15000, maxBuffer: 8 * 1024 * 1024 }));
      record('rewarded-terminal-timeout', { focus, backSent, elapsedMs: Date.now() - openedAt });
    }
    throw error;
  }
  if (earn) assert(phase(logs.slice(offset), kind, 'earned'), 'Actual rewarded callback absent');
}
async function recordSeededFullscreen(kind) {
  assert(['interstitial', 'rewarded'].includes(kind));
  const fixtures = JSON.parse(readFileSync(process.env.ASOC_FINAL_FIXTURES, 'utf8'));
  installNativeFixture(pkg, fixtures[kind], record);
  const launchStarted = Date.now();
  await connect();
  const manifest = await page.evaluate(() => fetch('/release-manifest.json').then(response => response.json()));
  assert.equal(manifest.sdkMode, 'test');
  assert.equal(manifest.androidVersionCode, 72);
  if (await page.locator('#home-play').isVisible()) await nativeTap(page, '#home-play');
  await page.locator('#result[open]').waitFor();
  const rewarded = kind === 'rewarded';
  const before = await saved();
  const beforeBanner = await until(async () => {
    const current = await banner();
    return current.loaded && current.visible ? current : false;
  }, 65000, 'The actual banner has not loaded');
  if (!rewarded) {
    // Let the normal startup spacing expire. The APK and native SDK own the policy.
    await pause(Math.max(0, 125000 - (Date.now() - launchStarted)));
  }
  await until(async () => (await status())[rewarded ? 'rewardedLoaded' : 'interstitialLoaded'],
    90000, kind + ' creative did not preload');
  const action = rewarded ? '#win-video-claim' : '#next-level';
  await page.locator('#result').evaluate(panel => Promise.allSettled(panel.getAnimations().map(animation => animation.finished)));
  await sameBanner(kind + '-before', beforeBanner);
  const offset = logs.length;
  await recordAndroidTransition(page, action, out + '/' + kind + '-transition', async () => {
    await nativeTap(page, action);
    await finishFullscreen(kind, offset, rewarded);
  });
  const after = await saved();
  assert.notEqual(after.attempt.id, before.attempt.id);
  assert.equal(openingRoute(after.attempt.dealId).level, openingRoute(before.attempt.dealId).level + 1);
  if (rewarded) {
    assert(after.profile.coins > before.profile.coins);
    assert.equal(after.platform.receipts.length, before.platform.receipts.length + 1);
  }
  await sameBanner(kind + '-after', beforeBanner, true);
  record('actual-seeded-transition-pass', { kind, from: before.attempt.dealId, to: after.attempt.dealId,
    video: kind + '-transition.mp4' });
}

async function recordCleanOpening() {
  const launchStarted = Date.now();
  try { await connect(); }
  catch (error) {
    if (!String(error).includes('waiting for locator')) throw error;
    record('reattach-existing-profile', { reason: 'WebView ready timeout; one restart with all app data retained' });
    adb('shell', 'am', 'force-stop', pkg);
    await pause(1000);
    await connect();
  }
  const manifest = await page.evaluate(() => fetch('/release-manifest.json').then(response => response.json()));
  assert.equal(manifest.sdkMode, 'test');
  assert.equal(manifest.issuancePolicy.start, 1);
  const initial = await saved();
  assert.equal(initial.platform?.completedCampaign.length ?? 0, 0);
  assert.equal(initial.attempt.telemetry?.started ?? false, false);
  assert.equal(initial.attempt.undo.length, 0);
  assert.equal(openingRoute(initial.attempt.dealId).level, 1);
  assert.equal((await native('SolitaireEngagement', 'prepareReview')).status, 'unsupported_channel');
  if (process.env.ASOC_POSTPLAYTEST_OPENING === '1') {
    const remote = '/sdcard/solitaire269-opening.mp4';
    adb('shell', 'rm', '-f', remote);
    const recorder = spawn('adb', ['shell', 'echo $$; exec screenrecord --size 540x1200 --time-limit 80 ' + remote]);
    const stopped = once(recorder, 'exit');
    let pid;
    try {
      const ready = await Promise.race([once(recorder.stdout, 'data'), pause(5000).then(() => [])]);
      pid = String(ready[0] ?? '').match(/^\s*(\d+)/)?.[1];
      assert(pid, 'BLOCKED_DEVICE: Android screenrecord could not start');
      await enterOpening(page, nativeTap);
      await page.waitForSelector('#game-root[data-teaching-gesture="drag"]');
      await pause(250);
      await capture('269-L1-hand-before-any-field-touch');
      assert.deepEqual((await saved()).attempt.board, initial.attempt.board);
      const route = openingRoute(initial.attempt.dealId);
      for (let index = 0; index < route.actions; index++) {
        const before = await saved();
        const move = openingMove(before, await page.locator('#game-root').boundingBox(), index);
        if (!index && move.points.length === 2) await nativeDrag(page, ...move.points);
        else for (const point of move.points) await nativeTouch(page, point.x, point.y);
        await until(async () => savedOpeningMove(before, await saved(), move.board), 10000, 'Missing accepted L1 action ' + index);
        if (move.points.length === 1) await pause(390);
      }
      await page.waitForSelector('#result[open][data-victory="running"]');
      await page.waitForSelector('#result[data-victory="running"]', { state: 'hidden' });
      const won = await saved();
      assert.equal(won.attempt.board.phase, 'won');
      assert.equal(await page.locator('#coins').textContent(), String(won.profile.coins));
      await capture('269-L1-victory-final');
      const [next] = await inspectInitialActions(page, ['#next-level'], { interiorOnly: true });
      assert(next.passed, JSON.stringify(next));
      await nativeTouch(page, next.rect.x + next.rect.width / 2, next.rect.y + next.rect.height / 2);
      await until(async () => openingRoute((await saved()).attempt.dealId).level === 2, 12000, 'Raw Next did not reach L2');
      assert.equal((await saved()).profile.coins, won.profile.coins);
      record('269-clean-L1-native-PASS', { exactCommit: manifest.commit, boardPreservedUntilInput: true, payout: won.profile.coins });
    } finally {
      if (pid && recorder.exitCode === null) adb('shell', 'kill', '-INT', pid);
      else if (recorder.exitCode === null) recorder.kill();
      await stopped;
      if (pid) adb('pull', remote, out + '/269-clean-L1-victory.mp4');
    }
    return;
  }
  await enterOpening(page, nativeTap);
  record('clean-L1-board', { initialLevel: openingRoute(initial.attempt.dealId).level });
  await nativeTap(page, '#menu');
  const options = page.locator('#pause-options');
  if (!await options.evaluate(element => element.open)) {
    await page.locator('#pause-options summary').click({ trial: true });
    await nativeTap(page, '#pause-options summary');
  }
  const reduce = page.locator('#reduced');
  await reduce.click({ trial: true });
  if (await reduce.isChecked() === recordTransitions) await nativeTap(page, reduce);
  await page.waitForFunction(expected => document.documentElement.dataset.reduced === String(expected), !recordTransitions);
  await nativeTap(page, '#settings-done');
  const initialStatus = await until(async () => {
    const s = await status();
    return s.rewardedLoaded && (rewardedOnly || s.interstitialLoaded) ? s : false;
  }, 90000, 'Initial actual SDK preload did not become ready');
  record('initial-preload-ready', { initialStatus, seconds: (Date.now() - launchStarted) / 1000 });
  let shownInterstitial = false, earnedReward = false, shownCoffee = false, persistentBanner, lessonCaptured = false;
  for (let level = 1; level <= 8; level++) {
    const initial = await saved(), route = openingRoute(initial.attempt.dealId);
    assert.equal(route.level, level);
    if (!rewardedOnly && level === 2) {
      const loaded = await until(async () => {
        const b = await banner();
        return b.loaded && b.visible ? b : false;
      }, 65000, 'L2 actual banner unavailable');
      const inGame = await capture('L2-game');
      assert.equal(inGame.view, loaded.view);
      await nativeTap(page, '#menu');
      const settings = await capture('L2-settings');
      assert.equal(settings.view, loaded.view);
      assert.equal(settings.requests, loaded.requests);
      assert(settings.visible);
      const [done] = await inspectInitialActions(page, ['#settings-done'], { interiorOnly: true });
      assert(done.passed, JSON.stringify(done));
      await nativeTouch(page, done.rect.x + done.rect.width / 2, done.rect.y + done.rect.height / 2);
      if (auditSurfaces) {
        await nativeTap(page, '#menu');
        await bannerSurfaces(loaded);
        persistentBanner = loaded;
      }
    }
    for (let i = 0; i < route.actions; i++) {
      const lesson = page.locator('#learn-rule[open] .primary[data-lesson-close]');
      if (persistentBanner && !lessonCaptured && (await lesson.isVisible() || await page.locator('#lesson-note').isVisible())) {
        await sameBanner('banner-lesson-L' + level, persistentBanner);
        lessonCaptured = true;
      }
      if (await lesson.isVisible()) await nativeTap(page, lesson);
      await page.waitForSelector('#game-root[data-dealing="0"]');
      const before = await saved(), bounds = await page.locator('#game-root').boundingBox();
      const move = openingMove(before, bounds, i);
      const missing = 'Accepted board command absent on L' + level + ' action ' + (i + 1);
      let accepted = false;
      for (let input = 0; input < 2 && !accepted; input++) {
        const offset = logs.length;
        for (const point of move.points) await nativeTouch(page, point.x, point.y);
        accepted = await until(async () => {
          if (savedOpeningMove(before, await saved(), move.board)) return 'committed';
          const ad = logs.slice(offset);
          return phase(ad, 'interstitial', 'reserved') || phase(ad, 'interstitial', 'show') ?
            'fullscreen' : false;
        }, 10000, missing) === 'committed';
        if (accepted) await pause(400);
        if (!accepted || phase(logs.slice(offset), 'interstitial', 'reserved') ||
            phase(logs.slice(offset), 'interstitial', 'show')) {
          await until(() => phase(logs.slice(offset), 'interstitial', 'show') ||
            phase(logs.slice(offset), 'interstitial', 'reservation_released'), 10000, 'Coffee reservation did not settle');
          if (phase(logs.slice(offset), 'interstitial', 'show')) {
            await finishFullscreen('interstitial', offset);
            if (persistentBanner) persistentBanner = await sameBanner('banner-after-coffee', persistentBanner, true);
            shownCoffee = true;
            record('natural-coffee', { level });
          }
          const after = await saved();
          accepted = savedOpeningMove(before, after, move.board);
          if (!accepted) {
            assert.deepEqual(after.attempt, before.attempt, 'Fullscreen recovery must preserve the uncommitted attempt');
            record('opening-input-interrupted-by-fullscreen', { level, action: i + 1, attempt: before.attempt.id });
          }
        }
      }
      assert(accepted, missing);
    }
    await page.waitForSelector('#result[open]');
    if (persistentBanner && level === 2) await sameBanner('L2-result', persistentBanner);
    record('natural-win', { level, dealId: initial.attempt.dealId });
    if ((rewardedOnly || shownInterstitial) && !earnedReward) {
      const button = page.locator('#win-video-offers button:visible').first();
      if (await button.isVisible()) {
        await until(async () => (await status()).rewardedLoaded, 45000, 'Cached rewarded creative unavailable');
        const start = logs.length, before = await saved();
        let expectedGrant;
        async function watchReward() {
          if (auditSurfaces) {
            const label = await button.getAttribute('aria-label');
            const factor = Number(label?.match(/×([35])/u)?.[1]);
            assert([3,5].includes(factor), 'Loaded CTA needs an explicit multiplier');
            expectedGrant = before.attempt.victory.tierBase * (factor - 1);
            assert(label.includes(`всего ${before.attempt.payout.reduce((sum, grant) => sum + grant.coins, expectedGrant)} монет`));
            const actions = await inspectInitialActions(page, ['#win-video-claim','#next-level'], { interiorOnly: true });
            assert(actions.every(action => action.passed), JSON.stringify(actions));
            await sameBanner('ready-video-L' + level, persistentBanner);
            const {rect} = actions[0];
            await nativeTouch(page, rect.x + rect.width / 2, rect.y + rect.height / 2);
          } else await nativeTap(page, button);
          await finishFullscreen('rewarded', start, true);
        }
        if (recordTransitions) {
          await button.waitFor({ state: 'visible' });
          await capture('rewarded-video-button');
          await recordAndroidTransition(page, '#win-video-claim', out + '/rewarded-transition', watchReward);
        } else await watchReward();
        const settled = await until(async () => {
          const state = await saved();
          return state.profile.coins > before.profile.coins && (state.platform?.receipts.length ?? 0) === (before.platform?.receipts.length ?? 0) + 1 ? state : false;
        }, 10000, 'Saved rewarded grant absent');
        if (expectedGrant !== undefined) assert.equal(settled.profile.coins - before.profile.coins, expectedGrant);
        record('actual-early-grant', { level, coins: settled.profile.coins - before.profile.coins, receipts: 1 });
        await until(async () => (await status()).rewardedLoaded, 65000, 'Rewarded preload did not refill after the grant');
        assert(phase(logs.slice(start), 'rewarded', 'loaded'));
        earnedReward = true;
        const returnedBanner = persistentBanner ? await sameBanner('rewarded-return', persistentBanner, true) : await capture('rewarded-return');
        if (process.env.ASOC_VERIFY_NEXT_AFTER_REWARD === '1') {
          assert(returnedBanner.visible);
          assert.equal(before.attempt.board.phase, 'won');
          const nextStart = logs.length;
          const nextSave = async () => {
            const state = await saved();
            return state.attempt.id !== before.attempt.id && state;
          };
          // The ordinary victory video advances automatically after committing its reward.
          // If a presentation returns to the result, exercise the same real Next control.
          const automatic = await until(nextSave, 5000, 'No automatic advance').catch(() => false);
          let advanced = automatic;
          if (!advanced) {
            await page.waitForSelector('#result[open] #next-level:enabled');
            await nativeTap(page, '#next-level');
            advanced = await until(async () => {
              if (phase(logs.slice(nextStart), 'interstitial', 'show')) await finishFullscreen('interstitial', nextStart);
              return nextSave();
            }, 35000, 'Next did not save a new attempt after the earned reward');
          }
          assert.equal(openingRoute(advanced.attempt.dealId).level, level + 1);
          assert.equal(advanced.profile.coins, settled.profile.coins);
          assert.deepEqual(advanced.platform?.receipts, settled.platform?.receipts);
          await page.waitForSelector('#game-root[data-dealing="0"]');
          await sameBanner('next-after-reward-banner', returnedBanner, phase(logs.slice(nextStart), 'interstitial', 'show'));
          record('actual-next-after-reward', { from: level, to: level + 1, completion: automatic ? 'automatic' : 'next', coins: advanced.profile.coins,
            receipts: advanced.platform?.receipts.length });
        }
        break;
      }
    }
    if (!rewardedOnly && (level === 3 || level >= 5 && !shownInterstitial)) {
      const lastShow = (await saved()).platform?.lastFullscreenAt ?? 0;
      await pause(Math.max(0, 125000 - (Date.now() - Math.max(launchStarted, lastShow))));
    }
    if (level === 8) break;
    const offset = logs.length;
    async function advance() {
      await nativeTap(page, '#next-level');
      await until(async () => {
        if (phase(logs.slice(offset), 'interstitial', 'show')) {
          await finishFullscreen('interstitial', offset);
          if (persistentBanner) persistentBanner = await sameBanner('banner-after-transition', persistentBanner, true);
          shownInterstitial = true;
          return true;
        }
        return (await saved()).attempt.id !== initial.attempt.id;
      }, 35000, 'Actual continuation did not advance');
    }
    if (recordTransitions && !shownInterstitial && level >= 2) {
      await recordAndroidTransition(page, '#next-level', out + '/next-L' + level, advance);
      if (shownInterstitial) record('recorded-transition-interstitial', { level, video: 'next-L' + level + '.mp4' });
    } else await advance();
    if (shownInterstitial) await until(async () => (await status()).interstitialLoaded, 65000, 'Interstitial preload did not refill');
    await until(async () => (await saved()).attempt.id !== initial.attempt.id, 15000, 'Continuation after fullscreen absent');
    if (persistentBanner && level === 2) await sameBanner('L3-after-next', persistentBanner);
    const gates = await page.evaluate(() => JSON.parse(localStorage.getItem('solitaire.test.diagnostics.v1') ?? '[]')
      .filter(row => row.stage === 'show_denied').slice(-4));
    record('actual-next', { from: level, shownInterstitial, shownCoffee, gates });
  }
  if (!rewardedOnly) assert(shownInterstitial, 'No transition interstitial observed during ordinary L1–8');
  assert(earnedReward, 'No victory rewarded grant observed during ordinary L1–8');
  if (auditSurfaces) assert(lessonCaptured, 'No tutorial overlay or inline lesson was observed with the banner');
  const beforeRestart = await saved();
  await browser.close(); browser = undefined;
  adb('shell', 'am', 'force-stop', pkg);
  await connect();
  const afterRestart = await saved();
  if (process.env.ASOC_ANALYTICS_CAPTURE === '1') {
    // Keep product-produced entries distinct from the optional transport probe.
    // In a keyless APK the SDK is disabled, so replay only actual pending rows
    // through the real whitelist without acknowledging or consuming them.
    const result = await page.evaluate(async () => {
      const call = (method, options) => window.Capacitor.nativePromise('SolitaireAnalytics', method, options);
      const saved = await window.Capacitor.nativePromise('SolitaireStorage', 'get', { key: 'asoc-solitaire.save.v1' });
      const journal = JSON.parse(saved.value).analyticsJournal ?? { dropped: 0, pending: [] };
      const transport = await call('deliveryStatus', {});
      const rows = [];
      if (!transport.configured) for (const { id, event, params } of journal.pending) {
        rows.push({ id, event, result: await call('report', { id, event, params }) });
      }
      return { transport, pending: journal.pending.map(({ id, event }) => ({ id, event })), dropped: journal.dropped, rows };
    });
    writeFileSync(out + '/analytics-delivery.json', JSON.stringify(result, null, 2));
    record('analytics-delivery', { configured: result.transport.configured, pending: result.pending.length, dropped: result.dropped });
  }
  assert.equal(afterRestart.attempt.id, beforeRestart.attempt.id);
  assert.deepEqual(afterRestart.profile, beforeRestart.profile);
  assert.deepEqual(afterRestart.platform?.receipts, beforeRestart.platform?.receipts);
  record('actual-opening-pass');
}

const seededFullscreen = process.env.ASOC_FINAL_SEEDED_FULLSCREEN;
try {
  if (seededFullscreen) await recordSeededFullscreen(seededFullscreen);
  else await recordCleanOpening();
} catch (error) {
  record('failure', { reason: String(error) });
  process.exitCode = 1;
} finally {
  log.kill();
  if (browser) await Promise.race([browser.close().catch(() => {}), pause(5000)]);
  process.exit(process.exitCode ?? 0);
}
