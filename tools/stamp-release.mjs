import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, readdir, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const json = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const profile = await json('src/config/c8-release.json');
if (!process.env.VITE_ASOC_PROFILE) process.exit(0);
if (process.env.VITE_ASOC_PROFILE !== profile.id) throw Error('Unknown product profile');

const sdkMode = process.env.ASOC_AD_MODE ?? 'disabled';
const apkVariant = process.env.ASOC_APK_VARIANT ?? 'web';
const archivedGameplay = process.env.VITE_ASOC_ARCHIVE_267 === '1';
const extension1000 = process.env.VITE_ASOC_CAMPAIGN_1000 === '1';
if (archivedGameplay && (apkVariant !== 'web' || sdkMode !== 'disabled')) throw Error('The code84 gameplay archive is for web regression only');
const campaignPlaytest = process.env.VITE_ASOC_CAMPAIGN_PLAYTEST;
const playtestReserve = Number(process.env.VITE_ASOC_PLAYTEST_RESERVE ?? 25);
const issuancePolicy=process.env.VITE_ASOC_ISSUANCE;
if(issuancePolicy&&(issuancePolicy!=='rc255-v1'||campaignPlaytest||sdkMode==='live'||apkVariant==='release'||
    apkVariant==='debug'&&process.env.ASOC_RC!=='1'))throw Error('RC255 is limited to a matching L1 demo RC/web build');
if(process.env.ASOC_RC==='1'&&issuancePolicy!=='rc255-v1')throw Error('Native RC requires the matching explicit issuance policy');
if (campaignPlaytest && (!['azur21-v1','hybrid21-v1'].includes(campaignPlaytest) ||
    ![15,25].includes(playtestReserve) || sdkMode === 'live' || apkVariant === 'release' ||
    apkVariant === 'debug' && process.env.ASOC_CAMPAIGN_PLAYTEST !== campaignPlaytest))
  throw Error('Playtest is limited to explicitly matching test/web applications');
if (!['disabled', 'test', 'live'].includes(sdkMode)) throw Error('Invalid advertisement SDK mode');
if (!['debug', 'release', 'web'].includes(apkVariant)) throw Error('Invalid APK variant');
const fixtureNavigation = process.env.VITE_HITAPPS_FIXTURES === '1';
const archivedCampaign = process.env.VITE_ASOC_ARCHIVE_227 === '1';
const archivedEconomy = archivedCampaign || process.env.VITE_ASOC_ARCHIVE_229 === '1';
const archivedMeta = archivedEconomy || process.env.VITE_ASOC_ARCHIVE_230 === '1';
if (extension1000 && (campaignPlaytest || archivedGameplay || archivedCampaign || archivedEconomy || archivedMeta || fixtureNavigation)) throw Error('Invalid campaign1000 build profile');
if (apkVariant === 'release' && sdkMode === 'live' && !extension1000) throw Error('New store candidate requires the 1000-level campaign');
if ((archivedMeta || fixtureNavigation || archivedCampaign || archivedEconomy) && (apkVariant !== 'web' || sdkMode !== 'disabled')) throw Error('Fixtures are limited to offline browser QA');

