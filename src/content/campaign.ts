import { cozyTopicDeal, cozyTopicSourceId, cozyTopics, isCozyTopicDeal } from './cozy-topics';
import cozyTopicCertificates from './cozy-topic-certificates.json' with { type: 'json' };
import { CAMPAIGN_META, EXTENDED_CHAPTER } from '../config/campaign-meta';
import { extendedCampaign, extendedRecords } from './campaign-meta-bank';
import releaseConfig from '../config/c8-release.json' with { type: 'json' };
import { releaseProfile } from '../config/profile';
import { LIVEOPS_PREVIEW } from '../domain/campaign-lives';
import { RECOVERY_GAMEPLAY } from '../domain/campaign-recovery';
import { RANDOM_JOKER_PREVIEW } from '../domain/random-joker';
import { equalityAttestedDeals, equalityPreviewDeal, isEqualityVariant } from './campaign-v8-equality';
import { expansionDeals } from './expansion';
import { findDaily } from './daily';
import { modifierDeals } from './modifiers';
import data from './campaign.json' with { type: 'json' };
import { coreSpecialBaseIds, coreSpecialDeals } from './campaign-v8-integrated-specials';
import { content8Special, content8SpecialRestart } from './campaign-v8-special';
import { c8CoreTeachingLevels, c8TeachingPresets } from './campaign-v8-ftue';
import { content8BonusDeals, progressiveBonusDeal } from './campaign-v8-bonus';
import { content8FrozenDeal } from './campaign-v8-frozen';
import { content8BoundDeal } from './campaign-v8-bound';
import { HITAPPS_SPECIALS_PREVIEW, oneKeyDeal, picturedSpecialsDeal } from './campaign-v8-hitapps-specials';
import { content8PuzzleDeal } from './campaign-v8-puzzle';
import { content8GoldenDeal } from './campaign-v8-golden';
import { content8StarterDeal } from './campaign-v8-starter';
import { content8ShuffleDeal } from './campaign-v8-shuffle';
import { cardsFor, type TopicSelection } from './topics';
import { introDeal } from './intro';
import { withCurrentRules } from './current-rules';
import { openingDeals } from './opening';
import { content7Deals } from './campaign-v7';
import { content8Dealer, content8Late, content8Wave } from './campaign-v8-dealer';
import { content8Slice } from './campaign-v8-preview';
import { content8DirectorDeals, isC8DirectorVariant, otherC8Layout, selectC8Deal } from './campaign-v8-director';
import { englishBeyondDeal, localizedCampaignDeal, sameLocalizedLevel } from './campaign-v8-locale';
import { beyond80Deals } from './campaign-v8-beyond';
import { hitappsDirectorDeals, hitappsDirectorRecords } from './campaign-v8-hitapps-director';
import { adaptiveBank, selectAdaptiveDeal } from './campaign-v8-adaptive';
import { BEYOND80_PREVIEW, CAMPAIGN_LENGTH, campaignId } from '../domain/progression';
import { CONTENT8_PREVIEW } from '../domain/types';
import type { Attempt, Board, BoardCommand, CampaignIssuance, Deal, Save } from '../domain/types';
import { bindHitappsBank, hitappsGeometry, selectHitappsBank } from './hitapps-r4-bank';
import { CAMPAIGN_CORE_STAGE1, campaignCorePolicy } from '../config/hitapps-r4';
import { bindCampaignCore, recordCoreRotation, selectCampaignCore } from './campaign-core-stage1';
import { playtestLatestCore, playtestCoreById } from './campaign-playtest';
import { semanticExtendedCore } from './meta253-semantic';
import { campaignPlaytest, playtestReserve } from '../config/campaign-playtest';
import {acceptedGameplay267, releaseCandidate255} from '../config/release-candidate';
import { campaign1000Enabled } from '../config/campaign-extension';
import { extensionCampaign, findExtensionDeal, selectExtensionDeal, extensionPassport } from './campaign1000';
import { EXTENSION_FIRST } from './campaign1000-codec';
import {release255Core,release267Core} from './release255';
import { findIssue267AuthoredDeal, issue267AuthoredPassport, selectIssue267AuthoredDeal } from './issue267-bank';
import { heritageDeal, heritageSourceId, heritageThemes, isHeritageDealId } from './heritage';
import heritageCertificates from './heritage-certificates.json' with { type: 'json' };
import { earlyTopicsDeal, earlyTopicsSourceId, isEarlyTopicsDeal } from './early-topics260';
import earlyTopicsCertificates from './early-topics260-certificates.json' with { type: 'json' };

