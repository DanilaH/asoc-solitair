import { notificationExperience, notificationState, validNotifications } from '../domain/notifications/state';
import { notificationFacts } from '../domain/notifications/providers';
import { cozyCosmetics } from '../domain/cozy-cosmetics';
import { validCampaignDirector } from '../domain/campaign-director';
import { validCollectionLedger } from '../domain/events/collection';
import { validTreasureProgress } from '../domain/events/treasure';
import { emptyAttemptCounts } from './product-analytics';
import { validReminderTime } from '../domain/engagement';
import { readAnalyticsJournal } from './committed-analytics';
import { validWinStreak } from '../domain/events/win-streak';
import { E4_M1, M1 } from '../config/economy';
import { validRestoreUndo } from '../domain/history';
import { validProductOffers } from '../domain/commerce/product-offers';
import { validCombo } from '../domain/events/combo';
import { validDailyBonus } from '../domain/events/daily-bonus';
import { supportsUnlimited, validUnlimitedAccess, validUnlimitedClock } from '../domain/campaign-recovery';
import { migrateRandomJokerRights, validRandomJokerAccess, validRandomJokerRights } from '../domain/random-joker-rights';
import { validLavaRun } from '../domain/events/campaign-liveops';
import { releaseProfile } from '../config/profile';
import { dailyModeAvailable, dailyTasksAvailable } from '../domain/progression';
import { migrateCampaignLives, validCampaignLives } from '../domain/campaign-lives';
import { validStoreProgress } from '../domain/commerce/storefront';
import { validCampaignAds } from '../domain/campaign-advertising';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { StorageAdapter } from '@danilah/mini-games-kit/platform';
import { dayNumber, metaState, milestoneRewards } from '../domain/meta';
import { BALANCE, LEGACY_BALANCE } from '../domain/balance';
import { validRewardOffers } from '../domain/reward-offers';
import { validOfferCampaignJournal } from '../domain/commerce/offer-campaigns';
import { validCommerceJournal } from '../domain/commerce/orders';
import { validEventLedger } from '../domain/events/ledger';
import { validPicture } from '../domain/events/picture';
import { migrateTaskSignalHistory, validDailyTasks } from '../domain/events/daily-tasks';
import { applyBoard, assertBoard, boardKey, boardRules } from '../domain/engine';
import { repairHammerJoker } from '../domain/hitapps-board';
import { parseSavedState, serializeSave } from './save-undo';
import { MAX_UNDO_HISTORY } from '../domain/history';
import { DIFFICULTY_WINDOW } from '../domain/difficulty';
import { BALANCE_VERSION, CONTENT_VERSION, RULES_VERSION, type Attempt, type CampaignOutcome, type Deal, type Save } from '../domain/types';

