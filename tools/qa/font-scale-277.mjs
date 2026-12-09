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
assert.equal(manifest.commit, adbCommit());
function adbCommit() { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); }
mkdirSync(out, { recursive: true });
const report = { manifest, sha256, original, cases: {}, events: [] };
const save = JSON.parse(readFileSync('.recording/issue266/native-fixture.json', 'utf8'));
save.settings.reducedMotion = true;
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
    browser = await androidWebView(pkg, record, { outDir: out });
    const page = browser.contexts()[0].pages().find(page => /^https?:\/\/localhost/.test(page.url()));
    assert(page);
    await page.evaluate(() => document.fonts.ready);
    const data = { native: await waitZoom(page, scale) };
    async function sample(name, ...selectors) {
      await page.waitForTimeout(200);
      data[name] = await snapshot(page, selectors);
      assert.equal(data[name].textAdjust, '100%');
      assert(selectors.every(selector => data[name].elements[selector] !== null), name + ': missing anchor');
      capture(scale + '-' + name);
    }
    await sample('home', '#app', '#home-play', '.home-v5-nav', '#coins');
    await nativeTap(page, '#menu-events');
    if (!await page.locator('#daily-tasks-open').isVisible()) await nativeTap(page, '#events-view-all');
    await nativeTap(page, '#daily-tasks-open');
    await sample('tasks', '#daily-tasks-title', '#daily-tasks-list', '#daily-tasks-dialog .sheet-actions');
    await nativeTap(page, '#daily-tasks-dialog .close');
    await nativeTap(page, '#menu-collection');
    await nativeTap(page, '#appearance-open');
    await sample('workshop', '#appearance-title', '#appearance-preview', '#cozy-workshop-grid', '#appearance-done');
    await nativeTap(page, '#appearance-done');
    await nativeTap(page, '#menu');
    await sample('settings', '#settings-done', '#notification-settings-open', '#settings .sheet-body');
    await nativeTap(page, '#notification-settings-open');
    await sample('notifications', '#notification-settings-title', '#notification-master', '#notification-settings .sheet-actions');
    await nativeTap(page, '#notification-settings .close');
    await nativeTap(page, '#settings-done');
    await nativeTap(page, '#menu-home');
    await enterNativeCampaign(page);
    await page.waitForSelector('#game-root[data-dealing="0"]');
    if (await page.locator('#learn-rule[open]').isVisible()) await nativeTap(page, '#learn-rule [data-lesson-close]:visible');
    await sample('board', '#game-root', '#game-surface canvas', '#dock', '#inspect', '#stock-count');
    data.phaser = await sceneText(page);
    adb('shell', 'cmd', 'statusbar', 'expand-notifications');
    await page.waitForTimeout(250);
    adb('shell', 'cmd', 'statusbar', 'collapse');
    await waitZoom(page, scale);
    const { native, ...geometry } = data;
    report.cases[scale] = { geometry, native };
    flush();
    if (scale !== 1) assert.deepEqual(geometry, report.cases[1].geometry);
    await browser.close();
    browser = undefined;
  }
} finally {
  try { await browser?.close(); }
  finally {
    if (original === 'null') adb(...setting, 'delete', 'system', 'font_scale');
    else adb(...setting, 'put', 'system', 'font_scale', original);
    record('font-scale-restored', { restored: adb(...setting, 'get', 'system', 'font_scale') });
  }
}
