import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { adb, installNativeFixture } from './native-canonical-fixture.mjs';
import { androidWebView } from './pf253-android-webview.mjs';

const out = '.recording/issue261-reminder';
const { heritage } = JSON.parse(readFileSync(process.env.ASOC_NATIVE_FIXTURES, 'utf8'));
const pkg = heritage.packageId;
mkdirSync(out, { recursive: true });
const events = [];
const record = (stage, details = {}) => {
  events.push({ stage, ...details });
  writeFileSync(`${out}/ads.json`, JSON.stringify(events, null, 2));
};
const fixture = structuredClone(heritage.save);
fixture.dailyReminder = { enabled: false, invited: true, time: '19:00', entryAnswered: true };
installNativeFixture(pkg, fixture, record);
adb('shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1');
const browser = await androidWebView(pkg, record, { outDir: out });
try {
  const page = browser.contexts().flatMap(context => context.pages()).find(tab => /^https?:\/\/localhost/.test(tab.url()));
  assert(page);
  let formats;
  const deadline = Date.now() + 100_000;
  do {
    formats = await page.evaluate(async () => {
      const ads = window.Capacitor.Plugins.SolitaireAds;
      const [status, banner] = await Promise.all([ads.status(), ads.bannerDiagnostics()]);
      return { status, banner, policy: document.querySelector('#banner-slot').dataset.policyReason };
    });
    if (formats.banner.visible && formats.status.rewardedLoaded && formats.status.interstitialLoaded) break;
    await setTimeout(1000);
  } while (Date.now() < deadline);
  record('native-ad-availability', formats);
  assert.equal(formats.status.mode, 'test');
  assert.equal(formats.status.ready, true, 'Yandex SDK initialization did not complete');
  assert.equal(formats.policy, 'eligible');
  assert.equal(formats.banner.visible, true, 'The test banner did not become visible');
  assert.equal(formats.status.rewardedLoaded, true, 'The SDK did not preload rewarded');
  assert.equal(formats.status.interstitialLoaded, true, 'The SDK did not preload interstitial');
  writeFileSync(`${out}/actual-test-banner.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 16 * 1024 * 1024 }));
} finally {
  writeFileSync(`${out}/sdk-log.txt`, adb('logcat', '-d', '-s', 'SolitaireAds:D'));
  await browser.close();
}