export interface CampaignRecord {
  id: string; version: number; campaignLevel: number; title: string; topics: TopicSelection[];
  initial: Board; winningPath: BoardCommand[]; tags: string[]; authoringSeed: number; searchVisited: number; editorialStatus: string;
}
export const campaignRecords = data as unknown as CampaignRecord[];
export const legacyCampaignDeals: readonly Deal[] = [...campaignRecords.map(record => withCurrentRules({
  id: record.id, version: record.version, campaignLevel: record.campaignLevel, title: record.title,
  cards: cardsFor(record.topics), initial: record.initial, winningPath: record.winningPath,
  editorialStatus: record.editorialStatus, tags: record.tags,
})), ...modifierDeals, ...expansionDeals];
/** Explicit archive for historical QA and persisted attempts; never select it for Next. */
export const content6CampaignDeals: readonly Deal[] = [...openingDeals, ...legacyCampaignDeals.slice(15)];
const content8Campaign = [...content8Dealer, ...content8Wave, ...content8Late];
const specialByLevel = new Map([...content8Special, ...content8BonusDeals].map(deal => [deal.campaignLevel, deal]));
if (releaseProfile?.capabilities.frozenBoundPuzzleGoldenStarter === 'active') {
  for (const deal of coreSpecialDeals) specialByLevel.set(deal.campaignLevel, deal);
}
const hiddenShuffleTrial: Deal = {
  ...content8BonusDeals.find(deal => deal.campaignLevel === 30)!,
  id: 'campaign-c8-hidden-shuffle-030-r1', shufflePolicy: 'hidden-pool-r1',
};
const variants = new Map([
  { deal: content8FrozenDeal, enabled: import.meta.env?.VITE_CONTENT8_FROZEN === '1' },
  { deal: content8BoundDeal, enabled: import.meta.env?.VITE_CONTENT8_BOUND === '1' },
  { deal: oneKeyDeal, enabled: HITAPPS_SPECIALS_PREVIEW },
  { deal: picturedSpecialsDeal, enabled: HITAPPS_SPECIALS_PREVIEW },
  { deal: content8PuzzleDeal, enabled: import.meta.env?.VITE_CONTENT8_SPECIAL === 'puzzle' },
  { deal: content8GoldenDeal, enabled: LIVEOPS_PREVIEW || import.meta.env?.VITE_CONTENT8_SPECIAL === 'gold' },
  { deal: content8StarterDeal, enabled: import.meta.env?.VITE_CONTENT8_SPECIAL === 'starter' },
  { deal: content8ShuffleDeal, enabled: import.meta.env?.VITE_CONTENT8_SPECIAL === 'shuffle' },
  { deal: hiddenShuffleTrial, enabled: import.meta.env?.VITE_CONTENT8_SPECIAL === 'hidden-shuffle' },
].map(({ deal, enabled }) => {
  const base = content8Wave.find(candidate => candidate.campaignLevel === deal.campaignLevel)!;
  if (enabled && !releaseProfile) specialByLevel.set(deal.campaignLevel, deal);
  return [deal.campaignLevel, { deal, ids: new Set([base.id, deal.id, specialByLevel.get(deal.campaignLevel)?.id, ...content8Special.filter(item => item.campaignLevel === deal.campaignLevel).map(item => item.id)]) }] as const;
}));
export const campaignDeals: readonly Deal[] = CONTENT8_PREVIEW
  ? [...content8Campaign.map(deal => specialByLevel.get(deal.campaignLevel) ?? deal), ...(CAMPAIGN_META ? extendedCampaign : BEYOND80_PREVIEW ? beyond80Deals : []), ...extensionCampaign]
  : content7Deals;
