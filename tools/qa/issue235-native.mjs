import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { androidWebView, nativeTap, nativeTouch } from './pf253-android-webview.mjs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { recordAndroidTransition } from './android-transition-video.mjs';
import { inspectInitialActions } from './critical-actions-check.mjs';
import { savedOpeningMove } from './android-opening-checks.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const out = '.recording/issue255/issue235';
const { openingMove } = await import(pathToFileURL(resolve(process.env.ASOC_OPENING_ROUTE)));
const fixture = JSON.parse(readFileSync(process.env.ASOC_NATIVE_FIXTURES, 'utf8')).collection235;
const rows = [];
mkdirSync(out, { recursive: true });
function record(stage, details = {}) {
  rows.push({ stage, ...details });
  writeFileSync(out + '/events.json', JSON.stringify(rows, null, 2));
}
let browser, page;
const native = (plugin, method, args = {}) => page.evaluate(({ plugin, method, args }) =>
  window.Capacitor.nativePromise(plugin, method, args), { plugin, method, args });
const saved = async () => JSON.parse((await native('SolitaireStorage', 'get', { key: 'asoc-solitaire.save.v1' })).value);
const banner = () => native('SolitaireAds', 'bannerDiagnostics');
async function until(check, timeout, reason) {
  const deadline = Date.now() + timeout;
  do {
    const result = await check();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 160));
  } while (Date.now() < deadline);
  throw Error(reason);
}
async function screenshot(name) {
  writeFileSync(out + '/' + name + '.png', execFileSync('adb', ['exec-out', 'screencap', '-p'], { timeout: 30000, maxBuffer: 8 * 1024 * 1024 }));
}
async function recordScreen(name, play) {
  const remote = '/sdcard/solitaire-235-' + name + '.mp4';
  adb('shell', 'rm', '-f', remote);
  const recorder = spawn('adb', ['shell', 'echo $$; exec screenrecord --size 540x1200 --bit-rate 3500000 --time-limit 90 ' + remote]);
  const exited = once(recorder, 'exit');
  let pid;
  try {
    const [first] = await once(recorder.stdout, 'data');
    pid = String(first).match(/^\s*(\d+)/)?.[1];
    assert(pid);
    await play();
  } finally {
    if (pid && recorder.exitCode === null) adb('shell', 'kill', '-INT', pid);
    await exited;
    adb('pull', remote, out + '/' + name + '.mp4');
    adb('shell', 'rm', '-f', remote);
  }
}
async function surface(label, critical, originalBanner) {
  const box = await page.evaluate(() => {
    const scene = document.querySelector('dialog[open]') || document.querySelector('#home');
    return { active: scene.id, width: innerWidth, height: innerHeight,
      panel: scene.getBoundingClientRect().toJSON(),
      banner: document.querySelector('#banner-slot').getBoundingClientRect().toJSON(),
      scroll: scene.scrollHeight, client: scene.clientHeight };
  });
  const diagnostics = await banner();
  assert(diagnostics.visible);
  for (const key of ['view', 'requests', 'loads', 'hiddenTransitions']) assert.equal(diagnostics[key], originalBanner[key], label + ' · ' + key);
  assert(box.panel.bottom <= box.banner.top + 1, label + ' overlaps the banner');
  assert(box.scroll <= box.client + 1, label + ' scrolls');
  for (const check of await inspectInitialActions(page, critical, { interiorOnly: true })) assert(check.passed, JSON.stringify(check));
  record(label, { box, diagnostics });
  await screenshot(label);
}

