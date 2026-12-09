import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { androidWebView, enterNativeCampaign, nativeTap } from './pf253-android-webview.mjs';

const [apk] = process.argv.slice(2);
const pkg = 'com.danilah.asocsolitair.debug.rc';
const activity = pkg + '/com.danilah.asocsolitair.MainActivity';
const out = '.recording/issue277/font-scale';
const setting = ['shell', 'settings', '--user', '0'];
const original = adb(...setting, 'get', 'system', 'font_scale');
const manifest = JSON.parse(execFileSync('unzip', ['-p', apk, 'assets/public/release-manifest.json'], { encoding: 'utf8' }));
const sha256 = createHash('sha256').update(readFileSync(apk)).digest('hex');
const installed = adb('shell', 'pm', 'path', pkg).split('\n')[0].replace(/^package:/, '');
assert.equal(adb('shell', 'sha256sum', installed).split(/\s+/)[0], sha256);
assert.equal(manifest.commit, execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim());
mkdirSync(out, { recursive: true });
const report = { manifest, sha256, original, cases: {}, events: [] };
const save = JSON.parse(readFileSync('.recording/issue266/native-fixture.json', 'utf8'));
save.settings.reducedMotion = true;
// Keep the same returning L16 player at every scale. The one-time Treasure
// introduction can otherwise cover the Home tab after the first frame.
save.events ??= { schema: 1, events: [], clocks: {} };
save.events.treasure = { archive: [], introSeen: true };
const reportPath = out + '/geometry.json';
const flush = () => writeFileSync(reportPath, JSON.stringify(report, null, 2));
const record = (name, data) => { report.events.push({ name, ...data }); flush(); };
const capture = label => writeFileSync(out + '/' + label + '.png', execFileSync('adb', ['exec-out', 'screencap', '-p'],
  { maxBuffer: 16 * 1024 * 1024, timeout: 20000 }));