const adaptiveBases = [...content8Campaign, ...beyond80Deals, englishBeyondDeal, ...content8Special, ...content8BonusDeals, ...coreSpecialDeals];
const archivedAdaptive = adaptiveBank(adaptiveBases);
const lateAdaptive = adaptiveBank(adaptiveBases, hitappsDirectorDeals.filter(({ deal }) => !deal.id.endsWith('-restart-r1')));
export const lateAdaptiveDeals = [...archivedAdaptive.values()].flatMap(({ tight, relief }) => tight ? [tight, relief] : [relief]);
const jokerBase = content8Wave[0];
export const randomJokerDeal: Deal = { ...jokerBase, id: jokerBase.id + '-random-joker-r1', randomJokerPreview: 1 };
const recoveryBase = content8Wave[0];
const freeRecycles = Math.max(1, recoveryBase.winningPath.filter(move => move.type === 'recycle').length);
export const recoveryDeal: Deal = {
  ...recoveryBase, id: recoveryBase.id + '-finite-recovery-r1',
  recovery: { version: 1, freeRecycles, restoreBase: 60, restoreIncrement: 30 },
  initial: { ...recoveryBase.initial, recyclesLeft: freeRecycles },
  recoveryPaths: undefined,
};
// Keep these definitions addressable even after issuance is disabled.
const releaseDealBySource = new Map<string, Deal>();
const releaseSourceById = new Map<string, string>();
const recoveryBases = [recoveryBase, ...content8BonusDeals.filter(deal => deal.campaignLevel === 22 || deal.campaignLevel === 30)];
const recoveryBaseIds = new Set(recoveryBases.map(deal => deal.id));
const recoveryLevels = new Set(recoveryBases.map(deal => deal.campaignLevel));
for (const source of [...recoveryBases, ...lateAdaptiveDeals, ...hitappsDirectorDeals.map(entry => entry.deal)]) {
  if (!recoveryBaseIds.has(source.adaptive?.baseId ?? source.id) &&
      !(source.id.endsWith('-restart-r1') && recoveryLevels.has(source.campaignLevel))) continue;
  const randomJoker = source.campaignLevel === recoveryBase.campaignLevel;
  const recycles = Math.max(1, source.winningPath.filter(command => command.type === 'recycle').length);
  const deal: Deal = {
    ...source, id: `${source.id}-${releaseConfig.policies.issuance}`,
    ...(source.id.endsWith('-restart-r1') ? {
      bonusSlots: recoveryBases.find(base => base.campaignLevel === source.campaignLevel)?.bonusSlots,
    } : {}),
    initial: { ...source.initial, recyclesLeft: recycles },
    recovery: { ...recoveryDeal.recovery!, freeRecycles: recycles },
    recoveryPaths: undefined,
    ...(randomJoker ? { randomJokerPreview: 1 as const, randomJokerCost: 1 as const } : {}),
  };
  releaseDealBySource.set(source.id, deal);
  releaseSourceById.set(deal.id, source.id);
}
const shuffleBySource = new Map([...releaseDealBySource.values()].filter(deal => deal.campaignLevel === releaseConfig.policies.chargedShuffleLevel).map(source => {
  const deal: Deal = { ...source, id: source.id + '-shuffle-r1', shufflePolicy: 'hidden-pool-r1', shuffleCost: 'charge' };
  releaseSourceById.set(deal.id, releaseSourceById.get(source.id)!);
  return [source.id, deal];
}));
const rightsBySource = new Map([...releaseDealBySource.values(), ...shuffleBySource.values()].map(source => {
  const { randomJokerCoins, unlimitedCoins, unlimitedMs } = releaseConfig.policies.extraHelpers;
  const deal: Deal = {
    ...source, id: source.id + '-rights-r1', randomJokerCost: undefined,
    extraHelpers: { version: 1, ...(source.randomJokerPreview ? { randomJokerCoins } : {}), unlimitedCoins, unlimitedMs },
  };
  releaseSourceById.set(deal.id, releaseSourceById.get(source.id)!);
  return [source.id, deal];
}));
// Shuffle progression is independent of finite stock/recovery. Preserve all published
// sources and attach a new identity after authored/adaptive/generated selection.
const progressionShuffleBySource = new Map([...content8Campaign, ...lateAdaptiveDeals,
  ...hitappsDirectorDeals.map(entry => entry.deal)].filter(source =>
  source.campaignLevel !== releaseConfig.policies.chargedShuffleLevel &&
  releaseConfig.policies.chargedShuffleLevels.includes(source.campaignLevel!)).map(source => {
  const deal: Deal = { ...source, id: source.id + '-shuffle-r2', shufflePolicy: 'hidden-pool-r1', shuffleCost: 'charge' };
  releaseSourceById.set(deal.id, source.id);
  return [source.id, deal];
}));
export const integratedCampaignDeals = [...releaseDealBySource.values(), ...shuffleBySource.values(), ...rightsBySource.values(),
  ...progressionShuffleBySource.values()];