try {
  installNativeFixture(pkg, fixture.save, record);
  adb('shell', 'am', 'start', '-W', '-n', pkg + '/com.danilah.asocsolitair.MainActivity');
  browser = await androidWebView(pkg, record, { outDir: out, nativeControls: true, readyTimeout: 45000 });
  page = browser.contexts().flatMap(context => context.pages()).find(item => /^https?:\/\/localhost/.test(item.url()));
  assert(page);
  await page.waitForSelector('#app[data-ready=true]', { timeout: 60000 });
  if (await page.locator('#daily-reminder-dialog[open]').isVisible()) await nativeTap(page, '#daily-reminder-decline');
  const first = await saved();
  assert.equal(first.events.collections.campaign.legacy, 9);
  const originalBanner = await until(async () => { const b = await banner(); return b.visible && b.loaded && b; }, 65000, 'Native banner unavailable');
  await recordScreen('01-home-and-tabs', async () => {
    await surface('home', ['#home-play', '#menu-events', '#menu-collection'], originalBanner);
    await nativeTap(page, '#menu-events');
    await surface('events', ['#events-inbox', '#events-view-all'], originalBanner);
    await nativeTap(page, '#menu-collection');
    await surface('collection', ['#collection-open', '#collection-gallery-open'], originalBanner);
    await nativeTap(page, '#menu-home');
  });
  await nativeTap(page, '#home-play');
  await page.waitForSelector('#play-screen:not([hidden])');
  await page.waitForSelector('#game-root[data-dealing="0"]');
  await recordScreen('02-last-move-larets', async () => {
    const before = await saved(), bounds = await page.locator('#game-root').boundingBox();
    const move = openingMove(before, bounds, fixture.lastMove);
    for (const point of move.points) await nativeTouch(page, point.x, point.y);
    await until(async () => savedOpeningMove(before, await saved(), move.board), 12000, 'No committed winning move');
    await page.waitForSelector('#result[data-larets][open]');
    const manifest = await page.evaluate(() => fetch('/release-manifest.json').then(response => response.json()));
    if (manifest.androidVersionCode >= 86) {
      await page.waitForSelector('#result[data-victory="running"]');
      await page.waitForSelector('#result[data-victory="running"]', { state: 'hidden' });
      const chest = page.locator('#result .result-star > img');
      assert(await chest.isVisible());
      assert.match(await chest.getAttribute('src'), /larets-open\.webp$/);
      record('larets-chest-frame', { artwork: await chest.getAttribute('src') });
    } else {
      const hinge = await page.evaluate(() => getComputedStyle(document.querySelector('#result .chest-lid')).animationName);
      assert.equal(hinge, 'larets-hinge');
      record('larets-hinge', { animation: hinge });
    }
    await surface('larets', ['#larets-puzzles', '#next-level'], originalBanner);
  });
  const won = await saved();
  assert.equal(won.events.collections.campaign.wins.length, 10);
  await recordScreen('03-puzzle-reveal-and-return', async () => {
    await nativeTap(page, '#larets-puzzles');
    await surface('album-open', ['#collection-part-0', '#collection-album .secondary'], originalBanner);
    assert.equal(await page.evaluate(() => document.querySelector('#collection-balance b')?.textContent), '20');
    await nativeTap(page, '#collection-part-0');
    await page.waitForFunction(() => document.querySelector('#collection-balance b')?.textContent === '19');
    await page.waitForTimeout(650);
    await screenshot('fragment-1');
    await nativeTap(page, '#collection-album .secondary');
    await page.waitForSelector('#result[data-larets][open]');
    assert.equal((await saved()).profile.coins, won.profile.coins);
    assert.equal((await saved()).events.collections.campaign.wins.length, 10);
    assert.equal(await page.evaluate(() => document.querySelector('#result').matches('[data-chest-motion],[data-victory]')), false);
    await surface('larets-return', ['#larets-puzzles', '#next-level'], originalBanner);
  });
  await page.evaluate(attemptId => {
    const cap = window.Capacitor;
    const send = cap.nativePromise;
    cap.nativePromise = function (plugin, method, args) {
      if (plugin === 'SolitaireStorage' && method === 'set' && args.key === 'asoc-solitaire.save.v1' &&
        JSON.parse(args.value).attempt.id !== attemptId) {
        cap.nativePromise = send;
        return Promise.reject(new Error('Injected transition storage failure'));
      }
      return send.apply(this, arguments);
    };
  }, won.attempt.id);
  const nextRect = await page.locator('#next-level').boundingBox();
  await nativeTap(page, '#next-level');
  await page.waitForSelector('#result-continue-error:not([hidden])');
  assert.match(await page.locator('#result-continue-error').textContent(), /Не удалось сохранить переход/);
  const errorRect = await page.locator('#next-level').boundingBox();
  assert(errorRect && nextRect);
  for (const key of ['x', 'y', 'width', 'height']) {
    assert(Math.abs(errorRect[key] - nextRect[key]) <= 1.01,
      `Continue moved after the storage error: ${key} ${nextRect[key]} -> ${errorRect[key]}`);
  }
  assert.equal((await saved()).attempt.id, won.attempt.id);
  adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
  await until(() => {
    const focus = adb('shell', 'dumpsys', 'window').toString().split('\n').find(line => line.includes('mCurrentFocus='));
    return focus && !focus.includes(pkg);
  }, 8000, 'App did not lose native window focus');
  adb('shell', 'am', 'start', '-W', '-n', pkg + '/com.danilah.asocsolitair.MainActivity');
  await until(async () => {
    const b = await banner();
    return b.visible && b.foreground && b.focused;
  }, 15000, 'Banner and focus did not return to the same activity');
  await page.waitForSelector('#result-continue-error:not([hidden])');
  assert.equal((await saved()).profile.coins, won.profile.coins);
  await screenshot('larets-save-error-after-foreground');
  record('larets-save-failure-after-foreground', { attempt: won.attempt.id, coins: won.profile.coins, nextRect });
  // Independently check continuity of the existing atomic next-deal handoff.
  await recordAndroidTransition(page, '#next-level', out + '/04-larets-to-next', () => nativeTap(page, '#next-level'));
  const transport = await native('SolitaireAnalytics', 'deliveryStatus');
  const sources = ['collection_migration', 'collection_first_clear', 'collection_fragment'];
  const journal = (await saved()).analyticsJournal ?? { pending: [] };
  if (!transport.configured) {
    // Keyless RCs freeze the outbox after the first disabled response. Verify the
    // committed rows against the native contract without consuming the outbox.
    for (const row of journal.pending.filter(row => sources.includes(row.params.source) ||
      row.id === 'collection:fragment:A01-01:1')) {
      const response = await native('SolitaireAnalytics', 'report', { id: row.id, event: row.event, params: row.params });
      assert.deepEqual(response, { accepted: false, reason: 'disabled' });
    }
  }
  const telemetry = await until(() => {
    const records = adb('logcat', '-d', '-v', 'brief', '-s', 'SolitaireAnalytics:I').toString().split('\n').flatMap(line => {
      const json = line.match(/SolitaireAnalytics(?:\(\s*\d+\))?\s*:\s*(\{.*\})$/)?.[1];
      return json ? [JSON.parse(json)] : [];
    });
    const balances = records.filter(row => row.event === 'resource_changed' && row.params.resource === 'puzzles' &&
      sources.includes(row.params.source)).filter(row => row.id && row.params.schema === 2);
    const fragment = records.find(row => row.event === 'meta_event' && row.params.feature === 'fragment' &&
      row.params.action === 'completed' && row.params.itemId === 'A01-01:1');
    if (!fragment || !sources.every(source => balances.some(row => row.params.source === source))) return false;
    return { transport, balances: [...new Map(balances.map(row => [row.id, row])).values()], fragment };
  }, 12000, 'Missing collection transactions in the native diagnostics');
  assert.deepEqual(telemetry.balances.map(({ params }) => [params.source, params.delta, params.balanceAfter]), [
    ['collection_migration', 18, 18], ['collection_first_clear', 2, 20], ['collection_fragment', -1, 19],
  ]);
  assert.equal(telemetry.fragment.params.transactionId, telemetry.balances.at(-1).params.transactionId);
  await screenshot('next-board');
  writeFileSync(out + '/collection-analytics.json', JSON.stringify(telemetry, null, 2) + '\n');
  record('pass');
} catch (error) {
  record('failure', { message: String(error) });
  throw error;
} finally { await browser?.close(); }
