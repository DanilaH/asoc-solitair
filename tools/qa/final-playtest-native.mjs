import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { androidWebView, dismissTreasureIntro, enterNativeCampaign, nativeTap } from './pf253-android-webview.mjs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { recordAndroidTransition } from './android-transition-video.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const baseline = process.env.ASOC_FINAL_BASELINE === '1';
const expectedVersionCode = baseline ? 71 : Number(process.env.ASOC_FINAL_EXPECTED_CODE ?? 72);
const resumeAtL100 = process.env.ASOC_FINAL_NATIVE_RESUME_L100 === '1';
const walletOnly = process.env.ASOC_FINAL_NATIVE_WALLET === '1';
const homePanelsOnly = process.env.ASOC_FINAL_NATIVE_HOME_PANELS === '1';
const separateHomePanels = process.env.ASOC_FINAL_NATIVE_SEPARATE_PANELS === '1';
const out = '.recording/final-playtest/android';
const fixtures = JSON.parse(readFileSync(process.env.ASOC_FINAL_FIXTURES, 'utf8'));
const events = [];
mkdirSync(out, { recursive: true });
function record(event, data = {}) {
  events.push({ event, ...data });
  writeFileSync(out + '/events.json', JSON.stringify(events, null, 2));
}
let browser, page;
const native = (plugin, method) => page.evaluate(({ plugin, method }) =>
  window.Capacitor.nativePromise(plugin, method, {}), { plugin, method });
const banner = () => native('SolitaireAds', 'bannerDiagnostics');
const launch = () => adb('shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1');