const progressiveBonusBySource = new Map<string, Deal>();
const bonusOrigin = new Map<string, string>();
const authoredCampaignCandidates = [...content8Campaign, ...beyond80Deals, englishBeyondDeal, ...integratedCampaignDeals,
  ...coreSpecialDeals, ...content8DirectorDeals, ...lateAdaptiveDeals, ...hitappsDirectorDeals.map(entry => entry.deal),
  ...content8Special, ...content8SpecialRestart, ...content8BonusDeals];
for (const source of authoredCampaignCandidates) {
  if ((source.campaignLevel ?? 0) > 80 || source.campaignLevel === 8 || source.campaignLevel === releaseConfig.policies.chargedShuffleLevel) continue;
  const offered = progressiveBonusDeal(source);
  if (offered !== source) {
    progressiveBonusBySource.set(source.id, offered);
    bonusOrigin.set(offered.id, source.id);
  }
}
const teachingByLevel = new Map(c8TeachingPresets.map(({ deal, base }) => [base.campaignLevel!, { deal, base }]));
const teachingOriginal = new Map(c8TeachingPresets.map(({ deal, base }) => [deal.id, base.id]));
const all = new Map([...c8TeachingPresets.map(({ deal }) => deal), introDeal, ...legacyCampaignDeals, ...openingDeals, ...content7Deals, ...content8Slice,
  ...authoredCampaignCandidates, ...progressiveBonusBySource.values(), equalityPreviewDeal, ...equalityAttestedDeals, randomJokerDeal, recoveryDeal,
  ...[...variants.values()].map(({ deal }) => deal)].map(deal => [deal.id, deal]));
