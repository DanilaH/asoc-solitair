import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const scenarios = ['window', 'opening', 'rewarded', 'sdk', 'azur-sdk', 'offline', 'upgrade'];
const sha256 = /^[a-f0-9]{64}$/;
const runId = /^[1-9][0-9]*$/;
export const packageId = 'com.danilah.asocsolitair.debug.rc';
const azurPackageId = 'com.danilah.asocsolitair.debug.azur';
const rcCertificate = '0335b87262e17f94803da322f0b8a0ca6ad04101246d0e701f3fc7d358a8b64e';

export function retryInputs(env) {
  const { GITHUB_EVENT_NAME, GITHUB_REF_NAME, QA_SCENARIO, QA_BUILD_RUN, QA_APK_SHA256,
    QA_BASELINE_RUN, QA_BASELINE_SHA256 } = env;
  let fields = [QA_SCENARIO, QA_BUILD_RUN, QA_APK_SHA256, QA_BASELINE_RUN, QA_BASELINE_SHA256];
  if (GITHUB_EVENT_NAME === 'push') {
    const [qa, prefix, ...refFields] = GITHUB_REF_NAME.split('/');
    assert(qa === 'qa' && prefix === 'android-retry' && [3, 5].includes(refFields.length),
      'Expected qa/android-retry/<scenario>/<build-run>/<apk-sha256> and, for upgrade, /<baseline-run>/<baseline-sha256>');
    fields = refFields;
  }
  const [scenario, buildRun, apkSha, baselineRun = '', baselineSha = ''] = fields;
  assert(scenarios.includes(scenario), 'Choose exactly one Android scenario');
  assert(runId.test(buildRun), 'A numeric source build run ID is required');
  assert(sha256.test(apkSha), 'The signed APK SHA-256 is required (64 lowercase hex characters)');
  if (scenario === 'upgrade') {
    assert(runId.test(baselineRun) && sha256.test(baselineSha), 'Upgrade requires the baseline run ID and signed APK SHA-256');
    assert.notEqual(baselineRun, buildRun, 'Upgrade needs two different build runs');
  } else {
    assert(!baselineRun && !baselineSha, 'Only upgrade uses a baseline APK');
  }
  return { scenario, buildRun, apkSha, baselineRun, baselineSha };
}

function artifactFile(dir, name) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name === name);
  assert.equal(files.length, 1, 'Expected exactly one ' + name + ' in ' + dir);
  return join(files[0].parentPath, name);
}

function verifyApk(dir, expectedSha, expectedPackage = packageId) {
  const apk = artifactFile(dir, 'app-debug.apk');
  const checksum = createHash('sha256').update(readFileSync(apk)).digest('hex');
  assert.equal(checksum, expectedSha, 'Signed APK SHA-256 mismatch');
  const signature = execFileSync(join(process.env.ANDROID_HOME, 'build-tools/36.0.0/apksigner'),
    ['verify', '--print-certs', apk], { encoding: 'utf8', timeout: 30000 });
  const certs = [...signature.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-f0-9]{64})$/gm)];
  assert.deepEqual(certs.map(match => match[1]), [rcCertificate], 'Unexpected RC signing certificate');
  const manifest = JSON.parse(execFileSync('unzip', ['-p', apk, 'assets/public/release-manifest.json'],
    { encoding: 'utf8', timeout: 15000 }));
  assert.deepEqual(manifest, JSON.parse(readFileSync(artifactFile(dir, 'release-manifest-debug.json'), 'utf8')),
    'Artifact manifest must match the signed APK manifest');
  assert.equal(manifest.packageId, expectedPackage);
  assert.equal(manifest.sdkMode, 'test');
  assert.equal(manifest.apkVariant, 'debug');
  assert.equal(manifest.fixtureNavigation, false);
  if (expectedPackage === azurPackageId) {
    assert.equal(manifest.campaignPlaytest.profile, 'azur21-v1');
    assert.equal(manifest.campaignPlaytest.first, 81);
    assert.equal(manifest.campaignPlaytest.checkpoint, 'new-install-only');
  } else {
    assert.equal(manifest.issuancePolicy.start, 1);
    assert.equal(manifest.issuancePolicy.checkpoint, false);
  }
  assert.match(manifest.commit, /^[a-f0-9]{40}$/);
  assert(Number.isInteger(manifest.androidVersionCode));
  return { apk, checksum, cert: rcCertificate, commit: manifest.commit, code: manifest.androidVersionCode };
}

async function verifyArtifacts({ scenario, buildRun, apkSha, baselineRun, baselineSha }, candidateDir, baselineDir) {
  const azur = scenario === 'azur-sdk';
  const candidate = { run: buildRun, ...verifyApk(candidateDir, apkSha, azur ? azurPackageId : packageId) };
  if (azur) return { scenario, candidate, baseline: null, route: null, fixturePath: null };
  const baseline = scenario === 'upgrade' ? { run: baselineRun, ...verifyApk(baselineDir, baselineSha) } : null;
  if (baseline) assert(candidate.code > baseline.code, 'Upgrade candidate version code must exceed the baseline');

  const fixturePath = artifactFile(candidateDir, 'r255-native-fixtures.json');
  const fixtures = JSON.parse(readFileSync(fixturePath, 'utf8'));
  assert.equal(fixtures.freshL1?.level, 1);
  let route = null;
  if (scenario === 'opening' || scenario === 'rewarded') {
    route = artifactFile(candidateDir, 'issue261-opening.js');
    const { openingRoute, openingMove } = await import(pathToFileURL(resolve(route)));
    const first = openingRoute(fixtures.freshL1.baseId);
    assert.equal(first.level, 1);
    assert(first.actions > 0 && typeof openingMove === 'function', 'Expected an executable L1 route');
  }
  if (scenario === 'window') assert.equal(fixtures.ordered?.length, 4);
  if (scenario === 'sdk' || scenario === 'offline') assert.equal(fixtures.sdk?.packageId, packageId);
  if (scenario === 'upgrade') assert.equal(fixtures.heritage?.packageId, packageId);

  return { scenario, candidate, baseline, route, fixturePath };
}

if (process.argv[1] && basename(process.argv[1]) === 'signed-android-retry.mjs') {
  const inputs = retryInputs(process.env);
  if (process.argv[2] === 'inputs') {
    for (const [key, value] of Object.entries(inputs)) console.log(key + '=' + value);
  } else {
    assert.equal(process.argv[2], 'verify', 'Expected inputs or verify');
    const evidence = await verifyArtifacts(inputs, process.argv[3], process.argv[4]);
    console.log(JSON.stringify(evidence, null, 2));
  }
}