export const SAVE_KEY = 'asoc-solitaire.save.v1';
interface StorageBridge {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
  remove(options: { key: string }): Promise<void>;
}
export function createStorage(bridge?: StorageBridge): StorageAdapter {
  if (!bridge && !Capacitor.isNativePlatform()) return {
    async getItem(key) { return localStorage.getItem(key); }, async setItem(key, value) { localStorage.setItem(key, value); }, async removeItem(key) { localStorage.removeItem(key); },
  };
  const native = bridge ?? registerPlugin<StorageBridge>('SolitaireStorage');
  return { async getItem(key) { return (await native.get({ key })).value; }, async setItem(key, value) { await native.set({ key, value }); }, async removeItem(key) { await native.remove({ key }); } };
}
const natural = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0;
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(s => typeof s === 'string' && s.length <= 200) && new Set(v).size === v.length;
export type DealSource = Deal | ((id: string) => Deal | undefined);
export function decodeSave(raw: string, source: DealSource, migrateRights = true): Save {
  const save = parseSavedState(raw);
  const deal = typeof source === 'function' ? source(save.attempt?.dealId) : source;
  if (!deal) throw Error('Неизвестная раздача. Сохранение оставлено без изменений.');
  const legacy = save.rulesVersion === 1 && save.balanceVersion === 1 && ((save.contentVersion === 1 && deal.id === 'intro-001') || (save.contentVersion === 2 && (deal.campaignLevel ?? 0) <= 20));
  const previous = save.rulesVersion === 2 && ((save.contentVersion === 3 && save.balanceVersion === 2) || (save.contentVersion === 4 && save.balanceVersion === 3));
  const v2 = save.rulesVersion === 2 && save.contentVersion === 5 && save.balanceVersion === 3;
  const archived = save.rulesVersion === 3 && save.contentVersion === 5 && save.balanceVersion === 3;
  const content6 = save.rulesVersion === 3 && save.contentVersion === 6 && save.balanceVersion === 3;
  const content7 = CONTENT_VERSION === 8 && save.rulesVersion === 3 && save.contentVersion === 7 && save.balanceVersion === 3;
  const attempts=[save.attempt,...Object.values(save.parked??{})];
  const prematureIdentity = attempts.some(a => a && [6, 7, 8].some(revision =>
    save.contentVersion < revision && a.dealId.startsWith(`campaign-c${revision}-`)));
  const economyUpgrade = E4_M1 && save.rulesVersion === RULES_VERSION && save.contentVersion === CONTENT_VERSION && save.balanceVersion === 3;
  const migration = legacy || previous || v2 || archived || content6 || content7 || economyUpgrade;
  if (save.schema !== 1 || (!migration && (save.rulesVersion !== RULES_VERSION || save.contentVersion !== CONTENT_VERSION || save.balanceVersion !== BALANCE_VERSION)) || save.attempt.dealId !== deal.id || prematureIdentity) throw Error('Сохранение другой версии. Исходные данные оставлены на устройстве.');
  // Tag every active/parked board before advancing the envelope. Undo may never change rules.
  const previousRules = save.rulesVersion < 3;
  for (const attempt of [save.attempt, ...Object.values(save.parked ?? {})]) {
    if (!attempt || !Array.isArray(attempt.undo)) throw Error('Повреждена история');
    const rules = attempt.board.rulesVersion ?? (previousRules ? 2 : RULES_VERSION);
    if (previousRules && rules !== 2) throw Error('Правила попытки не согласованы с сохранением');
    for (const board of [attempt.board, ...attempt.undo]) {
      board.rulesVersion ??= rules;
      if (boardRules(board) !== rules) throw Error('Отмена меняет правила попытки');
      // 0.20.4 could add Continue's budget to an expired Unlimited snapshot
      // without changing its phase. Both the live and parked codecs still validate the board.
      if (attempt.continued === true && attempt.unlimited?.expired === true &&
          board.phase === 'exhausted' && board.movesLeft === BALANCE.continueMoves &&
          board.retainedMoves === undefined) board.phase = 'playing';
    }
  }
  if (legacy || previous) save.profile.jokers ??= BALANCE.initialJokers;
  if (migration) { save.rulesVersion = RULES_VERSION; save.contentVersion = CONTENT_VERSION; save.balanceVersion = BALANCE_VERSION; }
  const history = save.attempt.undo;
  for (let i = 1; i < history.length; i++) history[i] = repairHammerJoker(history[i], history[i - 1], deal) ?? history[i];
  save.attempt.board = repairHammerJoker(save.attempt.board, history.at(-1), deal) ?? save.attempt.board;
  assertBoard(save.attempt.board, deal);
  if (save.attempt.verifiedTaskHints !== undefined && !natural(save.attempt.verifiedTaskHints)) throw Error('Повреждён учёт подсказок');
  const staged = save.attempt.stagedHint;
  if (staged !== undefined) {
    const command=staged?.action;
    const location=(loc:{kind:string;index:number})=>loc&&['tableau','foundation','waste'].includes(loc.kind)&&natural(loc.index);
    if (!staged || staged.version!==1 || typeof staged.key!=='string' || staged.key.length>100000 || !command ||
      !(['draw','recycle'].includes(command.type) || command.type==='transfer'&&location(command.from)&&location(command.to)))
      throw Error('Повреждена ожидающая подсказка');
    // A slot, Shuffle or late receipt may invalidate the offer. No charge was spent.
    if (staged.key!==boardKey(save.attempt.board)) delete save.attempt.stagedHint;
    else {
      try { if (typeof applyBoard(save.attempt.board,command,deal)==='string') delete save.attempt.stagedHint; }
      catch { delete save.attempt.stagedHint; }
    }
  }
  if (save.attempt.lessonHint !== undefined) {
    const command = save.attempt.lessonHint;
    const location = (loc: { kind: string; index: number }) => loc && ['tableau', 'foundation', 'waste'].includes(loc.kind) && natural(loc.index);
    if (deal.training !== 'hint' || !command || !(['draw', 'recycle'].includes(command.type) ||
      command.type === 'transfer' && location(command.from) && location(command.to)) ||
      typeof applyBoard(save.attempt.board, command, deal) === 'string') throw Error('Повреждена учебная подсказка');
  }
  const teachingAds = save.attempt.teachingAds;
  if (teachingAds !== undefined && (!teachingAds || teachingAds.version !== 1 ||
      !natural(teachingAds.ordinary))) throw Error('Повреждена защита обучения');
  if (!natural(save.revision) || typeof save.attempt.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(save.attempt.id)) throw Error('Повреждён номер сохранения');
  for (const value of [save.profile.coins, save.profile.hints, save.profile.undos, save.profile.jokers, save.profile.wins, save.attempt.streak.coins]) if (!natural(value)) throw Error('Повреждён профиль');
  const streak = save.attempt.streak;
  if (save.attempt.combo !== undefined && (deal.daily || (deal.campaignLevel ?? 0) < 5 || !validCombo(save.attempt.combo)))
    throw Error('Повреждена серия переносов');
  if (!natural(streak.tier) || streak.tier > 3 || !natural(streak.progress) || streak.progress >= 4 + streak.tier || !strings(streak.counted)) throw Error('Повреждена серия');
  if (!strings(save.profile.rewards) || !Array.isArray(save.attempt.undo)) throw Error('Повреждена история');
  save.attempt.undo.forEach(board => {
    assertBoard(board, deal);
    if (board.tableau.length !== save.attempt.board.tableau.length ||
      board.foundations.length !== save.attempt.board.foundations.length) throw Error('Повреждены бонусные места в истории');
  });
  // Validate the full old history before discarding only its oldest entries.
  if (['sfx', 'haptics', 'reducedMotion'].some(key => typeof save.settings[key as keyof Save['settings']] !== 'boolean')) throw Error('Повреждены настройки');
  if (save.platform) {
    const p = save.platform;
    if (![p.receipts, p.continuedAttempts, p.completedCampaign].every(strings) || ![p.continueCredits, p.winsSinceInterstitial, p.lastFullscreenAt].every(natural)) throw Error('Повреждён журнал выдач');
    const videos = p.continueVideos;
    const validId = (id: unknown) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id);
    if (videos !== undefined && (!videos || videos.version !== 1 || !Array.isArray(videos.quotes) ||
        !videos.quotes.every(row => row && validId(row.attempt) && validId(row.dealId) &&
          ['campaign', 'daily'].includes(row.mode) && ['pending', 'credit'].includes(row.status)) ||
        new Set(videos.quotes.map(row => row.attempt)).size !== videos.quotes.length)) throw Error('Повреждена история видео');
    const cadence = p.fullscreenCadence;
    const slots = p.bonusSlotCredits;
    if (slots !== undefined && (!slots || slots.version !== 1 || !natural(slots.foundation) || !natural(slots.tableau)))
      throw Error('Повреждён запас слотов');
    if (cadence !== undefined && (!cadence || cadence.version !== 1 ||
      typeof cadence.lastShownId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(cadence.lastShownId) || p.lastFullscreenAt === 0)) {
      throw Error('Повреждена история показов');
    }
  }
  if (save.campaignDirector !== undefined && !validCampaignDirector(save.campaignDirector))
    throw Error('Повреждён директор кампании');
  if (save.difficultyHistory !== undefined && (!Array.isArray(save.difficultyHistory) ||
    save.difficultyHistory.length > DIFFICULTY_WINDOW || save.difficultyHistory.some(entry =>
      !entry || !natural(entry.restarts) || !['Clean', 'ExtraSteps', 'Restart'].includes(entry.outcome) ||
      (entry.outcome === 'Restart') !== (entry.restarts > 0)))) throw Error('Повреждена история сложности');
  if (save.difficultyPenalty !== undefined && (!Number.isSafeInteger(save.difficultyPenalty) ||
    Math.abs(save.difficultyPenalty) > 100)) throw Error('Повреждён коэффициент сложности');
  const validOutcome = (entry: CampaignOutcome) => entry && natural(entry.restarts) &&
    ['Clean', 'ExtraSteps', 'Restart'].includes(entry.outcome) && (entry.restarts > 0) === (entry.outcome === 'Restart');
  const sourceHistory = save.sourceDifficultyHistory;
  if ((sourceHistory !== undefined && (!Array.isArray(sourceHistory) || sourceHistory.length > DIFFICULTY_WINDOW ||
      !sourceHistory.every(validOutcome))) || (save.attempt.sourceDifficulty !== undefined &&
      (deal.daily || deal.campaignLevel === undefined || !validOutcome(save.attempt.sourceDifficulty)))) {
    throw Error('Повреждены исходные события сложности');
  }
  if (save.sourceDifficultyPenalty !== undefined && (!sourceHistory || sourceHistory.length < DIFFICULTY_WINDOW ||
    !Number.isSafeInteger(save.sourceDifficultyPenalty) || Math.abs(save.sourceDifficultyPenalty) > 100)) {
    throw Error('Повреждён исходный коэффициент сложности');
  }
  if (save.equality !== undefined) {
    const state = save.equality;
    if (!state || state.version !== 1 || ![state.eligible, state.attempted, state.selected, state.issued, state.lost, state.completed].every(natural) ||
      state.attempted > state.eligible || state.selected > state.attempted || state.issued !== state.selected ||
      state.completed > state.issued || state.lost > state.issued || Boolean(state.last) !== (state.issued > 0)) {
      throw Error('Повреждена история выдачи особой раздачи');
    }
    const last = state.last;
    if (last !== undefined && (!last || typeof last.attemptId !== 'string' || typeof last.dealId !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(last.attemptId) || !/^[a-zA-Z0-9_-]{1,100}$/.test(last.dealId) ||
      !natural(last.dealVersion) || last.dealVersion === 0 || typeof last.policyVersion !== 'string' || !last.policyVersion ||
      (last.segment !== undefined && !['NonPayer', 'Payer', 'PotentialPayer', 'SleepPayer'].includes(last.segment)) ||
      (last.cohortEvidence !== undefined && !['controlled-fixture', 'verified-provider'].includes(last.cohortEvidence)) ||
      (last.seed !== undefined && (!Number.isSafeInteger(last.seed) || last.seed <= 0 || last.seed > 2147483647)) ||
      (last.attestation !== undefined && (typeof last.attestation !== 'string' || !/^[a-f0-9]{64}$/.test(last.attestation))) ||
      (last.providerRevision !== undefined && (last.cohortEvidence !== 'verified-provider' ||
        typeof last.providerRevision !== 'string' || !last.providerRevision)) ||
      typeof last.lost !== 'boolean' || typeof last.completed !== 'boolean' ||
      (last.attemptId === save.attempt.id && (deal.daily || last.dealId !== deal.id || last.dealVersion !== deal.version)))) {
      throw Error('Повреждена особая попытка');
    }
  }
  const issuance = save.attempt.issuance;
  if(issuance&&(issuance.releaseCandidate!==undefined||deal.issuance255)&&
      JSON.stringify(issuance.releaseCandidate)!==JSON.stringify(deal.issuance255))throw Error('Повреждён допуск релизного кандидата');
  if (issuance?.admission && (issuance.admission.version !== 'campaign-playtest246-v1' ||
      !['azur21-v1','hybrid21-v1'].includes(issuance.admission.profile) || ![15,25].includes(issuance.admission.reserve) ||
      !deal.id.includes(`-pt246-r${issuance.admission.reserve}-`))) throw Error('Повреждён допуск плейтеста');
  if (issuance !== undefined && (!issuance || issuance.version !== 1 || deal.daily || !deal.campaignLevel ||
    issuance.dealId !== deal.id || issuance.effectiveBudget !== deal.initial.movesLeft ||
    ![issuance.profile, issuance.policy, issuance.baseId].every(value => typeof value === 'string' && /^[\w-]{1,100}$/.test(value)) ||
    (issuance.baseBudget !== null && !natural(issuance.baseBudget)) ||
    !['unknown-cohort', 'not-eligible'].includes(issuance.equality) ||
    !['authored', 'director-r1', 'budget-r2', 'certified-seed'].includes(issuance.source) ||
    (issuance.source === 'certified-seed') !== Boolean(issuance.seed) ||
    (issuance.rotation !== undefined && (!issuance.rotation || issuance.rotation.level !== deal.campaignLevel ||
      !natural(issuance.rotation.seed) || issuance.rotation.seed > 0xffffffff ||
      !Array.isArray(issuance.rotation.used) || !issuance.rotation.used.length || issuance.rotation.used.length > 16 ||
      new Set(issuance.rotation.used).size !== issuance.rotation.used.length ||
      !issuance.rotation.used.every(id => typeof id === 'string' && /^[\w-]{1,100}$/.test(id)))) ||
    (issuance.seed && (!natural(issuance.seed.value) || ![issuance.seed.inputHash, issuance.seed.boardHash, issuance.seed.routeHash]
      .every(value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)))))) throw Error('Повреждён паспорт раздачи');
  const director = save.attempt.director;
  if (director !== undefined && (!director || deal.daily || deal.campaignLevel === undefined ||
    !natural(director.restarts) || !natural(director.previousLosses) || director.previousLosses > director.restarts ||
    (director.exhausted !== undefined && director.exhausted !== true))) throw Error('Повреждён прогресс сложности');
  if (save.attempt.continued !== undefined && typeof save.attempt.continued !== 'boolean') throw Error('Повреждено продолжение');
  const t = save.attempt.telemetry;
  if (t && (typeof t.started !== 'boolean' || typeof t.finished !== 'boolean' || !natural(t.activeMs))) throw Error('Повреждён счётчик времени');
  // Optional analytics counters never invalidate otherwise playable legacy saves.
  if (t?.counts && Object.entries(emptyAttemptCounts()).some(([key, value]) =>
    typeof value === 'boolean' ? typeof t.counts?.[key as 'partial'] !== 'boolean' :
      !natural(t.counts?.[key as Exclude<keyof typeof t.counts, 'partial'>]))) delete t.counts;
  if (save.campaign && (save.campaign.version !== 1 || !strings(save.campaign.tutorials))) throw Error('Повреждено обучение');
  if (save.attempt.jokerUsed !== undefined && typeof save.attempt.jokerUsed !== 'boolean') throw Error('Повреждён Джокер');
  if (save.attempt.shuffleUsed !== undefined && (save.attempt.shuffleUsed !== true || (deal.shufflePreview !== 1 && !deal.shufflePolicy)))
    throw Error('Повреждено перемешивание');
  const revive = save.attempt.revive;
  if (revive !== undefined && (!deal.recovery || !save.attempt.continued || !revive || revive.version !== 1 ||
      !['coins', 'earned'].includes(revive.channel) || revive.moves !== BALANCE.continueMoves ||
      (revive.channel === 'coins' ? ![LEGACY_BALANCE.continueCoinPrice, M1.continueCoinPrice].includes(revive.price as 120 | 900) : revive.price !== 0))) throw Error('Повреждено возрождение');
  const unlimited = save.attempt.unlimited;
  if (save.attempt.unlimitedAccess !== undefined && !validUnlimitedAccess(save.attempt.unlimitedAccess, save.attempt, deal))
    throw Error('Повреждено право на ходы без лимита');
  if (!validRestoreUndo(save.attempt, deal)) throw Error('Повреждён возврат за колоду');
  if ((save.attempt.stockRestores !== undefined && (!deal.recovery || !natural(save.attempt.stockRestores))) ||
      (unlimited !== undefined && (!supportsUnlimited(deal) || !unlimited || unlimited.version !== 1 ||
        !/^[A-Za-z0-9_-]{1,100}$/.test(unlimited.id) || !natural(unlimited.issuedAt) ||
        (unlimited.until !== undefined && (!natural(unlimited.until) || unlimited.until <= unlimited.issuedAt)) ||
        (unlimited.purchaseRef !== undefined && (typeof unlimited.purchaseRef !== 'string' ||
          !unlimited.purchaseRef || unlimited.purchaseRef.length > 400 || unlimited.until === undefined)) ||
        (unlimited.expired !== undefined && (unlimited.expired !== true || unlimited.until === undefined)) ||
        !validUnlimitedClock(unlimited))) ||
      ([save.attempt.board, ...save.attempt.undo].some(board => board.retainedMoves !== undefined) && (!unlimited || unlimited.expired))) {
    throw Error('Повреждён договор восстановления');
  }
  if (save.randomJokers !== undefined && !validRandomJokerRights(save.randomJokers))
    throw Error('Повреждён запас случайных Джокеров');
  const jokerAccess = save.attempt.randomJokerAccess;
  const jokerOwner = save.randomJokers?.grants.find(grant => grant.id === jokerAccess?.id);
  const sameProvenance = jokerOwner && jokerAccess && jokerOwner.source === jokerAccess.source &&
    jokerOwner.cost === jokerAccess.cost && jokerOwner.issuedAt === jokerAccess.issuedAt;
  if (jokerAccess !== undefined && (!validRandomJokerAccess(jokerAccess) || deal.extraHelpers?.randomJokerCoins === undefined ||
    (deal.extraHelpers.randomJokerCoins !== jokerAccess.cost && !sameProvenance) ||
    (jokerAccess.consumed !== undefined && (jokerAccess.consumed !== true || save.attempt.randomJokerUsed !== true)))) {
    throw Error('Повреждён заряд случайного Джокера');
  }
  if (save.attempt.randomJokerUsed !== undefined && (save.attempt.randomJokerUsed !== true || deal.randomJokerPreview !== 1))
    throw Error('Повреждён расход случайного Джокера');
  if ([save.attempt.board, ...save.attempt.undo].some(board => board.joker &&
      (board.joker.card ? !save.attempt.randomJokerUsed : !save.attempt.jokerUsed))) throw Error('Джокер без расхода');
  save.attempt.undo = save.attempt.undo.slice(-MAX_UNDO_HISTORY);
  if (save.attempt.daily && (save.attempt.daily.dayId !== deal.daily?.dayId || save.attempt.daily.contentVersion !== deal.daily?.contentVersion)) throw Error('Повреждена дата попытки');
  if (Boolean(save.attempt.daily) !== Boolean(deal.daily)) throw Error('Повреждён режим');
  if (save.lavaRun !== undefined && !validLavaRun(save.lavaRun)) throw Error('Повреждена серия события');
  migrateCampaignLives(save);
  if ((save.campaignLives !== undefined && !validCampaignLives(save.campaignLives)) ||
      (save.attempt.lostLife !== undefined && (save.attempt.lostLife !== true || deal.daily || !deal.campaignLevel ||
        !save.campaignLives))) throw Error('Повреждены жизни кампании');
  if ((save.campaignAds !== undefined && !validCampaignAds(save.campaignAds)) ||
      [save.attempt.adBreakShown, save.attempt.coffeeRequested].some(value => value !== undefined && (value !== true || deal.daily || !deal.campaignLevel)))
    throw Error('Повреждена история рекламы');
  if (save.rewardOffers !== undefined && !validRewardOffers(save.rewardOffers)) throw Error('Повреждены бонусные предложения');
  if (save.storeProgress !== undefined && !validStoreProgress(save.storeProgress)) throw Error('Повреждена история магазина');
  if (save.commerceAccount !== undefined && !/^[0-9A-Za-z_.:-]{1,128}$/.test(save.commerceAccount)) throw Error('Повреждён профиль покупок');
  if (save.productOffers !== undefined && !validProductOffers(save.productOffers)) throw Error('Повреждены контекстные предложения');
  if (save.offerCampaigns !== undefined && !validOfferCampaignJournal(save.offerCampaigns)) throw Error('Повреждён журнал предложений');
  if (save.commerce !== undefined && !validCommerceJournal(save.commerce)) throw Error('Повреждён журнал покупок');
  if (save.events !== undefined && !validEventLedger(save.events)) throw Error('Повреждён журнал событий');
  if (save.events?.collections !== undefined && !validCollectionLedger(save.events.collections, save)) throw Error('Повреждена коллекция картин');
  if (save.events?.treasure !== undefined && !validTreasureProgress(save.events.treasure)) throw Error('Повреждён Путь сокровищ');
  if (save.picture !== undefined && !validPicture(save)) throw Error('Повреждён альбом');
  if (save.dailyBonus !== undefined && !validDailyBonus(save.dailyBonus)) throw Error('Повреждён ежедневный бонус');
  if (save.dailyTasks !== undefined && !validDailyTasks(save.dailyTasks)) throw Error('Повреждён журнал задач');
  if (save.parked) {
    const active = save.attempt.daily ? 'daily' : 'campaign';
    if (save.parked[active]) throw Error('Два активных состояния режима');
    for (const [mode, attempt] of Object.entries(save.parked)) {
      if (!['daily', 'campaign'].includes(mode) || !attempt || Boolean(attempt.daily) !== (mode === 'daily') || attempt.id === save.attempt.id) throw Error('Повреждён резерв попытки');
      save.parked[mode as 'campaign'|'daily'] = decodeSave(JSON.stringify({ ...save, attempt, parked: undefined }), source, false).attempt;
    }
  }
  if (save.meta) {
    const m = save.meta;
    if (m.version !== 1 || !natural(m.winCycle) || m.winCycle > 4 || !natural(m.cycles) || !natural(m.dailyStreak) || !strings(m.dailyDates)) throw Error('Повреждён прогресс');
    if (m.winStreak !== undefined && (!validWinStreak(m.winStreak) || m.winCycle)) throw Error('Повреждена серия побед');
    m.dailyDates.forEach(dayNumber);
    if (m.lastDaily !== undefined && (!m.dailyDates.includes(m.lastDaily) || m.dailyStreak < 1)) throw Error('Повреждена серия дней');
  } else { metaState(save); milestoneRewards(save); }
  for (const [key, values] of Object.entries({ cozyCosmetic: cozyCosmetics.map<string>(item => item.id), palette: ['green', 'ink'], cardBack: ['classic', 'diamonds'], deckSide: ['right', 'left'], deckPosition: ['top', 'bottom'], contentLanguage: ['ru', 'en'] })) {
    const value = save.settings[key as keyof Save['settings']];
    if (value !== undefined && !values.includes(String(value))) throw Error('Повреждено оформление');
  }
  const victory = save.attempt.victory;
  if (victory !== undefined && (!victory || victory.version !== 1 || deal.daily || !deal.campaignLevel ||
      save.attempt.board.phase !== 'won' || victory.rewardKey !== `win:${save.attempt.id}` ||
      typeof victory.policy !== 'string' || !victory.policy ||
      ![victory.tier, victory.tierBase, victory.movesBonus, victory.contentVersion, victory.balanceVersion].every(natural) ||
      victory.tier > 4 || !save.attempt.payout?.some(grant =>
        grant.key === victory.rewardKey && grant.reason === 'win' && grant.coins === victory.tierBase + victory.movesBonus))) {
    throw Error('Повреждена выплата победы');
  }
  if (save.attempt.payout && (!Array.isArray(save.attempt.payout) || save.attempt.payout.some(r => !strings([r.key]) || !natural(r.coins) || !['win', 'campaign_combo', 'campaign_milestone', 'campaign_win_cycle', 'daily_completion', 'daily_streak_milestone', 'golden_cards'].includes(r.reason) || typeof r.label !== 'string' || r.label.length > 200 || (r.hints !== undefined && !natural(r.hints)) || (r.undos !== undefined && !natural(r.undos))))) throw Error('Повреждён результат');
  if (save.unlockSchedule !== undefined && (!save.unlockSchedule || save.unlockSchedule.version !== 1 ||
    [save.unlockSchedule.legacyDaily, save.unlockSchedule.legacyTasks].some(flag => flag !== undefined && flag !== true)))
    throw Error('Повреждена история открытий');
  if (releaseProfile && !save.unlockSchedule) {
    const legacyDaily = dailyModeAvailable(save), legacyTasks = dailyTasksAvailable(save);
    save.unlockSchedule = { version: 1, ...(legacyDaily ? { legacyDaily: true } : {}), ...(legacyTasks ? { legacyTasks: true } : {}) };
  }
  if (save.notifications && !validNotifications(save.notifications)) {
    delete save.notifications;
    const state = notificationState(save);
    state.enabled = false;
    state.guide.answer = 'disabled';
  }
  if (save.dailyReminder && (!validReminderTime(save.dailyReminder.time) || typeof save.dailyReminder.enabled !== 'boolean' ||
    typeof save.dailyReminder.invited !== 'boolean')) delete save.dailyReminder;
  const experience = save.reviewExperience;
  if (experience && (![experience.activeMs, experience.sessions, experience.attempts].every(natural) || experience.attempts > 2 ||
    [experience.lastAttempt, experience.lastPrepareFailure].some(at => at !== undefined && !natural(at)) ||
    experience.reservation && (!natural(experience.reservation.at) || typeof experience.reservation.token !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(experience.reservation.token)))) delete save.reviewExperience;
  if (save.analyticsJournal !== undefined) save.analyticsJournal = readAnalyticsJournal(save.analyticsJournal);
  if (migrateRights) {
    migrateRandomJokerRights(save);
    migrateTaskSignalHistory(save);
  }
  return save;
}