const hitappsR4Bank = bindHitappsBank(all);
for (const { deal } of hitappsR4Bank.values()) {
  if (all.has(deal.id)) throw Error(`Duplicate immutable deal: ${deal.id}`);
  all.set(deal.id, deal);
}
const campaignCore = bindCampaignCore(all, hitappsR4Bank);
for (const { deal } of campaignCore.byId.values()) {
  if (all.has(deal.id)) throw Error(`Duplicate immutable deal: ${deal.id}`);
  all.set(deal.id, deal);
}
const recentExtended = new Map<number, ReturnType<typeof bindCampaignCore>>();
function coreFor(level: number, allowPlaytest = true, allowSemantic = true, allowRC = true):ReturnType<typeof bindCampaignCore> {
  if(allowRC&&acceptedGameplay267)return release267Core(level,coreFor(level,false,true,false));
  if(allowRC&&releaseCandidate255)return release255Core(level,coreFor(level,false,true,false));
  const trial = allowPlaytest && playtestLatestCore(level);
  if (trial) return trial;
  if (level < EXTENDED_CHAPTER.first) return campaignCore;
  const semantic=allowSemantic&&semanticExtendedCore(level);if(semantic)return semantic;
  let bank = recentExtended.get(level);
  if (!bank) {
    const template = extendedCampaign[level - EXTENDED_CHAPTER.first];
    if (!template) throw Error(`Unknown campaign level ${level}`);
    bank = bindCampaignCore(new Map([[template.id, template]]), new Map(), extendedRecords(level));
  }
  recentExtended.delete(level);
  recentExtended.set(level, bank);
  if (recentExtended.size > 4) recentExtended.delete(recentExtended.keys().next().value!);
  return bank;
}
const heritageHashes: Readonly<Record<string, string>> = heritageCertificates;
type CampaignCoreLayout = NonNullable<ReturnType<ReturnType<typeof bindCampaignCore>['byId']['get']>>;
const heritageLayouts = new Map<string, CampaignCoreLayout>();
const earlyTopicsHashes: Readonly<Record<string, string>> = earlyTopicsCertificates;
const earlyTopicsLayouts = new Map<string, CampaignCoreLayout>();
const cozyLayouts = new Map<string, CampaignCoreLayout>();
const cozyHashes: Readonly<Record<string, string>> = cozyTopicCertificates;
function coreById(id: string): CampaignCoreLayout | undefined {
  if (isCozyTopicDeal(id)) {
    const cached = cozyLayouts.get(id);
    if (cached) return cached;
    const source = coreById(cozyTopicSourceId(id));
    const hash = cozyHashes[id];
    if (!source || !hash) return;
    const deal = cozyTopicDeal(source.deal);
    if (deal.id !== id) return;
    const entry = { ...source, deal, hash };
    cozyLayouts.set(id, entry);
    return entry;
  }
  if (isEarlyTopicsDeal(id)) {
    const cached = earlyTopicsLayouts.get(id);
    if (cached) return cached;
    const source = coreById(earlyTopicsSourceId(id));
    const hash = earlyTopicsHashes[id] ?? earlyTopicsHashes[id.replace('-prerelease267-v1', '-rc255-v1')];
    if (!source || !hash) return;
    const deal = earlyTopicsDeal(source.deal);
    if (deal.id !== id) return;
    const entry = { ...source, deal, hash };
    earlyTopicsLayouts.set(id, entry);
    return entry;
  }
  if (isHeritageDealId(id)) {
    const cached = heritageLayouts.get(id);
    if (cached) return cached;
    const source = coreById(heritageSourceId(id));
    const hash = heritageHashes[id] ?? heritageHashes[id.replace('-prerelease267-v1', '-rc255-v1')];
    if (!source || !hash || !source.deal.issuance255) return;
    const deal = heritageDeal(source.deal);
    if (deal.id !== id) return;
    const entry = { ...source, deal, hash };
    heritageLayouts.set(id, entry);
    return entry;
  }
  if(id.includes('-rc255-v1')){
    const level=Number(/^campaign-ha4-(\d+)-/.exec(id)?.[1]);
    if(Number.isSafeInteger(level)&&level>=6&&level<=200)
      return release255Core(level,coreFor(level,false,true,false)).byId.get(id);
    return;
  }
  if(id.includes('-prerelease267-v1')){
    const level=Number(/^campaign-ha4-(\d+)-/.exec(id)?.[1]);
    if(Number.isSafeInteger(level)&&level>=1&&level<=200)
      return release267Core(level,coreFor(level,false,true,false)).byId.get(id);
    return;
  }
  const trial = playtestCoreById(id);
  if (trial) return trial;
  const first = campaignCore.byId.get(id);
  if (first) return first;
  const level = Number(/^campaign-ha4-(\d+)-/.exec(id)?.[1]);
  if (!Number.isSafeInteger(level) || level < EXTENDED_CHAPTER.first ||
      level >= EXTENDED_CHAPTER.first + EXTENDED_CHAPTER.count) return;
  return semanticExtendedCore(level)?.byId.get(id) ?? coreFor(level, false, false, false).byId.get(id);
}

/** Immutable ordinary source bank for bounded RC authoring and regression controls. */
export const archivedCampaignCore = (level:number) => coreFor(level,false,true,false);

export const hitappsR4Deals = () => hitappsR4Bank.values();
export const campaignCoreDeals = () => Array.from(campaignCore.byId.values()).filter(entry => !entry.deal.id.endsWith('-m1')).values();
export const campaignLevelPreview = (deal: Deal | undefined) => CAMPAIGN_CORE_STAGE1 && deal && (deal.campaignLevel ?? 0) <= 15
  ? campaignCore.byLevel.get(deal.campaignLevel!)?.[0]?.deal ?? deal : deal;
