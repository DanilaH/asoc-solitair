import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { androidWebView, nativeTap } from './pf253-android-webview.mjs';

const packageId = 'com.danilah.asocsolitair.debug.rc';
const output = '.recording/issue276/bonus';
const apk = process.argv[2];
const productCommit = process.env.ASOC_BONUS_PRODUCT_COMMIT;
const apkSha = process.env.ASOC_BONUS_APK_SHA;
const sha = path => execFileSync('sha256sum', [path], { encoding: 'utf8' }).split(' ')[0];
const rows = [];
mkdirSync(output, { recursive: true });
function record(stage, data) {
  rows.push({ stage, ...data });
  writeFileSync(output + '/measurements.json', JSON.stringify(rows, null, 2));
}
function screenshot(name) {
  const bytes = execFileSync('adb', ['exec-out', 'screencap', '-p'], { timeout: 20_000 });
  writeFileSync(output + '/' + name + '.png', bytes);
}
assert.equal(adb('shell', 'getprop', 'ro.kernel.qemu'), '1');
assert.equal(sha(apk), apkSha, 'Require the exact signed APK');
const manifest = JSON.parse(execFileSync('unzip', ['-p', apk, 'assets/public/release-manifest.json'], { encoding: 'utf8' }));
assert.equal(manifest.commit, productCommit);
adb('shell', 'wm', 'size', '640x960');
adb('shell', 'wm', 'density', '320');
adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
adb('install', '-r', apk);
const installed = adb('shell', 'pm', 'path', packageId).split('\n')[0].replace(/^package:/, '');
assert.equal(adb('shell', 'sha256sum', installed).split(/\s+/)[0], apkSha);
const fixture = JSON.parse(readFileSync('.recording/issue266/native-fixture.json', 'utf8'));
installNativeFixture(packageId, fixture, record);
adb('shell', 'am', 'start', '-W', '-n', packageId + '/com.danilah.asocsolitair.MainActivity');
record('apk', { code: manifest.androidVersionCode, commit: manifest.commit, sha256: apkSha, api: adb('shell', 'getprop', 'ro.build.version.sdk') });
const connection = await androidWebView(packageId, record, { outDir: output });
try {
  const page = connection.contexts().flatMap(context => context.pages()).find(p => /^https?:\/\/localhost/.test(p.url()));
  assert(page);
  const tap = selector => nativeTap(page, page.locator(selector).first());
  if (await page.locator('#app[data-screen=game]').isVisible()) {
    await page.locator('#game-root[data-dealing="0"]').waitFor({ timeout: 15_000 });
    if (await page.locator('#learn-rule[open]').isVisible()) await tap('#learn-rule [data-lesson-close]:visible');
    await tap('#menu');
    await tap('#levels-open');
  }
  await page.locator('#home:not([hidden]) .home-v5-nav').waitFor({ state: 'visible' });
  if (await page.locator('#treasure-intro[open]').isVisible()) await tap('#treasure-intro [data-close]:visible');
  await tap('#menu-events');
  await tap('#daily-bonus-open');
  const card = page.locator('#daily-bonus-dialog[open] .daily-bonus-card').first();
  await card.waitFor({ timeout: 15_000 });
  await page.waitForTimeout(500);
  const measurements = await page.evaluate(() => {
    const grid = document.querySelector('#daily-bonus-cards');
    const style = getComputedStyle(grid);
    return {
      width: innerWidth, height: innerHeight, devicePixelRatio, gridWidth: grid.getBoundingClientRect().width,
      columns: style.gridTemplateColumns, banner: document.querySelector('#banner-slot').getBoundingClientRect().height,
      cards: Array.from(grid.querySelectorAll('button'), node => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return { x, y, width, height, hit: node.contains(document.elementFromPoint(x + width / 2, y + height / 2)) };
      }),
    };
  });
  record('bonus-before-tap', measurements);
  screenshot('bonus');
  assert.equal(measurements.width, 320);
  assert.equal(measurements.height, 480);
  assert.equal(measurements.cards.length, 12);
  assert.equal(measurements.banner, 60);
  assert(measurements.cards.every(card => card.hit && card.width >= 44 && card.height >= 44),
    'Every Bonus button must meet the compact touch-target size and be hit at its center');
  await nativeTap(page, card);
  await page.locator('#daily-bonus-dialog[open] .daily-bonus-card[data-revealed=true]').first().waitFor({ timeout: 15_000 });
  record('first-card-revealed', { minWidth: Math.min(...measurements.cards.map(row => row.width)), minHeight: Math.min(...measurements.cards.map(row => row.height)) });
  await page.waitForTimeout(500);
  screenshot('bonus-reveal');
} finally {
  await connection.close();
}
