import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import playwrightUtils from 'playwright-core/lib/utilsBundle';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { androidWebView } from './pf253-android-webview.mjs';

const pkg = 'com.danilah.asocsolitair.debug.rc';
const activity = pkg + '/com.danilah.asocsolitair.MainActivity';
const out = '.recording/issue276/edges';
const code92 = '47eae1578d68652f86a67fb5c158f77a6f128e7ab53c11f0e29614701e717491';
const fixture = JSON.parse(readFileSync('.recording/issue266/native-fixture.json', 'utf8'));
const [baseline, candidate] = process.argv.slice(2);
const expectedProduct = process.env.ASOC_EDGE_PRODUCT_COMMIT ||
  execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const sha = file => execFileSync('sha256sum', [file], { encoding: 'utf8' }).split(' ')[0];
const records = [];
mkdirSync(out, { recursive: true });
function record(stage, fields = {}) {
  records.push({ stage, ...fields });
  writeFileSync(out + '/measurements.json', JSON.stringify(records, null, 2));
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(read, label) {
  const deadline = Date.now() + 18_000;
  do {
    const result = await read();
    if (result) return result;
    await wait(200);
  } while (Date.now() < deadline);
  throw Error(label);
}

function install(apk, replaceWithOlder) {
  assert.match(apk, /\.apk$/);
  adb('install', '-r', ...(replaceWithOlder ? ['-d'] : []), apk);
  const installed = adb('shell', 'pm', 'path', pkg).split('\n')[0].replace(/^package:/, '');
  assert.equal(adb('shell', 'sha256sum', installed).split(/\s+/)[0], sha(apk));
  const manifest = JSON.parse(execFileSync('unzip', ['-p', apk, 'assets/public/release-manifest.json'], { encoding: 'utf8' }));
  record('installed', { apk: sha(apk), commit: manifest.commit, code: manifest.androidVersionCode });
  return manifest;
}

const start = () => adb('shell', 'am', 'start', '-W', '-n', activity);

async function settleComposition(page) {
  // ADB can capture a previous hardware-composited frame even after the
  // expected DOM state is visible to CDP. Wait for finite modal animations
  // and a fresh frame to be submitted before measuring or capturing.
  await page.evaluate(async () => {
    const presentation = document.getAnimations().filter(animation => {
      const effect = animation.effect;
      return effect?.target instanceof HTMLDialogElement && Number.isFinite(effect.getComputedTiming().endTime);
    });
    await Promise.allSettled(presentation.map(animation => animation.finished));
    for (let frame = 0; frame < 3; frame++) await new Promise(resolve => requestAnimationFrame(resolve));
  });
  await wait(120);
}
const screen = (file) => {
  const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { timeout: 20_000, maxBuffer: 24 * 1024 * 1024 });
  writeFileSync(file, png);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
};

async function recordShade(page, prefix, read, original) {
  const remote = '/sdcard/solitaire-edge-transitions.mp4';
  adb('shell', 'rm', '-f', remote);
  const process = spawn('adb', ['shell', 'echo $$; exec screenrecord --size 540x1200 --time-limit 65 ' + remote]);
  const stopped = once(process, 'exit');
  let pid;
  try {
    const [chunk] = await once(process.stdout, 'data');
    pid = String(chunk).match(/^\s*(\d+)/)?.[1];
    assert(pid, 'Android screenrecord PID');
    const { windowWidth: w, windowHeight: h } = original.window;
    const x = String(Math.round(w * .52));
    adb('shell', 'input', 'swipe', x, '0', x, String(Math.round(h * .15)), '350');
    screen(out + '/' + prefix + '-status-gesture.png');
    adb('shell', 'input', 'swipe', x, '0', x, String(Math.round(h * .65)), '450');
    screen(out + '/' + prefix + '-shade-gesture.png');
    adb('shell', 'cmd', 'statusbar', 'expand-settings');
    await wait(500);
    screen(out + '/' + prefix + '-quick-settings.png');
    adb('shell', 'cmd', 'statusbar', 'collapse');
    await until(async () => (await read()).banner.visible, 'Native banner did not return after the Android shade');
    await settleComposition(page);
    const after = await read();
    assert.equal(after.banner.requests, original.banner.requests, 'Returning from SystemUI requested another SDK banner');
    assert.deepEqual(after.banner.rect, original.banner.rect);
    record(prefix + '-shade-return', after);
    screen(out + '/' + prefix + '-shade-return.png');
  } finally {
    if (pid && process.exitCode === null) adb('shell', 'kill', '-INT', pid);
    else if (process.exitCode === null) process.kill();
    await stopped;
    if (pid) adb('pull', remote, out + '/' + prefix + '-system-transitions.mp4');
  }
}