export const findDeal = (id: string) => all.get(id) ?? (campaign1000Enabled ? findExtensionDeal(id) : undefined) ?? findIssue267AuthoredDeal(id) ?? coreById(id)?.deal ?? findDaily(id);
/** Includes every campaign definition that can be restored from a saved Deal ID. */
export const savedDealDefinitions = () => all.values();
export function isCurrentCampaignDeal(dealId: string, base: Deal): boolean {
  if (campaign1000Enabled && (base.campaignLevel ?? 0) >= EXTENSION_FIRST)
    return findExtensionDeal(dealId)?.campaignLevel === base.campaignLevel;
  const authored = findIssue267AuthoredDeal(dealId);
  if (authored) return authored.campaignLevel === base.campaignLevel;
  const r4 = coreById(dealId) ?? hitappsR4Bank.get(dealId);
  if (r4) return r4.deal.campaignLevel === base.campaignLevel;
  dealId = bonusOrigin.get(dealId) ?? dealId;
  dealId = teachingOriginal.get(dealId) ?? releaseSourceById.get(dealId) ?? dealId;
  const previewIds = CONTENT8_PREVIEW ? variants.get(base.campaignLevel)?.ids : undefined;
  if (CONTENT8_PREVIEW && dealId === recoveryDeal.id && base.id === recoveryBase.id) return true;
  if (CONTENT8_PREVIEW && dealId === randomJokerDeal.id && base.id === jokerBase.id) return true;
  if (CONTENT8_PREVIEW && isEqualityVariant(dealId, base.id)) return true;
  if (CONTENT8_PREVIEW && dealId === base.id + '-restart-r1' && content8SpecialRestart.some(deal => deal.id === dealId)) return true;
  if (previewIds?.has(base.id) && previewIds.has(dealId)) return true;
  const adaptiveBase = CONTENT8_PREVIEW ? all.get(dealId)?.adaptive?.baseId : undefined;
  if (adaptiveBase && (adaptiveBase === base.id || sameLocalizedLevel(adaptiveBase, base))) return true;
  const sourceId = adaptiveBase ?? dealId;
  if (adaptiveBase && base.bonusSlots && content8Campaign.find(item => item.campaignLevel === base.campaignLevel)?.id === adaptiveBase)
    return true;
  const origin = coreSpecialBaseIds.get(sourceId);
  const baseOrigin = coreSpecialBaseIds.get(base.id);
  if ((origin || baseOrigin) && (origin ?? sourceId) === (baseOrigin ?? base.id)) return true;
  return dealId === base.id || sameLocalizedLevel(dealId, base) || (CONTENT8_PREVIEW && isC8DirectorVariant(dealId, base.id));
}
export function selectCampaignDeal(save: Save, base: Deal, previous?: Attempt): Deal {
  if (!CONTENT8_PREVIEW) return base;
  const level = base.campaignLevel!;
  if (campaign1000Enabled && level >= EXTENSION_FIRST) return selectExtensionDeal(save, level, previous, previous && findDeal(previous.dealId));
  const lesson = teachingByLevel.get(level);
  if (CAMPAIGN_CORE_STAGE1 && level <= CAMPAIGN_LENGTH && (level < EXTENDED_CHAPTER.first || CAMPAIGN_META)) {
    // Rotation compares the physical layout of the prior attempt to the source bank.
    const previousDeal = previous && findDeal(cozyTopicSourceId(heritageSourceId(earlyTopicsSourceId(previous.dealId))));
    if (acceptedGameplay267) {
      const authored = selectIssue267AuthoredDeal(save, level, previous, previousDeal);
      if (authored) return authored;
    }
    const firstEncounter = level > 15 && previousDeal?.campaignLevel !== level &&
      !save.platform?.completedCampaign.includes(campaignId(level));
    // The archived exact demos contain commands whose target positions are part of the lesson.
    const hasVersionedSlotLesson = acceptedGameplay267 && (level === 18 || level === 22);
    if (firstEncounter && !hasVersionedSlotLesson && lesson?.base.id === base.id) return lesson.deal;
    if (firstEncounter && !hasVersionedSlotLesson && (base.training || c8CoreTeachingLevels.has(level))) return base;
    const selected = selectCampaignCore(coreFor(level), save, base, previous, previousDeal);
    if (!acceptedGameplay267 && !releaseCandidate255) return selected;
    const localized = acceptedGameplay267 && cozyTopics[level] ? cozyTopicDeal(selected)
      : earlyTopicsDeal(heritageThemes[level] ? heritageDeal(selected) : selected);
    if (localized === selected) return selected;
    const certified = coreById(localized.id);
    if (!certified) throw Error(`Uncertified opening definition: ${localized.id}`);
    return certified.deal;
  }
  if (releaseProfile && lesson?.base.id === base.id && !save.platform?.completedCampaign.includes(campaignId(base.campaignLevel!)))
    return lesson.deal;
  if (!releaseProfile && RECOVERY_GAMEPLAY && base.id === recoveryBase.id) return recoveryDeal;
  if (RANDOM_JOKER_PREVIEW && base.id === jokerBase.id) return randomJokerDeal;
  const composed = campaignAuthoringTemplate(save, base, previous);
  if (!releaseProfile) return composed;
  const firstClear = !save.platform?.completedCampaign.includes(campaignId(level));
  if ((base.training || c8CoreTeachingLevels.has(level)) && firstClear ||
      level === releaseConfig.policies.chargedShuffleLevel && !save.campaign?.tutorials.includes('ftue:shuffle-used:r1')) return composed;
  return selectHitappsBank(hitappsR4Bank, save, base, composed, previous) ?? composed;
}