/** One authoritative serial writer for commands, settings, receipts and cadence.
 * No stale snapshot writes. Read back ambiguous writes before allowing later mutations.
 */
export class SaveStore {
  onChange?: (save: Save) => void;
  private tail: Promise<unknown> = Promise.resolve();
  private uncertain: { before: string | null; after: string; next: Save } | undefined;
  private durableRaw: string | null = null;
  private canonicalRaw: string | null = null;
  private value!: Save;
  constructor(private adapter: StorageAdapter, private deal: DealSource, private createDefault: () => Save, private key = SAVE_KEY) {}
  private resolveDeal(attempt: Attempt) {
    const deal = typeof this.deal === 'function' ? this.deal(attempt.dealId) : this.deal;
    if (deal?.id !== attempt.dealId) throw Error('Неизвестная раздача. Сохранение оставлено без изменений.');
    return deal;
  }
  private encodeNativeProjection(raw: string, save: Save) {
    if (!notificationExperience || this.key !== SAVE_KEY || !Capacitor.isNativePlatform() || !save.notifications) return raw;
    try {
      const observed = Date.now(), settings = save.notifications;
      const projection = { version: 1, revision: save.revision, observed, enabled: settings.enabled,
        sound: settings.sound, lastPlay: settings.lastPlay, activity: settings.playDays,
        facts: notificationFacts(save, settings, observed) };
      const projected = raw.slice(0, -1) + ',"notificationProjection":' + JSON.stringify(projection) + '}';
      return new TextEncoder().encode(projected).byteLength <= 4_194_304 ? projected : raw;
    } catch {
      return raw;
    }
  }
  private async persist(raw: string) {
    if (new TextEncoder().encode(raw).byteLength > 4_194_304)
      throw Error('Сохранение превышает 4 МиБ. Последняя сохранённая партия осталась на устройстве.');
    await this.adapter.setItem(this.key, raw);
  }
  private validateBoards(next: Save) {
    const previous = [this.value.attempt, ...Object.values(this.value.parked ?? {})];
    for (const attempt of [next.attempt, ...Object.values(next.parked ?? {})]) {
      if (!attempt || attempt.board.rulesVersion !== 4) continue;
      const deal = this.resolveDeal(attempt);
      const before = previous.find(entry => entry?.id === attempt.id && entry.dealId === attempt.dealId);
      assertBoard(attempt.board, deal);
      // Validate the new tail, including the replacement at the 300-frame cap.
      // Earlier frames already passed decode or commit. Rights only alter their
      // budgets or append an empty slot through the existing domain helpers.
      const from = Math.max(0, (before?.undo.length ?? 0) - 1);
      for (let i = from; i < attempt.undo.length; i++) assertBoard(attempt.undo[i], deal);
    }
  }
  get state(): Save { return this.value; }
  get needsRecovery(): boolean { return Boolean(this.uncertain); }
  async open(): Promise<Save> {
    // A failed native read never becomes a fresh game. Import legacy WebView state only when native is definitely empty.
    const nativeRaw = await this.adapter.getItem(this.key);
    const legacy = this.key === SAVE_KEY && nativeRaw === null && Capacitor.isNativePlatform() ? localStorage.getItem(SAVE_KEY) : null;
    const input = nativeRaw ?? legacy;
    this.value = input === null ? this.createDefault() : decodeSave(input, this.deal);
    delete (this.value as Save & { notificationProjection?: unknown }).notificationProjection;
    if (notificationExperience) notificationState(this.value);
    const canonical = serializeSave(this.value);
    const raw = this.encodeNativeProjection(canonical, this.value);
    if (raw !== nativeRaw) await this.persist(raw);
    this.canonicalRaw = canonical;
    this.durableRaw = raw;
    return this.value;
  }
  acknowledgeAnalytics(ids: ReadonlySet<string>): Promise<void> {
    return this.mutateSnapshot(next => {
      const journal = next.analyticsJournal;
      if (journal) journal.pending = journal.pending.filter(row => !ids.has(row.id));
    }, false);
  }
  mutate<T>(change: (next: Save) => T): Promise<T> { return this.mutateSnapshot(change, true); }
  private mutateSnapshot<T>(change: (next: Save) => T, gameplayRevision: boolean): Promise<T> {
    const task = this.tail.then(async () => {
      if (this.uncertain) await this.recover();
      const next = structuredClone(this.value), result = change(next);
      let after = serializeSave(next);
      if (after === this.canonicalRaw) return result;
      this.validateBoards(next);
      // Changes outside the engine, e.g. telemetry markers, still get a monotonically increasing revision.
      if (gameplayRevision && next.revision <= this.value.revision) { next.revision = this.value.revision + 1; after = serializeSave(next); }
      const canonical = after;
      after = this.encodeNativeProjection(canonical, next);
      const pending = { before: this.durableRaw, after, next };
      try { await this.persist(after); }
      catch {
        this.uncertain = pending;
        const applied = await this.recover();
        if (!applied) throw Error('Не удалось сохранить. Последняя сохранённая партия осталась на устройстве.');
        return result;
      }
      this.durableRaw = after; this.canonicalRaw = canonical;
      this.value = next; this.onChange?.(this.value); return result;
    });
    this.tail = task.catch(() => undefined); return task;
  }
  async recover(): Promise<boolean> {
    if (!this.uncertain) return true;
    const pending = this.uncertain, raw = await this.adapter.getItem(this.key);
    if (raw === pending.after) { this.durableRaw = raw; this.canonicalRaw = serializeSave(pending.next); this.value = pending.next; this.uncertain = undefined; this.onChange?.(this.value); return true; }
    if (raw === pending.before) { this.uncertain = undefined; return false; }
    throw Error('Сохранение ожидает проверки. Попробуйте ещё раз.');
  }
  flush(): Promise<unknown> { return this.tail; }
}