async function collect(prefix, seeded) {
  adb('shell', 'pm', 'clear', pkg);
  if (seeded) installNativeFixture(pkg, fixture, record);
  start();
  const connection = await androidWebView(pkg, record, { outDir: out });
  try {
    const page = connection.contexts().flatMap(context => context.pages()).find(p => /^https?:\/\/localhost/.test(p.url()));
    assert(page);
    const native = (plugin, method) => page.evaluate(([plugin, method]) => window.Capacitor.nativePromise(plugin, method, {}), [plugin, method]);
    const windowInfo = () => native('SolitaireWindow', 'insets');
    const bannerInfo = () => native('SolitaireAds', 'bannerDiagnostics');
    const read = async () => {
      const [window, banner, layout] = await Promise.all([windowInfo(), bannerInfo(), page.evaluate(() => {
        const rect = selector => document.querySelector(selector)?.getBoundingClientRect().toJSON() ?? null;
        const nav = document.querySelector('.home-v5-nav');
        return {
          app: rect('#app'), nav: rect('.home-v5-nav'), slot: rect('#banner-slot'),
          board: rect('#game'), dock: rect('#dock'), footer: rect('dialog[open] .sheet-actions'),
          navColor: nav && getComputedStyle(nav).backgroundColor,
          dialog: document.querySelector('dialog[open]')?.id ?? null,
          scene: document.querySelector('#app').dataset.screen,
          tab: document.querySelector('#home').dataset.destination,
        };
      })]);
      const safe = await page.evaluate(() => {
        const root = document.documentElement;
        const { width, height } = root.getBoundingClientRect();
        const style = getComputedStyle(root);
        return { width, height, ...Object.fromEntries(['left', 'top', 'right', 'bottom']
          .map(edge => [edge, parseFloat(style.getPropertyValue('--native-safe-' + edge)) || 0])) };
      });
      return { window, banner, layout, safe };
    };
    async function tap(selector) {
      const button = page.locator(selector).first();
      await button.waitFor({ state: 'visible', timeout: 7000 });
      const box = await button.boundingBox();
      assert(box);
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      assert(await button.evaluate((node, { x, y }) => node.contains(document.elementFromPoint(x, y)), { x, y }), selector);
      const w = await windowInfo();
      const scale = w.webWidth / await page.evaluate(() => innerWidth);
      adb('shell', 'input', 'tap', String(Math.round(w.webX + x * scale)), String(Math.round(w.webY + y * scale)));
    }
    async function capture(name) {
      await settleComposition(page);
      const sample = await read();
      const image = out + '/' + prefix + '-' + name + '.png';
      const dimensions = screen(image);
      record(prefix + '-' + name, { ...sample, dimensions });
      return { ...sample, dimensions, image };
    }
    const game = page.locator('#app[data-screen=game]');
    if (await game.isVisible()) {
      await page.locator('#game-root[data-dealing="0"]').waitFor({ timeout: 15_000 });
      if (await page.locator('#learn-rule[open]').isVisible()) await tap('#learn-rule [data-lesson-close]:visible');
      await tap('#menu');
      await tap('#levels-open');
    }
    await page.locator('#home:not([hidden]) .home-v5-nav').waitFor({ state: 'visible' });
    if (seeded) await until(async () => (await bannerInfo()).visible, prefix + ' demo banner not visible');
    if (await page.locator('#treasure-intro[open]').isVisible()) await tap('#treasure-intro [data-close]:visible');
    if (prefix.startsWith('after')) {
      await until(async () => {
        const w = await windowInfo();
        return w.darkNavigationIcons && !w.darkStatusIcons;
      }, 'Home must use independent status and navigation icon appearances');
    }
    const home = await capture('home');
    assert.equal(home.banner.visible, seeded);
    assert.equal(home.layout.slot.height > 0, seeded);
    if (prefix.startsWith('after')) {
      const rgb = home.layout.navColor.match(/\d+/g).map(Number);
      const { width, height } = home.dimensions;
      assert.equal(width, home.window.windowWidth);
      assert.equal(height, home.window.windowHeight);
      const { data: pixels } = playwrightUtils.PNG.sync.read(readFileSync(home.image));
      const x = seeded ? Math.max(1, home.banner.rect.x - 3) : 4;
      const y = seeded ? home.banner.rect.y + Math.floor(home.banner.rect.height / 2) :
        height - Math.max(2, Math.floor(home.window.bottom / 2));
      const offset = (y * width + x) * 4;
      const pixel = Array.from(pixels.subarray(offset, offset + 3));
      assert((!seeded || x < home.banner.rect.x) && y < height, 'Require an app-owned sample outside the creative');
      if (!seeded) assert(home.window.bottom > 2, 'Require an actual lower system inset at L1');
      assert(pixel.every((value, channel) => Math.abs(value - rgb[channel]) <= 3),
        'Native pixels next to the banner must match the Home navigation: ' + JSON.stringify({ pixel, rgb, x, y }));
      record(prefix + '-home-pixel', { pixel, rgb, x, y });
    }
    const cases = { home };
    if (seeded) {
      await tap('#menu-events');
      await page.locator('#home[data-destination=events]').waitFor();
      cases.events = await capture('events');
      await tap('#calendar-open');
      await page.locator('#calendar[open]').waitFor();
      cases.calendar = await capture('calendar');
      await tap('#calendar .close');
      await page.locator('#calendar[open]').waitFor({ state: 'hidden' });
      await tap('#menu-collection');
      await page.locator('#home[data-destination=collection]').waitFor();
      cases.collection = await capture('collection');
      await tap('#appearance-open');
      await page.locator('#appearance[open]').waitFor();
      cases.workshop = await capture('workshop');
      await tap('#appearance-done');
      await page.locator('#appearance[open]').waitFor({ state: 'hidden' });
      await tap('#menu-home');
      await page.locator('#home[data-destination=home]').waitFor();
      await recordShade(page, prefix, read, home);
    }
    await tap('#home-play');
    await game.waitFor({ timeout: 15_000 });
    await page.locator('#game-root[data-dealing="0"]').waitFor({ timeout: 15_000 });
    if (await page.locator('#learn-rule[open]').isVisible()) await tap('#learn-rule [data-lesson-close]:visible');
    await page.locator('#game-surface canvas').waitFor({ state: 'visible' });
    await wait(750);
    cases.game = await capture('game');
    await tap('#menu');
    await page.locator('#settings[open]').waitFor();
    cases.pause = await capture('pause');
    for (const [name, row] of Object.entries(cases)) {
      assert.equal(row.banner.requests, home.banner.requests, prefix + ' extra banner request at ' + name);
    }
    return cases;
  } finally {
    await connection.close();
  }
}

assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1', 'CI emulator only');
assert.equal(sha(baseline), code92);
record('android', { api: adb('shell', 'getprop', 'ro.build.version.sdk'), size: adb('shell', 'wm', 'size'),
  density: adb('shell', 'wm', 'density'), navigation: adb('shell', 'settings', 'get', 'secure', 'navigation_mode') });
if (process.env.ASOC_EDGE_APK_SHA) assert.equal(sha(candidate), process.env.ASOC_EDGE_APK_SHA);
adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
install(baseline, true);
const before = [await collect('before-L1', false), await collect('before-L16', true)];
const manifest = install(candidate, false);
assert.equal(manifest.commit, expectedProduct);
const after = [await collect('after-L1', false), await collect('after-L16', true)];
for (const [index, comparison] of before.entries()) {
  for (const [name, row] of Object.entries(comparison)) {
    const actual = after[index][name];
    for (const state of ['scene', 'tab', 'dialog']) {
      assert.equal(actual.layout[state], row.layout[state], name + ' matched state ' + state);
    }
    const project = typeof actual.window.textZoom === 'number';
    if (project) {
      const { window: measured, safe } = actual;
      const scale = measured.webWidth / safe.width;
      const inside = {
        top: Math.max(measured.webY, measured.top),
        bottom: Math.min(measured.webY + measured.webHeight, measured.windowHeight - measured.bottom),
        left: Math.max(measured.webX, measured.left),
        right: Math.min(measured.webX + measured.webWidth, measured.windowWidth - measured.right),
      };
      assert(measured.webY + safe.top * scale >= inside.top - .01);
      assert(measured.webY + (safe.height - safe.bottom) * scale <= inside.bottom + .01);
      assert(measured.webX + safe.left * scale >= inside.left - .01);
      assert(measured.webX + (safe.width - safe.right) * scale <= inside.right + .01);
    }
    const horizontal = project ? Math.abs(actual.safe.left - row.safe.left) + Math.abs(actual.safe.right - row.safe.right) : 0;
    const vertical = project ? Math.abs(actual.safe.top - row.safe.top) + Math.abs(actual.safe.bottom - row.safe.bottom) : 0;
    if (project) {
      assert(horizontal <= 2 && vertical <= 2, name + ' conservative inset delta');
      record('conservative inset geometry comparison', { name, before: row.safe, after: actual.safe, horizontal, vertical });
    }
    for (const [key, expected] of Object.entries(row.layout)) {
      if (!expected || typeof expected !== 'object') continue;
      assert(actual.layout[key], name + '/' + key);
      for (const axis of ['x', 'y', 'width', 'height']) {
        const allowance = axis === 'x' || axis === 'width' ? horizontal : vertical;
        const calendarFooter = project && name === 'calendar' && key === 'footer' && (axis === 'y' || axis === 'height');
        assert(Math.abs(actual.layout[key][axis] - expected[axis]) <= .5 + allowance + (calendarFooter ? 8 : 0),
          name + '/' + key + '/' + axis);
      }
    }
    if (!project || !row.banner.visible) assert.deepEqual(actual.banner.rect, row.banner.rect, name + ' native placement');
    else {
      const scale = actual.window.webWidth / actual.safe.width;
      assert.equal(actual.banner.rect.height, row.banner.rect.height, name + ' SDK height');
      assert(Math.abs(actual.banner.rect.y - row.banner.rect.y) <= Math.ceil(vertical * scale), name + ' SDK y');
      for (const axis of ['x', 'width'])
        assert(Math.abs(actual.banner.rect[axis] - row.banner.rect[axis]) <= Math.ceil(horizontal * scale), name + ' SDK ' + axis);
    }
  }
}
record('matched geometry', { cases: before.map(sample => Object.keys(sample)) });