/** Offline authoring starts from the authored card and mechanic contract. */
export function campaignAuthoringTemplate(save: Save, base: Deal, previous?: Attempt): Deal {
  if (campaign1000Enabled && (base.campaignLevel ?? 0) >= EXTENSION_FIRST) return selectExtensionDeal(save, base.campaignLevel!, previous, previous && findDeal(previous.dealId));
  const selected = localizedCampaignDeal(save, selectC8Deal(save, base, previous));
  const original = previous && (bonusOrigin.get(previous.dealId) ?? previous.dealId);
  const previousSource = original && (releaseSourceById.get(original) ?? original);
  const candidate = selectAdaptiveDeal(save, selected, lateAdaptive, previousSource ? { ...previous!, dealId: previousSource } : previous);
  return releaseProfile ? composeReleaseDeal(candidate) : candidate;
}

function composeReleaseDeal(candidate: Deal): Deal {
  const composed = releaseDealBySource.get(candidate.id) ?? candidate;
  const withShuffle = releaseProfile?.capabilities.proofShuffle === 'active'
    ? shuffleBySource.get(composed.id) ?? progressionShuffleBySource.get(composed.id) ?? composed : composed;
  const withRights = releaseProfile?.policies.economy === 'c8-non-iap-rights-r1'
    ? rightsBySource.get(withShuffle.id) ?? withShuffle : withShuffle;
  return progressiveBonusBySource.get(withRights.id) ?? withRights;
}

const directorRecordsById = new Map(hitappsDirectorRecords.map(record => [record.id, record]));

export function campaignIssuance(save: Save, target: Deal, selected: Deal, previous?: Attempt): CampaignIssuance | undefined {
  if (!releaseProfile || selected.campaignLevel === undefined) return;
  const extension = campaign1000Enabled && extensionPassport(selected, target, releaseProfile.id, campaignCorePolicy, previous);
  if (extension) return extension;
  const authored = issue267AuthoredPassport(selected, target, releaseProfile.id, campaignCorePolicy, previous);
  if (authored) return authored;
  const core = coreById(selected.id);
  if (core) return { version: 1, profile: releaseProfile.id, policy: campaignCorePolicy, baseId: core.record.baseId,
    dealId: selected.id, baseBudget: selected.issuance255?selected.issuance255.baseBudget:core.record.deal.initial.movesLeft,
    effectiveBudget: selected.initial.movesLeft, source: 'certified-seed',
    ...(selected.issuance255?{releaseCandidate:selected.issuance255}:{}),
    seed: { value: core.record.seed, inputHash: selected.issuance255?.inputHash??core.record.sourceHash, boardHash: core.hash,
      routeHash: selected.issuance255?.routeHash??core.record.routeHash },
    ...(campaignPlaytest && selected.id.includes('-pt246-') ? { admission: {
      version: 'campaign-playtest246-v1' as const, profile: campaignPlaytest, reserve: playtestReserve,
    } } : {}),
    rotation: recordCoreRotation(core, previous), equality: selected.campaignLevel >= 16 ? 'unknown-cohort' : 'not-eligible' };
  const r4 = hitappsR4Bank.get(selected.id);
  if (r4) return { version: 1, profile: releaseProfile.id, policy: releaseProfile.policies.rules4Issuance, baseId: r4.record.baseId,
    dealId: selected.id, baseBudget: findDeal(r4.record.baseId)?.initial.movesLeft ?? null, effectiveBudget: selected.initial.movesLeft,
    source: 'certified-seed', seed: { value: r4.record.seed, inputHash: r4.record.sourceHash, boardHash: r4.hash, routeHash: r4.record.routeHash },
    equality: 'unknown-cohort' };
  const original = bonusOrigin.get(selected.id) ?? selected.id;
  const candidateId = releaseSourceById.get(original) ?? original;
  const generated = directorRecordsById.get(candidateId);
  const source = generated ? 'certified-seed' : selected.adaptive ? 'budget-r2' :
    isC8DirectorVariant(candidateId, target.id) ? 'director-r1' : 'authored';
  const base = generated ? findDeal(generated.baseId)! : target;
  const eligibleLevel = selected.campaignLevel >= 16 && !save.platform?.completedCampaign.includes(campaignId(selected.campaignLevel));
  return {
    version: 1, profile: releaseProfile.id, policy: releaseProfile.policies.issuance,
    baseId: base.id, dealId: selected.id, baseBudget: base.initial.movesLeft, effectiveBudget: selected.initial.movesLeft,
    source,
    ...(generated ? { seed: { value: generated.seed, inputHash: generated.inputHash, boardHash: generated.boardHash, routeHash: generated.routeHash } } : {}),
    equality: eligibleLevel ? 'unknown-cohort' : 'not-eligible',
  };
}