const snapshot = (page, selectors) => page.evaluate(selectors => {
  const round = number => Math.round(number * 10) / 10;
  const read = selector => {
    const node = document.querySelector(selector);
    if (!node) return null;
    const { x, y, width, height } = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return { rect: [x, y, width, height].map(round), font: style.fontSize, lineHeight: style.lineHeight,
      hit: width && height ? node.contains(document.elementFromPoint(x + width / 2, y + height / 2)) : false };
  };
  return { viewport: [devicePixelRatio, innerWidth, innerHeight],
    textAdjust: getComputedStyle(document.documentElement).webkitTextSizeAdjust,
    elements: Object.fromEntries(selectors.map(selector => [selector, read(selector)])) };
}, selectors);
async function sceneText(page) {
  const cdp = await page.context().newCDPSession(page);
  try {
    const proto = await cdp.send('Runtime.evaluate', { expression: 'Object.prototype' });
    const objects = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId });
    const result = await cdp.send('Runtime.callFunctionOn', {
      objectId: objects.objects.objectId, returnByValue: true,
      functionDeclaration: `function () {
        for (const scene of this) {
          if (!scene || !Object.prototype.hasOwnProperty.call(scene, 'views') ||
              !(scene.views instanceof Map) || !scene.options?.deal || !scene.world) continue;
          return [...scene.views].flatMap(([id, view]) => {
            if (!view.node.visible || !view.face.visible || !view.caption?.visible || !view.caption.text) return [];
            const caption = view.caption, matrix = caption.getWorldTransformMatrix();
            return [ { id, text: caption.text, font: parseFloat(caption.style.fontSize),
              world: [matrix.a, matrix.b, matrix.c, matrix.d], zoom: scene.scale.zoom } ];
          }).sort((a,b) => a.id.localeCompare(b.id));
        }
        return [];
      }`,
    });
    assert(result.result.value?.length, 'Actual Phaser captions were not visible');
    return result.result.value;
  } finally { await cdp.detach(); }
}
const readNative = page => page.evaluate(() => window.Capacitor.nativePromise('SolitaireWindow', 'insets', {}));
const currentAttempt = page => page.evaluate(async () => {
  const { value } = await window.Capacitor.nativePromise('SolitaireStorage', 'get', { key: 'asoc-solitaire.save.v1' });
  const attempt = JSON.parse(value).attempt;
  return { id: attempt.id, board: attempt.board };
});
async function connect() {
  browser = await androidWebView(pkg, record, { outDir: out });
  const page = browser.contexts()[0].pages().find(target => /^https?:\/\/localhost/.test(target.url()));
  assert(page);
  await page.evaluate(() => document.fonts.ready);
  return page;
}
async function waitBanner(page) {
  await page.waitForFunction(async () => {
    const slot = document.querySelector('#banner-slot');
    const native = await window.Capacitor.nativePromise('SolitaireAds', 'bannerDiagnostics', {});
    return !slot.hidden && native.visible && window.getComputedStyle(document.documentElement)
      .getPropertyValue('--banner-slot-height').trim();
  }, null, { timeout: 35000 });
}
async function waitZoom(page, scale) {
  for (let i = 0; i < 25; i++) {
    const native = await readNative(page);
    if (native.fontScale === scale) {
      assert.equal(native.textZoom, 100);
      return native;
    }
    await page.waitForTimeout(200);
  }
  throw Error('Activity never reported system font scale ' + scale);
}
let browser;
try {
  adb(...setting, 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
  for (const scale of [1, 1.5, 2]) {
    adb(...setting, 'put', 'system', 'font_scale', String(scale));
    assert.equal(Number(adb(...setting, 'get', 'system', 'font_scale')), scale);
    installNativeFixture(pkg, save, record);
    adb('shell', 'am', 'start', '-W', '-n', activity);
    const page = await connect();
    const data = { native: await waitZoom(page, scale) };
    record('native-font-scale', { scale, textZoom: data.native.textZoom });
    await waitBanner(page);
    async function sample(target, name, ...selectors) {
      await target.waitForTimeout(200);
      data[name] = await snapshot(target, selectors);
      assert.equal(data[name].textAdjust, '100%');
      assert(selectors.every(selector => data[name].elements[selector] !== null), name + ': missing anchor');
      capture(scale + '-' + name);
    }
    await sample(page, 'home', '#app', '#home-play', '.home-v5-nav', '#coins');
    await nativeTap(page, '#menu-events');
    await page.waitForSelector('#home[data-destination="events"]');
    if (!await page.locator('#daily-tasks-open').isVisible()) await nativeTap(page, '#events-view-all');
    await nativeTap(page, '#daily-tasks-open');
    await sample(page, 'tasks', '#daily-tasks-title', '#daily-tasks-list', '#daily-tasks-dialog .sheet-actions');
    await nativeTap(page, '#daily-tasks-dialog .close');
    await nativeTap(page, '#menu-collection');
    await page.waitForSelector('#home[data-destination="collection"]');
    await nativeTap(page, '#appearance-open');
    await sample(page, 'workshop', '#appearance-title', '#appearance-preview', '#cozy-workshop-grid', '#appearance-done');
    await nativeTap(page, '#appearance-done');
    await nativeTap(page, '#menu');
    await sample(page, 'settings', '#settings-done', '#notification-settings-open', '#settings .sheet-body');
    await nativeTap(page, '#notification-settings-open');
    await sample(page, 'notifications', '#notification-settings-title', '#notification-master', '#notification-settings .sheet-actions');
    await nativeTap(page, '#notification-settings .close');
    await nativeTap(page, '#settings-done');
    await nativeTap(page, '#menu-home');
    await enterNativeCampaign(page);
    await page.waitForSelector('#game-root[data-dealing="0"]');
    if (await page.locator('#learn-rule[open]').isVisible()) await nativeTap(page, '#learn-rule [data-lesson-close]:visible');
    await sample(page, 'board', '#game-root', '#game-surface canvas', '#dock', '#inspect', '#stock-count');
    data.phaser = await sceneText(page);
    adb('shell', 'cmd', 'statusbar', 'expand-notifications');
    await page.waitForTimeout(250);
    adb('shell', 'cmd', 'statusbar', 'collapse');
    await waitZoom(page, scale);

    if (scale === 2) {
      const playing = await currentAttempt(page);
      await browser.close();
      browser = undefined;
      // The existing foreground Activity receives the real OS configuration
      // change. Reattach rather than launching a replacement ourselves.
      adb(...setting, 'put', 'system', 'font_scale', '1.5');
      const active = await connect();
      await waitZoom(active, 1.5);
      assert.deepEqual(await currentAttempt(active), playing);
      capture('in-place-font-scale-change');
      record('font-scale-change-in-foreground', { before: scale, after: 1.5, textZoom: 100 });
      adb(...setting, 'put', 'system', 'font_scale', String(scale));
    }

    await browser.close();
    browser = undefined;
    const exhausted = structuredClone(save);
    exhausted.attempt.board.phase = 'exhausted';
    exhausted.attempt.board.movesLeft = 0;
    installNativeFixture(pkg, exhausted, record);
    adb('shell', 'am', 'start', '-W', '-n', activity);
    const result = await connect();
    await waitZoom(result, scale);
    await waitBanner(result);
    await enterNativeCampaign(result);
    await result.locator('#result[open]').waitFor({ timeout: 20000 });
    await sample(result, 'result', '#result-title', '#result .sheet-body', '#result .sheet-actions');
    const { native, ...geometry } = data;
    report.cases[scale] = { geometry, native };
    flush();
    if (scale !== 1) assert.deepEqual(geometry, report.cases[1].geometry);
    await browser.close();
    browser = undefined;
  }
} catch (error) {
  record('font-scale-failure', { reason: String(error) });
  try { capture('failure'); } catch { /* Keep the partial geometry report. */ }
  throw error;
} finally {
  try { await browser?.close(); }
  finally {
    if (original === 'null') adb(...setting, 'delete', 'system', 'font_scale');
    else adb(...setting, 'put', 'system', 'font_scale', original);
    record('font-scale-restored', { restored: adb(...setting, 'get', 'system', 'font_scale') });
  }
}