const dist = fileURLToPath(new URL('dist/', root));
const manifestName = 'release-manifest.json';
const paths = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter(entry => entry.isFile())
  .map(entry => relative(dist, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
  .filter(path => path !== manifestName)
  .sort();
const files = Object.fromEntries(await Promise.all(paths.map(async path => {
  const content = await readFile(join(dist, path));
  return [path, createHash('sha256').update(content).digest('hex')];
})));

const pkg = await json('package.json');
const lock = await json('package-lock.json');
const runtimePin = pkg.dependencies['@danilah/mini-games-kit'].split('#').at(-1);
if (!/^[0-9a-f]{40}$/.test(runtimePin) || !lock.packages['node_modules/@danilah/mini-games-kit'].resolved.endsWith('#' + runtimePin)) {
  throw Error('Expected an identical runtime pin in package.json and the lockfile');
}
const gradle = await readFile(new URL('native/android/app/build.gradle', root), 'utf8');
const [, appId] = gradle.match(/applicationId "([\w.]+)"/);
const [, suffix] = gradle.match(/applicationIdSuffix '([.\w]+)'/);
const [, versionCode] = gradle.match(/versionCode (\d+)/);
const [, androidVersion] = gradle.match(/versionName "([^"]+)"/);
if (pkg.version !== androidVersion) throw Error('Web/Android version mismatch');
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const hybridBank = new URL('src/content/issue267-bank/', root);
const hybridFiles = (await readdir(hybridBank)).filter(name => /^\d+\.json$/.test(name)).sort();
if (!campaignPlaytest && hybridFiles.length === 0) throw Error('Missing issue 267 campaign bank');
const hybridHash = createHash('sha256');
for (const name of hybridFiles) hybridHash.update(name).update('\0').update(await readFile(new URL(name, hybridBank)));

let extensionBank;
if (extension1000) {
  const dir = new URL('src/content/campaign1000-data/', root);
  const packedManifest = await readFile(new URL('manifest.json', dir));
  const info = JSON.parse(packedManifest);
  const index = await readFile(new URL('level-index.json', dir));
  const levels = JSON.parse(index);
  if (info.schema !== 'campaign1000-pack-v1' || info.first !== 201 || info.last !== 1000 || info.geometries !== 2400 || info.profiles !== 7200 || info.shards.length !== 40 || levels.length !== 800 || levels.some((row, i) => row[0] !== 201 + i)) throw Error('Incomplete extension bank');
  for (const [i, row] of info.shards.entries()) {
    const first = 201 + 20 * i, last = first + 19;
    if (row.first !== first || row.last !== last || row.name !== `${first}-${last}.txt`) throw Error('Invalid extension shard index');
    const bytes = await readFile(new URL(row.name, dir));
    if (createHash('sha256').update(bytes).digest('hex') !== row.sha256 || bytes.length !== row.bytes) throw Error('Invalid extension shard ' + row.name);
  }
  const editorial = await readFile(new URL('editorial-r2.json',dir));
  const populations = await readFile(new URL('editorial-population-r2.json',dir));
  const editorialSha256 = createHash('sha256').update(editorial).digest('hex'), populationSha256 = createHash('sha256').update(populations).digest('hex');
  if (editorialSha256 !== '424dc892d4a0f83c514999f04e22db4aaec2e3a615a60fc99bbb5869d34aeb62' || populationSha256 !== '068f1f60f5b2767a6547ec9895370bfed77d1e4b9b76c1ec75e3054fb184531c') throw Error('Uncertified campaign1000 editorial data');
  const reselection = await readFile(new URL('l604-reselection.json',dir));
  const reselectionSha256 = createHash('sha256').update(reselection).digest('hex');
  if (reselectionSha256 !== '824f7117e2edefb300c71c1d059bddd053fb1a0577a45c3678e57b3b7b88bde4') throw Error('Uncertified L604 reselection');
  extensionBank = { reselectionSha256, retiredR2Profiles: 3, version: 'extension1000-r1', editorialRevision: 'extension1000-r2', revisedProfiles: 6786, archivedProfiles: 7200, editorialSha256, populationSha256, first: 201, last: 1000, geometries: 2400, profiles: 7200,
    manifestSha256: createHash('sha256').update(packedManifest).digest('hex'), indexSha256: createHash('sha256').update(index).digest('hex') };
}
const manifest = {
  version: 1, commit, gameVersion: pkg.version, androidVersionCode: Number(versionCode),
  ...profile, runtimePin, sdkMode, apkVariant,
  fixtureNavigation, archivedCampaign, archivedEconomy, archivedMeta,
  balanceVersion: archivedEconomy ? 3 : profile.balanceVersion,
  sdkCapabilities: {
    campaignPause: sdkMode === 'test' || (sdkMode === 'live' && process.env.ASOC_OWNER_ADS_READY === '1'),
    lifeRefill: sdkMode === 'test' || (sdkMode === 'live' && process.env.ASOC_OWNER_LIVES_ADS_READY === '1'),
    rewardedOffers: sdkMode === 'test' || (sdkMode === 'live' && process.env.ASOC_REWARD_OFFERS_ADS_READY === '1'),
    impressionRevenue: sdkMode === 'live' && process.env.ASOC_OWNER_ADS_READY === '1',
  },
  packageId: apkVariant === 'debug' ? appId + suffix + (issuancePolicy==='rc255-v1'?'.rc':campaignPlaytest === 'azur21-v1' ? '.azur' : campaignPlaytest === 'hybrid21-v1' ? '.hybrid' : '') : appId,
  ...(!campaignPlaytest&&!archivedGameplay?{gameplayPolicy:{version:'prerelease267-v1',start:1,campaign:extension1000?1000:200,daily:400,
    ...(extensionBank && { extensionBank }),
    candidateIdentity:issuancePolicy??'production',
    hybridBank: { version: 'hybrid267-r1', levels: hybridFiles.length, sha256: hybridHash.digest('hex') },
    earlyTopics:{version:'heritage-v1',levels:[6,7,10,13],certificatesSha256:
      createHash('sha256').update(await readFile(new URL('src/content/heritage-certificates.json',root))).digest('hex')},
    cozyTopics:{version:'cozy271-v1',levels:[23,37,38,45,47,54,56,60],certificatesSha256:
      createHash('sha256').update(await readFile(new URL('src/content/cozy-topic-certificates.json',root))).digest('hex')},
    diverseTopics:{version:'topics260-v1',first:6,last:30,certificatesSha256:
      createHash('sha256').update(await readFile(new URL('src/content/early-topics260-certificates.json',root))).digest('hex')},
    budgetFormula:'min(Bcurrent,C+max(12,ceil(.15*C)))',
    admissionSha256:createHash('sha256').update(await readFile(new URL('src/content/release255-admission.ts',root))).digest('hex')}}:{}),
  ...(issuancePolicy?{issuancePolicy:{version:issuancePolicy,start:1,checkpoint:false,campaign:extension1000?1000:200,daily:400,
    ...(extensionBank && { extensionBank }),
    azur:{first:81,last:101,reserve:15},
    earlyTopics:{version:'heritage-v1',levels:[6,7,10,13],certificatesSha256:
      createHash('sha256').update(await readFile(new URL('src/content/heritage-certificates.json',root))).digest('hex')},
    diverseTopics:{version:'topics260-v1',first:6,last:30,certificatesSha256:
      createHash('sha256').update(await readFile(new URL('src/content/early-topics260-certificates.json',root))).digest('hex')},
    budgetFormula:'min(Bcurrent,C+max(12,ceil(.15*C)))',
    admissionSha256:createHash('sha256').update(await readFile(new URL('src/content/release255-admission.ts',root))).digest('hex')}}:{}),
  ...(campaignPlaytest ? { campaignPlaytest: { version: 'campaign-playtest246-v1', profile: campaignPlaytest,
    reserve: playtestReserve, first: 81, last: 101, checkpoint: 'new-install-only', authority: 'PRODUCT_ADAPTED' } } : {}),
  webPayload: {
    algorithm: 'sha256 of sorted path, NUL, file sha256, newline',
    sha256: createHash('sha256').update(Object.entries(files).map(([path, sha]) => `${path}\0${sha}\n`).join('')).digest('hex'),
    files,
  },
};
await writeFile(join(dist, manifestName), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Release ${profile.id} ${commit} ${sdkMode}/${apkVariant} ${manifest.webPayload.sha256}`);