export function campaignRedeal(attempt: Attempt): Deal | undefined {
  if (!CONTENT8_PREVIEW || attempt.daily || attempt.board.phase !== 'exhausted' || attempt.board.movesLeft !== 0) return;
  const current = findDeal(attempt.dealId);
  if (current) return otherC8Layout(current);
}


export const layoutFingerprint = hitappsGeometry;

function ruleFamily(deal: Deal) {
  return JSON.stringify([Object.keys(deal.cards).sort(), deal.lock?.requiredKeys.length, deal.frozen, deal.bound, deal.puzzle,
    deal.golden, deal.starter, Boolean(deal.recovery), deal.extraHelpers, deal.shufflePolicy, deal.bonusSlots,
    deal.initial.foundations.length, deal.initial.tableau.length, deal.difficultyTier]);
}

/** Pass only replay-certified layouts from the same campaign and rule family. */
export function selectRetryLayout(save: Save, base: Deal, current: Deal): Deal | undefined {
  const level = base.campaignLevel!;
  if (campaign1000Enabled && level >= EXTENSION_FIRST) {
    const next = selectExtensionDeal(save, level, save.attempt, current);
    return next.id !== current.id && (layoutFingerprint(next) !== layoutFingerprint(current) ||
      (save.attempt.board.phase === 'exhausted' && (next.initial.movesLeft ?? 0) > (current.initial.movesLeft ?? 0))) ? next : undefined;
  }
  if (CAMPAIGN_CORE_STAGE1 && level <= CAMPAIGN_LENGTH && (level < EXTENDED_CHAPTER.first || CAMPAIGN_META)) {
    if (level === 1 || hitappsR4Bank.get(current.id)?.record.use === 'feature-check') return;
    const next = selectCampaignDeal(save, base, save.attempt);
    if (findIssue267AuthoredDeal(next.id) && save.attempt.board.phase === 'exhausted' &&
        (next.initial.movesLeft ?? 0) > (current.initial.movesLeft ?? 0)) return next;
    return layoutFingerprint(next) !== layoutFingerprint(current) ? next : undefined;
  }
  const mastered = save.platform?.completedCampaign.includes(campaignId(level));
  if (!mastered && (level <= 4 || teachingByLevel.has(level) || c8CoreTeachingLevels.has(level) ||
      level === releaseConfig.policies.chargedShuffleLevel && !save.campaign?.tutorials.includes('ftue:shuffle-used:r1'))) return;
  const source = hitappsR4Bank.get(current.id);
  if (source && source.record.use !== 'campaign') return;
  const desired = selectCampaignDeal(save, base, save.attempt);
  const fingerprint = layoutFingerprint(current);
  if (layoutFingerprint(desired) !== fingerprint) return desired;
  const family = ruleFamily(desired), budget = desired.initial.movesLeft ?? 0;
  const alternatives = [...new Map(authoredCampaignCandidates.filter(candidate => candidate.campaignLevel === level)
    .map(composeReleaseDeal).map(candidate => [candidate.id, candidate])).values()]
    .filter(candidate => ruleFamily(candidate) === family && layoutFingerprint(candidate) !== fingerprint);
  alternatives.sort((a, b) => Math.abs((a.initial.movesLeft ?? 0) - budget) - Math.abs((b.initial.movesLeft ?? 0) - budget));
  return alternatives[0];
}