async function connect(save) {
  if (browser) await browser.close();
  browser = undefined;
  if (save) installNativeFixture(pkg, save, record);
  launch();
  try {
    browser = await androidWebView(pkg, record, { outDir: out });
  } catch (error) {
    if (!String(error).includes('while waiting for event "webview"')) throw error;
    record('webview-relaunch', { reason: String(error), focus: adb('shell', 'dumpsys', 'window').split('\n').find(line => line.includes('mCurrentFocus=')) });
    adb('shell', 'am', 'force-stop', pkg);
    adb('shell', 'am', 'start', '-W', '-n', pkg + '/com.danilah.asocsolitair.MainActivity');
    browser = await androidWebView(pkg, record, { outDir: out });
  }
  [page] = browser.contexts().flatMap(context => context.pages()).filter(target => /^https?:\/\/localhost/.test(target.url()));
  assert(page);
  await page.evaluate(() => document.fonts.ready);
  await dismissTreasureIntro(page);
}
async function waitBanner() {
  const start = Date.now();
  while (Date.now() - start < 45000) {
    const diagnostics = await banner();
    if (diagnostics.loaded && diagnostics.visible) return diagnostics;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.fail('The actual test banner was not visible');
}
function screenshot(label, timeout = 30000) {
  writeFileSync(out + '/' + label + '.png', execFileSync('adb', ['exec-out', 'screencap', '-p'],
    { timeout, maxBuffer: 16 * 1024 * 1024 }));
}
async function shot(label, before, expectedDialog) {
  const shape = await page.evaluate(() => {
    const open = document.querySelector('dialog[open]');
    const slot = document.querySelector('#banner-slot');
    const home = document.querySelector('#home');
    return { dialog: open?.id, backdropBottom: open && getComputedStyle(open, '::backdrop').bottom,
      dialogBottom: open?.getBoundingClientRect().bottom, slot: slot.getBoundingClientRect().toJSON(),
      viewport: [innerWidth, innerHeight, devicePixelRatio], homeOverflow: home.scrollHeight - home.clientHeight,
      safeBottom: getComputedStyle(document.documentElement).getPropertyValue('--native-safe-bottom'),
      actions: [...document.querySelectorAll('[data-video-action]:not([hidden])')].filter(button => button.getClientRects().length)
        .map(button => ({ id: button.id, glyphs: button.querySelectorAll(':scope > .video-glyph').length,
          first: button.firstElementChild?.classList.contains('video-glyph'), disabled: button.disabled })) };
  });
  const diagnostics = await banner();
  screenshot(label);
  record(label, { shape, diagnostics });
  if (expectedDialog) assert.equal(shape.dialog, expectedDialog, label + ' active dialog');
  if (before) {
    assert(diagnostics.visible, label);
    for (const key of ['view', 'requests', 'loads', 'hiddenTransitions', 'rect'])
      assert.deepEqual(diagnostics[key], before[key], label + ' ' + key);
  }
  if (shape.dialog && diagnostics.visible) {
    assert(shape.dialogBottom <= shape.slot.top + 1, label + ' dialog overlaps the native banner slot');
    if (baseline) assert(Number.parseFloat(shape.backdropBottom) > 0, 'Expected clipped baseline backdrop');
    else assert.equal(shape.backdropBottom, '0px', label + ' backdrop did not reach the window bottom');
  }
  if (!baseline) assert(shape.actions.every(action => action.glyphs === 1 && action.first), label + ' video glyph order');
}
async function captureDialog(trigger, id, before, close, label = id) {
  await dismissTreasureIntro(page);
  if (await page.locator('#menu-events').isVisible()) {
    if (trigger === '#appearance-open') await nativeTap(page, '#menu-collection');
    else if (['#calendar-open', '#daily-bonus-open', '#daily-tasks-open', '#win-cycle-open'].includes(trigger)) {
      const events = page.locator('#menu-events');
      if (!await page.evaluate(() => document.querySelector('#menu-events')?.getAttribute('aria-current') === 'page'))
        await nativeTap(page, events);
      if (!await page.locator(trigger).isVisible()) await nativeTap(page, '#events-view-all');
    }
  }
  const opener = page.locator(trigger);
  await opener.click({ trial: true });
  await nativeTap(page, opener);
  const dialog = page.locator('dialog#' + id + '[open]');
  if (homePanelsOnly) {
    await dialog.waitFor({ state: 'visible' });
    screenshot(label + '-opening', 10000);
  }
  const heading = dialog.getByRole('heading', { level: 2 });
  await heading.click({ trial: true });
  await shot(label, before, id);
  if (close) {
    const closer = page.locator(close).first();
    await closer.click({ trial: true });
    await nativeTap(page, closer);
    await page.locator('dialog#' + id).waitFor({ state: 'hidden' });
  }
}
async function enterGame() {
  await enterNativeCampaign(page);
}
async function waitForSaveDelay() {
  await page.evaluate(() => {
    const original = window.Capacitor.nativePromise.bind(window.Capacitor);
    const oldDeal = document.querySelector('#app').dataset.presentedDeal;
    window.Capacitor.nativePromise = async (plugin, method, options) => {
      if (plugin === 'SolitaireStorage' && method === 'set' && options.key === 'asoc-solitaire.save.v1'
        && JSON.parse(options.value).attempt.dealId !== oldDeal) {
        window.Capacitor.nativePromise = original;
        await new Promise(resolve => {
          window.__releaseFinalSave = resolve;
          document.body.dataset.finalSaveWaiting = '';
        });
      }
      return original(plugin, method, options);
    };
  });
}
async function recordNext(label, { delay = false, background = false } = {}) {
  if (delay) await waitForSaveDelay();
  await recordAndroidTransition(page, '#next-level', out + '/' + label, async () => {
    await nativeTap(page, '#next-level');
    if (!delay) return;
    await page.waitForSelector('body[data-final-save-waiting]');
    if (!baseline) assert(await page.locator('#result[inert]').isVisible());
    if (background) {
      adb('shell', 'input', 'keyevent', 'KEYCODE_HOME');
      assert(!adb('shell', 'dumpsys', 'window').split('\n').find(line => line.includes('mCurrentFocus=')).includes(pkg));
      launch();
      await page.waitForFunction(() => !document.hidden);
    }
    await new Promise(resolve => setTimeout(resolve, 350));
    await page.evaluate(() => window.__releaseFinalSave());
  }, { baseline });
}

async function captureWallet(before) {
  await captureDialog('#wallet-open', 'coins-dialog', before);
  if (await page.locator('#shop-free-claim').isVisible()) await nativeTap(page, '#shop-free-claim');
  await page.locator('#shop-video-claim').waitFor();
  const widths = await page.locator('#shop-claim-status').evaluate(row => ({
    row: row.clientWidth, panel: row.parentElement.clientWidth,
  }));
  if (walletOnly) assert(widths.row > widths.panel * .8, 'The free-coin countdown must span both columns');
  await shot('coins-video', before);
  await nativeTap(page, '#coins-return');
}

async function captureHomePanels() {
  // Daily Tasks requires 18 clears in the ordinary curriculum.
  await connect(fixtures.home[22]);
  const homeBanner = await waitBanner();
  for (const [trigger, id] of [
    ['#campaign-lives-open', 'campaign-lives'], ['#calendar-open', 'calendar'],
    ['#daily-bonus-open', 'daily-bonus-dialog'], ['#daily-tasks-open', 'daily-tasks-dialog'],
    ['#appearance-open', 'appearance'], ['#win-cycle-open', 'cycle-info'],
  ]) await captureDialog(trigger, id, homeBanner, 'dialog#' + id + ' [data-close]:visible');
}

try {
  await connect();
  const manifest = await page.evaluate(() => fetch('/release-manifest.json').then(response => response.json()));
  assert.equal(manifest.androidVersionCode, expectedVersionCode);
  assert.equal(manifest.issuancePolicy.start, 1);
  assert.equal(manifest.sdkMode, 'test');
  assert.equal(manifest.fixtureNavigation, false);
  record('signed-payload', { manifest });
  if (homePanelsOnly) {
    await captureHomePanels();
    record('pass');
    await browser.close();
    process.exit(0);
  }
  if (walletOnly) {
    // The prerelease curriculum unlocks Daily Tasks after level 18.
    await connect(fixtures.home[22]);
    await enterGame();
    await captureWallet(await waitBanner());
    record('pass');
    await browser.close();
    process.exit(0);
  }
  if (!resumeAtL100) await shot('clean-launch-L1');
  const levels = baseline ? [5] : resumeAtL100 ? [100] : [2, 5, 6, 7, 10, 100];
  for (const level of levels) {
    await connect(fixtures.home[level]);
    const diagnostics = await waitBanner();
    await shot('home-L' + level, diagnostics);
    if (!baseline) assert.equal(events.at(-1).shape.homeOverflow, 0);
  }
  await connect(fixtures.ordinary);
  await enterGame();
  await page.locator('#result[open]').waitFor();
  const victoryBanner = await waitBanner();
  await shot('victory', victoryBanner);
  await recordNext(baseline ? 'code71-old-board-during-save' : 'delayed-save', { delay: true });
  if (!baseline) {
    await connect(fixtures.ordinary);
    await enterGame();
    await page.locator('#result[open]').waitFor();
    await waitBanner();
    await recordNext('ordinary');

    await connect(fixtures.ordinary);
    await enterGame();
    await page.locator('#result[open]').waitFor();
    await waitBanner();
    await recordNext('background-resume', { delay: true, background: true });

    await connect(fixtures.defeat);
    await enterGame();
    await page.locator('#result[open][data-won=false]').waitFor();
    await shot('defeat', await waitBanner());

    // The prerelease267 curriculum unlocks the upper and lower bonus slots at
    // L18/L22. Exercise both against the first fixture where both are live.
    await connect(fixtures.home[22]);
    await enterGame();
    await page.locator('#game-root[data-dealing="0"]').waitFor();
    const before = await waitBanner();
    await captureDialog('#menu', 'settings', before);
    await captureDialog('#helpers-open', 'helpers', before, '#helper-return');
    if (await page.locator('#settings[open]').isVisible()) await nativeTap(page, '#settings-done');
    await captureWallet(before);
    const bonusClose = '#bonus-offer [data-close]';
    await captureDialog('#bonus-foundation', 'bonus-offer', before, bonusClose, 'bonus-theme-slot');
    await captureDialog('#bonus-tableau', 'bonus-offer', before, bonusClose, 'bonus-column');

    if (!separateHomePanels) await captureHomePanels();

    adb('shell', 'svc', 'wifi', 'disable');
    adb('shell', 'svc', 'data', 'disable');
    try {
      await connect(fixtures.ordinary);
      await enterGame();
      await page.locator('#result[open]').waitFor();
      assert.equal(Boolean((await native('SolitaireAds', 'status')).interstitialLoaded), false, 'Offline SDK had an ad loaded');
      await recordNext('no-available-ad');
    } finally {
      adb('shell', 'svc', 'wifi', 'enable');
      adb('shell', 'svc', 'data', 'enable');
    }
  }
  record('pass');
} catch (error) {
  record('failure', { message: String(error), stack: error.stack });
  try {
    screenshot('failure', 10000);
  } catch (captureError) {
    record('failure-screenshot-unavailable', { message: String(captureError) });
  }
  process.exitCode = 1;
} finally {
  if (browser) await Promise.race([browser.close().catch(() => {}), new Promise(resolve => setTimeout(resolve, 5000))]);
  process.exit(process.exitCode ?? 0);
}
