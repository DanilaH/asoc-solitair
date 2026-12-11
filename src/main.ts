import { Capacitor } from '@capacitor/core';
import { matchTreasureNotification } from './domain/notifications/providers';
import { createNotificationPresentation } from './app/notification-ui';
import { claimReturnGift, giftReceipt, notificationExperience, notificationState, qualifyNotificationGuide,
  recordMeaningfulPlay, trackLifeNotification, type ClockSample } from './domain/notifications/state';
import { themedSubjectArt, extensionReaderArtwork } from './game/art';
import { activeCozyCosmetic, cozyCosmetics } from './domain/cozy-cosmetics';
import { applyCozySelection, createCozyWorkshop } from './app/cozy-workshop';
import { collectionBalance, collectionView, collectionVisible, initializeCollection, recordCollectionWin, settleCollection, type CollectionSelection } from './domain/events/collection';
import { collectionShortcuts, configureCollectionHome, createAlbumUi } from './app/collection-ui';
import { createEngagement } from './platform/engagement';
import { REMINDER_TIME, reminderSettings, reviewExperience } from './domain/engagement';
import { createCommittedAnalytics, type CommittedEvent } from './platform/committed-analytics';
import type { ProductEvent } from './platform/analytics';
import { analyticsContext, attemptCounts, attemptSummary, balances, hasCommittedReward, issuanceDetails, metaTransitions, resourceChanges, stageProduct,
  type ResourceMethod, type Split } from './platform/product-analytics';
import { createReleaseDiagnostics, startup, startupResources } from './platform/release-diagnostics';
import { withinDeadline } from './platform/optional-call';
import {installNativeWindow} from './platform/window';
import privacyPolicy from './app/privacy.html?raw';
import { CAMPAIGN_META } from './config/campaign-meta';
import { M1_RETENTION } from './config/retention-m1';
import { acceptedGameplay267, archiveGameplay267 } from './config/release-candidate';
import { scheduleCampaignTaskDay } from './app/campaign-task-day';
import { claimWinStreak, stagedStreak, streakStatus } from './domain/events/win-streak';
import { E4_M1, M1, M1_ID } from './config/economy';
import { ordinaryProgress } from './domain/ordinary-progress';
import { createProductOfferAdapter, noUsefulMoveFact, startOfferSession, type ContextFact } from './domain/commerce/product-offers';
import { OfferTrigger } from './domain/commerce/offer-campaigns';
import { createRecoveryClock } from './platform/recovery-clock';
import { COMBO_STAGES } from './domain/events/combo';
import { claimDailyBonus, dailyBonusState, M2_BONUS_CATALOG, openDailyBonusRound, revealDailyBonusCard } from './domain/events/daily-bonus';
import { grantShuffleIntro, hasFutureShuffleUse, SHUFFLE_LEVELS } from './domain/shuffle-progression';
import { commitAdaptiveRetry, quoteAdaptiveRetry, quoteLayoutRetry } from './app/campaign-retry';
import { releaseProfile } from './config/profile';
import { CAMPAIGN_CORE_STAGE1, HITAPPS_FIXTURE_UI, campaignCoreDealId } from './config/hitapps-r4';
import { OFFER_CAMPAIGNS_PREVIEW } from './domain/commerce/offer-campaigns';
import { mountOfferCampaignPreview } from './app/offer-campaign-preview';
import { authorizeLifeVideo, cancelLifeVideo, LIVEOPS_PREVIEW, LIVES_PREVIEW, LIVES_RULES, matchesLifeVideo, mayStartCampaignAttempt, refillCampaignLife, refreshCampaignLives } from './domain/campaign-lives';
import { claimLegacyLiveOpsReward, legacyLiveOpsRewards, liveOpsDefinitions, liveOpsTitles, recordLiveOpsWin, recordSourceGoldRush, type LiveOpsSource } from './domain/events/campaign-liveops';
import { availableEvents, claimMilestone, eventKey, settledFirstWin, type EventReward } from './domain/events/ledger';
import { createStorefront } from './platform/storefront';
import { claimShopProgress, freeCampaignBonusState, PASS_GOAL, PIGGY_LIMIT, productLabels, recordFreeCampaignClear, recordStoreClear, settleFreeCampaignBonus, showProductGoods, storefrontView, STOREFRONT_PREVIEW, type FreeCampaignBonusGrant } from './domain/commerce/storefront';
import { CAMPAIGN_PRODUCTS } from './domain/commerce/catalog';
import { AD_BREAK_GAP_MS, adBreakBlocker, adFree, coffeeBlocker, coffeeEligibleAt, releaseAdCadence, releasePlacementEligible, type CampaignInterstitialPlacement, ADS_CONTROLS_PREVIEW, authorizeCoffee, cancelCoffee, eligibleAdBreak, matchesCoffee } from './domain/campaign-advertising';
import { beginUnlimited, buyUnlimitedAccess, canBuyUnlimitedAccess, expireUnlimited, quotePurchasedUnlimited, quoteUnlimitedAccess, RECOVERY_GAMEPLAY, RECOVERY_PREVIEW, requiresNativeRecoveryClock, restoreCampaignStock, restoreQuote, supportsUnlimited, unlimitedRemaining, usePurchasedUnlimited, useUnlimitedAccess } from './domain/campaign-recovery';
import { allowsRandomJoker, buyRandomJokerAccess, randomJokerCount, randomJokerReady, RANDOM_JOKER_PREVIEW, randomJokerColumn, settleRandomJoker } from './domain/random-joker';
import { loadEqualityPreviewPolicy } from './content/campaign-v8-equality';
import { GENERATION_PREVIEW, recordSourceContinue, SOURCE_DIFFICULTY_PREVIEW } from './domain/difficulty';
import Phaser from 'phaser';
import { getBackingStoreSize, getRenderPixelRatio } from '@danilah/mini-games-kit/core';
import { destroyRenderer } from '@danilah/mini-games-kit/phaser';
import { installTouchActivation } from '@danilah/mini-games-kit/feel';
import { campaignIssuance, campaignDeals, campaignLevelPreview, campaignRedeal, findDeal, hitappsR4Deals, isCurrentCampaignDeal, selectCampaignDeal } from './content/campaign';
import { CAMPAIGN_LENGTH, helperUnlockLevel, dailyTasksAvailable, dailyModeAvailable, campaignId, completedLevels, unlockedLevel, helperUnlocked, freeHintDemo, freeJokerPractice, freeUndoPractice, markTutorial, seenTutorial } from './domain/progression';
import { campaignPlaytest, playtestLabel } from './config/campaign-playtest';
import { newPlaytestCheckpoint } from './app/playtest-checkpoint';
import { availableHintCharges, stagedHint } from './domain/hint-rights';
import { beginDeal } from './domain/campaign';
import { canSwitchCardLanguage, localizedCampaignDeal, LOCALE_PREVIEW } from './content/campaign-v8-locale';
import { createCurriculumVictory } from './app/curriculum-victory';
import { createLaretsChestPainter, createLaretsVictory, laretsClosed, laretsOpen } from './app/larets-victory';
import { CAMPAIGN_CURRICULUM } from './domain/campaign-curriculum';
import { startCampaignDirector, updateCampaignDirector } from './domain/campaign-director';
import { dailyForCurriculum } from './content/daily';
import { switchMode } from './domain/sessions';
import { campaignCount, cosmeticUnlocked, currentDailyStreak, dailyRewardEligible, localDay } from './domain/meta';
import { WalletPresentation } from './app/wallet-presentation';
import { unlockTrack, unlockedBetween } from './app/unlock-track';
import { ContinueCheck } from './app/continue-check';
import { acknowledgeStreakCircle, markStreakFinale, renderMeta, campaignAttempt, dailyAttempt } from './app/meta-ui';
import { activelyTeaching, firstBonusOffer, recordTeachingAction, teachingProtected } from './app/teaching-protection';
import { lessonMarker, recordReleaseLearning } from './app/c8-tutorial';
import { coversPlayableWaste, guidanceMarker, lesson, recordLearning, ruleIntroduction, ruleIntroMarker, specialRuleNote, type RuleIntro } from './app/tutorial';
import { boardKey, boardRules, canReachTransfer, dispatch, freshSave, legalCommands, placeJoker, STREAK } from './domain/engine';
import { playerActionAllowed } from './domain/player-actions';
import {orderedDropMessage} from './game/ordered-cues';
import { BALANCE } from './domain/balance';
import { AZUR_VICTORY_DEFAULTS, AZUR_VICTORY_QA, AZUR_VICTORY_SAVE_KEY, quoteVictoryReward, victoryDifficulty } from './domain/azur-victory-reward';
import { frozenLayers } from './domain/frozen-cards';
import { isBoundCard } from './domain/bound-cards';
import { collectedGold, goldenRewardKey } from './domain/golden-cards';
import { TASKS_PREVIEW, M2_WEEK_CATALOG, acceptedTaskSignals, claimTask, claimTaskMilestone, openWeeklyChest, pendingTaskRewards, taskRewardState, recordTaskSignal, releaseTasks, shouldScheduleTasks, updatePreviewTasks, type TaskSignal } from './domain/events/daily-tasks';
import { PICTURE_PREVIEW, PICTURE_PRICES, PICTURE_TITLE, claimPicture, observePictureClock, openPictureEvent, pictureClosed, pictureTokens, recordPictureWin, revealPicturePart } from './domain/events/picture';
import { observeTreasure, treasureAction, treasureRequest, type TreasureAction, type TreasureOrigin } from './domain/events/treasure';
import { claimTreasureOnSave, discardTreasureOnSave, observeTreasureSave, reserveTreasureOnSave } from './domain/events/treasure-settlement';
import { createTreasureUi, treasureRewardText } from './app/treasure-ui';
import { SHOP_FREE_COINS, SHOP_VIDEO_COINS, REWARD_OFFER_PREVIEW, COIN_WALLET_LEVEL, canClaimShopCoins, claimShopCoins, definitionCount, isOfferPlacement, offerLabels, offerQuote, offerShowContext, prepareRewardOffer, retireUnrewardedOffer, selectedWinMultiplier, revealRelatedWord, type OfferPlacement, type WinOffer } from './domain/reward-offers';
import { openingShuffleProof } from './domain/shuffle-intro-proof';
import { canShuffle, commitShuffle, prepareShuffleBoard, type ShuffleRequest } from './domain/proof-shuffle';
import { requiresContinueProof, verifiesContinue } from './domain/continuation';
import { bonusKinds, bonusKindFor, bonusOffer, bonusPlacements, openBonusSlot, pilesFor, purchaseBonusSlot, bonusSlotCreditCount, bonusSlotState, useBonusSlotCredit } from './domain/bonus-slots';
import type { BoardCommand, BonusKind, Command, Deal } from './domain/types';
import { CARD_H, GRID_GAP, boardFrame, layout } from './game/layout';
import { cardArtwork } from './game/art';
import { categoryCaption } from './game/captions';
import { cardReader,openColumnCards } from './game/card-reader';
import type { HintRequest, HintResponse } from './domain/hint';
import { BoardScene } from './game/BoardScene';
import { createRuntime } from './platform/runtime';
import { SaveStore, createStorage } from './platform/storage';
import { validEvent } from './platform/analytics';
import { createTelemetry } from './platform/telemetry';
import { createAds, type AdRequest, type AdEvent } from './platform/ads';
import { NativeBanner } from './platform/banner';
import { applyFullscreenShown, applyReceipt, buyContinue, cancelContinueVideo, canShowContinueVideo, hasVideoContinueCredit, purchaseHelper, interstitialEligible, quoteContinueVideo, useContinue, useVideoContinue, type RewardPlacement } from './domain/services';
import type { Save, Result } from './domain/types';
import './style.css';
import './art.css';
import './casual.css';
import './release-polish.css';
import './release255.css';
import './heritage.css';
import './playtest260.css';
import './collection.css';
import './treasure.css';
import './cozy271.css';
import './edge-surfaces.css';
import {configureReleasePanels,syncCoinPanels} from './app/release-panels';
import { finishStartup, showStartupFailure } from './app/startup';
import { casualIcon, configureCasualDialogs, configureCasualHome, markVideoAction, prizeIcon, prizeToken, progressTrack, taskProgressBaseline, winStamps } from './app/casual-ui';

startup.mark('entry');
installNativeWindow();
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const azurInteractionFeedback = releaseProfile?.capabilities.drawInvalidCoinFeedback === 'active' ||
  import.meta.env.VITE_AZUR_FEEL_QA === '1';
const victoryPolicy = AZUR_VICTORY_QA ? AZUR_VICTORY_DEFAULTS : undefined;
const integratedOffers = releaseProfile?.capabilities.rewardOffers === 'sdk-acceptance-gated';
const rewardOffersEnabled = (REWARD_OFFER_PREVIEW || integratedOffers) && !AZUR_VICTORY_QA;
const casual = Boolean(releaseProfile);
const qaLevelPicker = HITAPPS_FIXTURE_UI;
const sequentialCampaign = CAMPAIGN_CORE_STAGE1 && !qaLevelPicker;
if (casual) {
  document.documentElement.dataset.casual = 'true';
  $('#app').dataset.casual = 'true';
  configureCasualHome(qaLevelPicker);
  if (sequentialCampaign) $('#level-picker-open').hidden = true;
  configureCasualDialogs();
  configureReleasePanels();
  if (E4_M1) {
    $('#app').dataset.economy = 'm1';
    $('#next-level').before($('#win-video-panel'));
  }
  for (const [selector, icon] of [['#restart', 'cycle'], ['#levels-open', 'link']] as const)
    $(selector).prepend(casualIcon(icon));
  $<HTMLImageElement>('.result-star img').src = 'art/generated/panels255-v1/chest.webp';
  $('#result-earnings span').replaceChildren(casualIcon('coin'));
  for (const icon of ['hint', 'undo', 'joker'] as const) {
    $(`#${icon}-offer h3`).prepend(casualIcon(icon));
  }
}
const collectionHome = casual && CAMPAIGN_CORE_STAGE1 && !campaignPlaytest && import.meta.env.VITE_ASOC_ARCHIVE_229 !== '1' ? configureCollectionHome() : undefined;
document.documentElement.toggleAttribute('data-collection', Boolean(collectionHome));
if (collectionHome) $('#daily-bonus-reward').after($('#daily-bonus-dialog > .reward-counts'));
for (const selector of ['#video-hint', '#video-undo', '#bonus-video', '#theme-video-claim', '#coffee-watch', '#campaign-life-video'])
  markVideoAction($(selector));
const freeSeasonalTrack = releaseProfile?.capabilities.freeSeasonalTrack === 'active';
let deal = campaignDeals[0];
let screen: 'home' | 'game' = 'home';
let scene: BoardScene | undefined;
let game: Phaser.Game | undefined;
let worker: Worker | undefined;
let workerDeadline: ReturnType<typeof setTimeout> | undefined;
let outcomeTimer: ReturnType<typeof setTimeout> | undefined;
let guideTimer: ReturnType<typeof setTimeout> | undefined;
let messageTimer: ReturnType<typeof setTimeout> | undefined;
let syncFieldNotice: (() => void) | undefined;
let syncTeachingAffordance: (() => void) | undefined;
let praiseAnimation: Animation | undefined;
const actionFeedback = new Map<HTMLElement, Animation>();

function animateActionFeedback(element: HTMLElement, id: string, frames: Keyframe[], duration: number) {
  actionFeedback.get(element)?.cancel();
  const animation = element.animate(frames, { duration, easing: 'ease-out' });
  animation.id = id;
  actionFeedback.set(element, animation);
  const forget = () => { if (actionFeedback.get(element) === animation) actionFeedback.delete(element); };
  void animation.finished.then(forget, forget);
}

function clearActionFeedback() {
  for (const animation of actionFeedback.values()) animation.cancel();
  actionFeedback.clear();
}
let inspectMode = false;
let dismissRule: (() => void) | undefined;
let dismissDifficulty: (() => void) | undefined;
let returnToDialog: (() => void) | undefined;
let alive = true;
let ready = false;
const abort = new AbortController();
const domOptions = { signal: abort.signal };
const dialogs = [...document.querySelectorAll<HTMLDialogElement>('dialog')];
const runtime = createRuntime(() => { scene?.cancel(); }, () => {
  if (runtime.activity.getBlockReasons().some(r => r !== 'modal' && r !== 'screen')) return;
  const dialog = dialogs.find(d => d.open);
  if (dialog) { dismissDialog(dialog); return; }
  if (screen === 'home' && collectionHome && collectionHome.tab !== 'home') { collectionHome.select('home'); return; }
  if (screen === 'game' && scene?.back()) return;
  if (inspectMode) setInspect(false);
  else openDialog('#settings');
});

let coinPresentation = 0;
let wallet: WalletPresentation | undefined;
let finishLaretsVictory: (() => void) | undefined;
function restoreWallet() {
  const button = $('#wallet-open');
  button.removeAttribute('aria-disabled');
  for (const property of ['position', 'left', 'top', 'z-index']) button.style.removeProperty(property);
  $('#wallet-anchor').append(button);
  $('#wallet-anchor').style.width = '';
}
function mountSheetWallet(selector: '#lives-wallet-anchor' | '#coins-wallet-anchor' | '#result-wallet-anchor') {
  const anchor = $('#wallet-anchor'), button = $('#wallet-open');
  anchor.style.width = `${anchor.getBoundingClientRect().width}px`;
  $(selector).append(button);
  button.setAttribute('aria-disabled', String(selector === '#coins-wallet-anchor'));
}
function pinLegacyResultWallet() {
  const anchor = $('#wallet-anchor'), bounds = anchor.getBoundingClientRect(), button = $('#wallet-open');
  anchor.style.width = `${bounds.width}px`;
  $('#result').append(button);
  Object.assign(button.style, { position: 'fixed', left: `${bounds.x}px`, top: `${bounds.y}px`, zIndex: '102' });
}
function cancelCoins(settle = true) {
  finishLaretsVictory?.();
  wallet?.cancel(settle);
  coinPresentation++;
  $('#coin-layer').getAnimations({ subtree: true }).forEach(a => a.cancel());
  $('#coin-layer').querySelectorAll<HTMLElement>('.flying-coin').forEach(n => { n.style.display = 'none'; });
}
function clearDialogs(preserveCoins = false, withExit = false) {
  // Discard presentation before its top-layer owner closes.
  cancelCoins(!preserveCoins); wallet?.clearDebit(); clearActionFeedback(); restoreWallet();
  $('#result').removeAttribute('data-chest-motion');
  const result = $('#result');
  result.removeAttribute('data-board-handoff');
  result.inert = false;
  document.body.append($('#coin-layer'));
  for (const dialog of dialogs) {
    if (!dialog.open) continue;
    dialog.toggleAttribute('data-sheet-exit', casual && withExit && document.documentElement.dataset.reduced !== 'true');
    dialog.close();
    dialog.querySelector('.reward-counts')?.replaceChildren();
  }
  returnToDialog = undefined;
}
function closeDialogs() {
  clearDialogs(false, true);
  runtime.activity.setBlocked('modal', false);
  syncTeachingAffordance?.();
}
function openDialog(selector: string, preserveCoins = false, back?: () => void) {
  if (sequentialCampaign && selector === '#level-picker') return;
  const entering = !dialogs.some(d => d.open);
  peekCard(null); clearPraise(); scene?.clearFeedback(); clearDialogs(preserveCoins); scene?.cancel();
  const dialog = $<HTMLDialogElement>(selector);
  if (archiveGameplay267 && selector === '#appearance') {
    const deckSettings = dialog.querySelector<HTMLDetailsElement>('.workshop-board-settings');
    if (deckSettings) deckSettings.open = true;
  }
  dialog.removeAttribute('data-sheet-exit');
  if (selector === '#settings') dialog.toggleAttribute('data-direct-settings', screen === 'home');
  dialog.toggleAttribute('data-backdrop-enter', entering);
  const done = selector === '#helpers' ? '#helper-return' : selector === '#appearance' ? '#appearance-done' : undefined;
  if (done) $(done).textContent = back ? 'Назад' : screen === 'home' ? 'Готово' : 'К игре';
  returnToDialog = back;
  if (casual && selector === '#campaign-lives') mountSheetWallet('#lives-wallet-anchor');
  if (casual && selector === '#result') mountSheetWallet('#result-wallet-anchor');
  if (casual && selector === '#coins-dialog') {
    mountSheetWallet('#coins-wallet-anchor');
    $('#coins-return').textContent = back ? 'Назад' : 'Готово';
  }
  dialog.showModal();
  if (!casual && selector === '#result') pinLegacyResultWallet();
  runtime.activity.setBlocked('modal', true);
  syncTeachingAffordance?.();
}
function openChildDialog(selector: string, parent: string, opener: HTMLElement) {
  const ancestor = returnToDialog;
  const body = $<HTMLDialogElement>(parent).querySelector<HTMLElement>('.sheet-body, #pause-options');
  const scroll = body?.scrollTop ?? 0;
  openDialog(selector, false, () => {
    openDialog(parent, false, ancestor);
    if (body) body.scrollTop = scroll;
    opener.focus({ preventScroll: true });
  });
}
function dismissDialog(dialog: HTMLDialogElement) {
  if (dialog.inert) return;
  if (dialog.id === 'learn-rule') dismissRule?.();
  else if (dialog.id === 'difficulty-entry') dismissDifficulty?.();
  else if (returnToDialog) returnToDialog();
  else closeDialogs();
}
let peeked: string | null = null;
function condensedReaderCards(id:string,board:Save['attempt']['board']){
  const column=board.tableau.findIndex(pile=>pile.includes(id));
  const condensed=JSON.parse($('#game-root').dataset.condensedColumns??'[]') as {column:number}[];
  return condensed.some(item=>item.column===column)?openColumnCards(id,deal,board):[];
}
function peekCard(id: string | null, previewOnly = false, board?: Save['attempt']['board']) {
  if (peeked === id) return;
  peeked = id; const panel = $('#inspect-peek'); panel.hidden = !id;
  $('#inspect').dataset.peeking = String(Boolean(id));
  if (!id) return;
  $('#peek-status').hidden = !previewOnly;
  const card = deal.cards[id], content = cardReader(card, deal, board), image = $<HTMLImageElement>('#peek-image');
  const stack=board?condensedReaderCards(id,board):[];
  $('#peek-stack-status').hidden=!stack.length;$('#peek-stack-status').textContent=stack.length?`Открытых карт: ${stack.length}. Полный список — в «Словах».`:'';
  $('#peek-title').textContent = content.title; $('#peek-description').textContent = content.description ?? '';
  const artwork = cardArtwork(card, deal) ?? extensionReaderArtwork(card);
  $('#peek-description').hidden = !content.description; image.hidden = !artwork;
  if (artwork) { image.src = artwork; image.alt = card.text; } else image.removeAttribute('src');
  const zone = $('#inspect').getBoundingClientRect();
  panel.style.left = `${Math.max(10, Math.min(innerWidth - Math.min(280, innerWidth - 20) - 10, zone.right + 9))}px`;
  panel.style.top = `${Math.max(10, zone.top - panel.offsetHeight - 9)}px`;
}
function clearPraise() {
  if (praiseAnimation) { praiseAnimation.onfinish = null; praiseAnimation.cancel(); praiseAnimation = undefined; }
  const praise = $('#praise');
  praise.hidden = true;
  praise.style.removeProperty('--praise-left'); praise.style.removeProperty('--praise-top');
  delete praise.dataset.compact;
  $('#feedback-row').dataset.praising = 'false';
}
function showPraise(text: string, combo = false) {
  if (casual && !['', 'praise', undefined].includes($('#feedback-row').dataset.notice)) return;
  if (!combo && text && $('#praise').dataset.combo === 'true' && !$('#praise').hidden) return;
  clearPraise(); if (!text) return;
  $('#praise').dataset.combo = String(combo);
  $('#praise strong').textContent = text; $('#praise').hidden = false; $('#feedback-row').dataset.praising = 'true';
  if (casual && !scene?.positionFieldFeedback($('#praise'), $('#dock').getBoundingClientRect(),
      $('#feedback-row').getBoundingClientRect(), [...document.querySelectorAll('.board-bonus:not([hidden]), .level, #stock-status, #inspect-peek:not([hidden]), #lesson-note:not([hidden])')]
        .map(button => button.getBoundingClientRect()))) { clearPraise(); return; }
  const reduced = document.documentElement.dataset.reduced === 'true';
  praiseAnimation = $('#praise').animate(reduced ? [{ opacity: 1 }, { opacity: 0 }] : [
    { opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'none', offset: .15 },
    { opacity: 1, offset: .78 }, { opacity: 0, transform: 'scale(.98)' },
  ], { duration: reduced ? 450 : 900, fill: 'both' });
  praiseAnimation.onfinish = clearPraise;
}
function positionBonusSlots(save: Save) {
  const rect = $('#game-root').getBoundingClientRect(); if (!rect.width || !rect.height) return;
  const frame = boardFrame(rect.width, rect.height, save.settings.deckPosition, deal);
  const placed = layout(save.attempt.board, deal, frame, save.settings.deckSide, save.settings.deckPosition);
  const hud = $('.level'), status = $('#stock-status');
  const deck = Boolean(deal.initial.stock.length || deal.initial.waste.length), leftDeck = save.settings.deckSide === 'left';
  const unit = frame.unit, stockX = frame.offsetX + placed.stock.x * unit;
  const rowTop = (placed.stock.y + placed.stock.thickness - CARD_H / 2) * unit;
  hud.dataset.nodeck = String(!deck); status.hidden = !deck;
  const fanEdge = stockX + (leftDeck ? 1 : -1) * (368 - 69) * unit;
  let hudLeft = leftDeck ? fanEdge + 69 * unit + 7 : 0;
  let hudWidth = leftDeck ? rect.width - hudLeft : fanEdge - 69 * unit - 7;
  let hudTop = rowTop, hudHeight = CARD_H * unit;
  if (frame.sideDeck) {
    // A short landscape field is height-limited: the unused outside margin
    // can hold the HUD without reducing cards or colliding with either rail pile.
    hudWidth=Math.max(1,frame.offsetX-8);
    hudLeft=leftDeck?rect.width-frame.offsetX+8:0;
    hudTop=0;hudHeight=rect.height;
  }
  if (!deck) { hudLeft = 0; hudWidth = rect.width; hudTop = 0; hudHeight = 25; }
  Object.assign(hud.style, {left:`${hudLeft}px`,top:`${hudTop}px`,width:`${Math.max(1,hudWidth)}px`,height:`${Math.max(1,hudHeight)}px`});
  hud.dataset.compact = String(hudWidth < 120 || hudHeight < 95);
  hud.dataset.constrained = String(hudHeight < 73 || hudWidth < 96);
  hud.dataset.short=String(hudHeight<73);
  // The compact two-column move row can retain the normal type size when
  // the real reserved fan leaves enough room; compact layout needn't mean
  // compact type on an otherwise ordinary phone.
  hud.dataset.regularType = String(hudWidth >= 128 && hudHeight >= 73 || hudWidth >= 80 && hudHeight >= 90);
  const statusWidth=138*unit;
  Object.assign(status.style, {left:`${stockX-statusWidth/2}px`,
    top:`${rowTop + CARD_H * unit + 2}px`,width:`${statusWidth}px`});
  const offers = deal.bonusSlots && ready && screen === 'game' && save.attempt.board.phase === 'playing'
    ? layout(save.attempt.board, deal, frame, save.settings.deckSide, save.settings.deckPosition).offers : [];
  for (const kind of bonusKinds) {
    const button = $(`#bonus-${kind}`), offer = offers.find(target => target.kind === kind);
    button.hidden = !offer;
    if (offer) {
      const face = button.querySelector('.board-bonus-face')!;
      const width = offer.width * frame.unit;
      const touchWidth = Math.min(Math.max(44, width), width + GRID_GAP * frame.unit);
      const faceLeft = frame.offsetX + (offer.x - offer.width / 2) * frame.unit;
      const left = Math.max(0, Math.min(faceLeft, rect.width - touchWidth));
      button.style.left = `${left}px`;
      button.style.top = `${rect.y-$('#game').getBoundingClientRect().y+(offer.y-CARD_H/2)*frame.unit}px`;
      button.style.width = `${touchWidth}px`;
      button.style.setProperty('--bonus-width', `${width}px`);
      button.style.setProperty('--bonus-face-left', `${faceLeft - left}px`);
      button.style.height = `${CARD_H * frame.unit}px`;
    }
  }
}
function message(text: string, error = false) {
  if (error) clearPraise();
  clearTimeout(messageTimer); $('#message').textContent = text; $('#message').classList.toggle('error', error);
  syncFieldNotice?.();
  if (text) messageTimer = setTimeout(() => message(''), error ? 2500 : 1800);
}
function setInspect(value: boolean) { inspectMode = value; $('#inspect').setAttribute('aria-pressed', String(value)); $('#inspect-label').textContent = value ? 'Готово' : 'Слова'; scene?.setInspect(value); message(''); }

function difficultyLabel(item?: Deal): string {
  return item?.difficultyTier === 'superhard' ? 'Очень сложный' : item?.difficultyTier === 'hard' ? 'Сложный' : '';
}

function setDifficulty(element: HTMLElement, item?: Deal) {
  element.dataset.tier = item?.difficultyTier ?? 'normal';
  return difficultyLabel(item);
}

function difficultyBadge(item?: Deal) {
  const span = document.createElement('span'), label = setDifficulty(span, item);
  span.className = 'difficulty-chip';
  span.hidden = !label;
  if (label) span.append(casualIcon('milestone'), document.createTextNode(label));
  return span;
}

async function start() {
  const equalityPreviewPolicy = await loadEqualityPreviewPolicy();
try {
  runtime.activity.setBlocked('screen', true);
  let firstLaunch = false;
  const analyticsSession = crypto.randomUUID();
  function initialIssuance(fresh: Save, source: Deal) {
    if (collectionHome) initializeCollection(fresh);
    stageProduct(fresh, 'deal_issued', analyticsContext(fresh, source, analyticsSession, 0),
      issuanceDetails(fresh.attempt, source, 'first'), `issue:${fresh.attempt.id}`);
    return fresh;
  }
  const store = new SaveStore(createStorage(), findDeal, () => {
    firstLaunch = true;
    const checkpoint = campaignPlaytest && newPlaytestCheckpoint(crypto.randomUUID());
    if (checkpoint) return checkpoint;
    const fresh = freshSave(campaignDeals[0], crypto.randomUUID());
    if (!CAMPAIGN_CORE_STAGE1) return initialIssuance(fresh, campaignDeals[0]);
    const opening = selectCampaignDeal(fresh, campaignDeals[0]);
    const issued = freshSave(opening, fresh.attempt.id);
    issued.attempt.issuance = campaignIssuance(issued, campaignDeals[0], opening, fresh.attempt);
    return initialIssuance(issued, opening);
  }, AZUR_VICTORY_QA ? AZUR_VICTORY_SAVE_KEY : undefined);
  startupResources.record('Nunito', '/fonts/nunito.ttf');
  await document.fonts.load('800 20px Nunito').catch(() => []);
  startup.mark('fonts');
  const recoveryTime = createRecoveryClock();
  let save = await store.open();
  if (collectionHome && !save.events?.collections?.campaign) {
    try {
      await store.mutate(next => {
        initializeCollection(next);
        const puzzles = collectionBalance(next);
        if (puzzles) stageProduct(next, 'resource_changed',
          analyticsContext(next, findDeal(next.attempt.dealId), analyticsSession, 0),
          { resource: 'puzzles', source: 'collection_migration', method: 'legacy', delta: puzzles,
            balanceBefore: 0, balanceAfter: puzzles, transactionId: 'collection-v1-migration' }, 'collection-v1-migration');
      });
    } catch { /* The existing SaveStore recovery UI owns an ambiguous migration. */ }
    save = store.state;
  }
  startup.mark('save');
  const expireRecovery = (next: Save) => expireUnlimited(next, Date.now(), recoveryTime.read());
  if (requiresNativeRecoveryClock(save, recoveryTime.read())) await recoveryTime.refresh();
  else void recoveryTime.refresh();
  startup.mark('recovery');
  if (recoveryWait(save) !== undefined || requiresNativeRecoveryClock(save, recoveryTime.read())) {
    await store.mutate(expireRecovery);
    save = store.state;
  }
  function recoveryWait(state: Save) {
    const now = Date.now(), reading = recoveryTime.read();
    const waits = [state.attempt, state.parked?.campaign].flatMap(attempt => {
      const timed = attempt?.unlimited, access = attempt?.unlimitedAccess;
      const remaining = timed && unlimitedRemaining(timed, now, reading);
      const unspent = access && !access.consumed ? unlimitedRemaining(access, now, reading) : undefined;
      return [
        ...(remaining !== undefined ? [remaining] : []),
        ...(unspent !== undefined ? [unspent] : []),
      ];
    });
    return waits.length ? Math.min(...waits) : undefined;
  }
  const productOfferEnabled = releaseProfile?.capabilities.contextOffers === 'active';
  if (productOfferEnabled) {
    await store.mutate(next => startOfferSession(next, Date.now()));
    save = store.state;
  }
  const dispatchContext = productOfferEnabled ? createProductOfferAdapter(store) : undefined;
  function offerFact(fact: ContextFact) {
    if (!dispatchContext || !alive) return;
    void dispatchContext(save, deal, fact, Date.now())?.catch(() => undefined);
  }
  const sourceDailyTasks = import.meta.env.VITE_CONTENT8_DAILY_TASKS === 'source';
  const dailyBonusEnabled = releaseTasks || sourceDailyTasks;
  const useM2 = acceptedGameplay267 && E4_M1;
  const dailyBonusCatalog = useM2 ? M2_BONUS_CATALOG : E4_M1 || sourceDailyTasks ? 'azur-compiled-r1' : 'offline-r1';
  const scheduleTaskDay = (next: Save, now: number) => useM2 ? scheduleCampaignTaskDay(next, now) : updatePreviewTasks(next, now);
  if (!casual) for (const id of ['shop-claim-status', 'shop-free-claim', 'shop-video-claim', 'shop-video-status']) {
    $('#helpers .sheet-body').append($(`#${id}`));
  }
  type MonthlyConfirmation = { state: Save; grants: FreeCampaignBonusGrant[] };
  let deferredMonthlyConfirmation: MonthlyConfirmation | undefined;
  function confirmMonthlyBonuses(grants: FreeCampaignBonusGrant[]) {
    if (!grants.length) return;
    const copy = grants.map(grant => `Бонус за ${grant.season.slice(5)}.${grant.season.slice(0, 4)} · +${grant.coins} монет получено`).join('\n');
    for (const node of document.querySelectorAll<HTMLElement>('[data-monthly-confirmation]')) {
      node.textContent = copy;
      node.hidden = false;
    }
  }
  function syncRetention(next: Save, now: number) {
    if (!(releaseTasks || sourceDailyTasks)) return;
    if (dailyTasksAvailable(next)) {
      scheduleTaskDay(next, now);
      recordTaskSignal(next, now, { id: 'login', kind: 'DailyLogin', channel: 'login', amount: 1 });
    }
    if (releaseTasks) grantShuffleIntro(next);
  }
  if (freeSeasonalTrack || dailyBonusEnabled && unlockedLevel(save) >= 2) {
    const grant = await store.mutate(next => {
      const now = Date.now(), grant = freeSeasonalTrack ? settleFreeCampaignBonus(next, now) : undefined;
      syncRetention(next, now);
      return grant;
    });
    save = store.state;
    if (grant) confirmMonthlyBonuses([grant]);
  }
  const systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducedMotion = () => systemMotion.matches || save.settings.reducedMotion;
  function syncHomePresentation(){
    document.documentElement.toggleAttribute('data-u271-inactive', document.hidden ||
      runtime.activity.getBlockReasons().some(reason => reason !== 'modal' && reason !== 'screen' && reason !== 'coffee-notice'));
    const root=$('#app');
    root.dataset.homeMotion=String(casual&&screen==='home'&&!document.hidden&&!reducedMotion()&&
      runtime.activity.getBlockReasons().every(reason=>reason==='screen'));
  }
  let presentingCommand = false;
  wallet = new WalletPresentation(save.profile.coins, $('#coin-layer'), $('#coins'), $('#helper-wallet-amount'), $('#wallet-open'), animated => {
    runtime.play('coins', 'ui');
    if (azurInteractionFeedback && animated) runtime.pulse('coin-land');
  }, reducedMotion);
  function syncMotionPreference() {
    const reduced = reducedMotion(), root = document.documentElement;
    if (root.dataset.reduced === String(reduced)) return;
    root.dataset.reduced = String(reduced);
    if (reduced) {
      clearPraise();
      cancelCoins();
      finishRewardClaim();
      clearActionFeedback();
      document.querySelectorAll('#streak i').forEach(element => element.getAnimations().forEach(animation => animation.cancel()));
      scene?.settleMotion();
    }
  }
  systemMotion.addEventListener('change', syncMotionPreference, domOptions);
  deal = findDeal(save.attempt.dealId)!;
  let requestedLevel: number | undefined;
  let requestedSourceDeal: string | undefined;
  let difficultyRequest: { level: number; returnTo: 'result' | 'picker' | undefined } | undefined;

  let activeRule: RuleIntro | undefined;
  let unlockChoice: 'palette' | 'cardBack' | undefined;
  let localeRestartAttempt: string | undefined;
  const dismissedRules = new Set<string>();
  let outcomeViewed = false;
  let freshFeelWin: string | undefined;
  let victoryBeatUntil = 0;
  const victoryParticles = document.createElement('span');
  victoryParticles.className = 'victory-particles'; victoryParticles.hidden = true;
  victoryParticles.setAttribute('aria-hidden', 'true');
  $('#app').append(victoryParticles);
  let demonstratedWin: string | undefined;
  let lastWinningAction: BoardCommand | undefined;
  function celebrateBoard(from: BoardCommand | undefined) {
    if (!casual || reducedMotion() || screen !== 'game' || runtime.activity.isBlocked() ||
        demonstratedWin === save.attempt.id) return;
    demonstratedWin = save.attempt.id;
    const target = from?.type === 'transfer' ? scene?.geometry().targets.find(
      item => item.location.kind === from.to.kind && item.location.index === from.to.index) : undefined;
    const origin = $('#game-root').getBoundingClientRect();
    const frame = boardFrame(origin.width, origin.height, save.settings.deckPosition, deal);
    const x = origin.x + (target ? frame.offsetX + target.x * frame.unit : origin.width * .5);
    const y = origin.y + (target ? target.y * frame.unit : origin.height * .4);
    victoryParticles.style.left = x + 'px'; victoryParticles.style.top = y + 'px';
    const burst = Array.from({ length: 18 }, (_, i) => {
      const particle = document.createElement('i'), angle = 2 * Math.PI * i / 18;
      particle.style.setProperty('--dx', Math.cos(angle) * (57 + i % 3 * 24) + 'px');
      particle.style.setProperty('--dy', Math.sin(angle) * (48 + i % 3 * 21) + 'px');
      particle.style.setProperty('--turn', (i * 41) + 'deg');
      return particle;
    });
    victoryParticles.replaceChildren(...burst);
    victoryParticles.hidden = false;
    animateActionFeedback(victoryParticles, 'victory-board', [{ opacity: .6 }, { opacity: 1, offset: .18 }, { opacity: .94, offset: .5 }, { opacity: 0 }], 540);
    victoryBeatUntil = performance.now() + 460;
    const animation = actionFeedback.get(victoryParticles);
    const hide = () => { if (!actionFeedback.has(victoryParticles) || actionFeedback.get(victoryParticles) === animation) victoryParticles.hidden = true; };
    void animation?.finished.then(hide, hide);
  }
  let rewardClaim: { attemptId: string; nextLabel: string; flying: boolean } | undefined;
  let rewardClaimTimer: ReturnType<typeof setTimeout> | undefined;
  const curriculumVictory = createCurriculumVictory($('#curriculum-victory'));
  const laretsVictory = createLaretsVictory($<HTMLDialogElement>('#result'));
  finishLaretsVictory = laretsVictory.finish;
  let unlockVictory: { attempt: string; previousClears: number; features: ReturnType<typeof unlockedBetween>; previous: ReturnType<typeof unlockTrack> } | undefined;
  function renderUnlockTrack(element: HTMLElement, features = unlockTrack(save).features, justUnlocked = false) {
    const { progress, goal } = unlockTrack(save);
    element.hidden = false;
    element.dataset.complete = String(!features.length && !justUnlocked);
    const title = Object.assign(document.createElement('small'), {
      textContent: justUnlocked ? 'Открыто' : features.length ? 'Следующее открытие' : 'Все возможности открыты',
    });
    const names = Object.assign(document.createElement('strong'), { textContent: features.map(feature => feature.name).join(' · ') });
    const copy = document.createElement('span');
    copy.append(title);
    if (features.length) copy.append(names);
    if (!justUnlocked && goal > 0) copy.append(progressTrack(progress, goal));
    element.replaceChildren(casualIcon(features[0]?.icon ?? 'medal'), copy);
    if (!justUnlocked && goal > 0) element.append(Object.assign(document.createElement('b'), { textContent: progress + '/' + goal }));
    element.dataset.unlocked = String(justUnlocked);
  }
  if (E4_M1) {
    $('#cycle-info p').textContent = `За пять впервые пройденных уровней кампании начисляются ${BALANCE.meta.cycleCoins} монет и подсказка.`;
    $('#calendar-reward-copy').textContent = `За день — ${BALANCE.meta.dailyCoins} монет. На 3-м дне серии — ещё ${BALANCE.meta.day3Coins}. На 7-м и каждых следующих семи — ${BALANCE.meta.day7Coins} и отмена. Пропуск сбрасывает серию.`;
  }
  const nextLevelButton = $<HTMLButtonElement>('#next-level');
  const nextCampaignLevel = () => sequentialCampaign
    ? completedLevels(save) < CAMPAIGN_LENGTH ? unlockedLevel(save) : undefined
    : deal.campaignLevel && deal.campaignLevel < CAMPAIGN_LENGTH ? deal.campaignLevel + 1 : undefined;
  const nextCampaignDeal = () => {
    const level = nextCampaignLevel();
    return save.attempt.daily || level === undefined ? undefined : campaignLevelPreview(campaignDeals[level - 1]);
  };
  function setNextLevelText(text: string) {
    nextLevelButton.textContent = text;
    const target = nextCampaignDeal();
    if (!casual || !difficultyLabel(target)) return;
    const line = document.createElement('small');
    line.append(document.createTextNode('Уровень ' + target!.campaignLevel), difficultyBadge(target));
    nextLevelButton.append(line);
  }
  function finishRewardClaim() {
    const claim = rewardClaim;
    if (!claim) return;
    rewardClaim = undefined;
    clearTimeout(rewardClaimTimer);
    nextLevelButton.removeAttribute('aria-busy');
    nextLevelButton.disabled = false;
    if (save.attempt.id === claim.attemptId) {
      setNextLevelText(claim.nextLabel);
      if (casual) {
        $('#result').dataset.rewardPhase = 'claimed';
        renderRewardOffers();
      }
    }
  }
  function startRewardClaim() {
    const claim = rewardClaim;
    if (!claim || claim.attemptId !== save.attempt.id) return false;
    if (claim.flying && casual) {
      cancelCoins(); finishRewardClaim(); return false;
    }
    if (!claim.flying) {
      claim.flying = true;
      nextLevelButton.disabled = !casual;
      if (casual) {
        setNextLevelText(claim.nextLabel);
        $('#result').dataset.rewardPhase = 'claimed';
      }
      nextLevelButton.setAttribute('aria-busy', 'true');
      rewardClaimTimer = setTimeout(() => { cancelCoins(); finishRewardClaim(); }, 1300);
      const layer = $('#coin-layer'), origin = $('#result-total');
      $('#result').append(layer);
      const gift = casual ? save.attempt.payout?.find(reward => reward.reason === 'campaign_win_cycle') : undefined;
      const giftOrigin = $('#result-bonus');
      if (gift && giftOrigin.getClientRects().length) {
        const marker = $('#result-meta .win-stamps .casual-icon');
        const rect = giftOrigin.getBoundingClientRect();
        animateRewardProgress(giftOrigin);
        if (marker) playPrizeFlight(rect, marker, casualIcon('gift'));
        if (gift.hints) {
          const before = { ...save, profile: { ...save.profile, hints: save.profile.hints - gift.hints } };
          presentRewardDeltas('#result', rect, before);
        }
        const cycleCoins = Math.min(wallet?.pending ?? 0, gift.coins);
        wallet?.collect(origin, (wallet?.pending ?? 0) - cycleCoins);
        wallet?.collect(giftOrigin, cycleCoins, finishRewardClaim);
      } else wallet?.collect(origin, undefined, finishRewardClaim);
    }
    return true;
  }
  let pendingRewardProgress: string | undefined;
  function animateRewardProgress(element: HTMLElement) {
    if (reducedMotion() || runtime.activity.getBlockReasons().some(reason => reason !== 'modal' && reason !== 'screen')) return;
    animateActionFeedback(element, 'reward-progress', [
      { boxShadow: '0 0 0 0 #d5aa56aa' },
      { boxShadow: '0 0 0 3px #d5aa5670', offset: .35 },
      { boxShadow: '0 0 0 7px #d5aa5600' },
    ], 460);
  }
  let chapterPage = 0, chapterAttemptId = '';
  const training = () => Boolean(save.attempt.daily && save.attempt.board.phase !== 'won' && !dailyRewardEligible(save, localDay()));
  let removeForeground: (() => void) | undefined;
  let saving = false, serviceBusy = false;
  const continueCheck = new ContinueCheck(() => { if (alive) renderHud(); });
  let continueVideoFailed: string | undefined;
  let rewardedResultAttempt: string | undefined;
  let rewardOfferReturn: { attempt: string; selector: '#result'|'#helpers'|'#appearance'|'#coins-dialog'; back?: () => void } | undefined;
  let definitionCardId: string | undefined;
  let pictureReturnToResult = false;
  let themeExpiry: ReturnType<typeof setTimeout> | undefined;
  // A backing-store resize clears the canvas even when the model is static.
  // Keep a bounded repaint tail instead of sleeping in that POST_RENDER turn.
  let repaintFrames = 0;
  let pendingWrites = 0;
  let prewarmedLiveOps = '';
  let blockedLifeLevel: number | undefined;
  let retryLifeRestart = false;
  const testSdk = () => ads.status.mode === 'test';
  const approvedOffers = () => testSdk() || (ads.status.mode === 'live' && ads.status.offersApproved === true);
  const livesVideoApproved = () => releaseProfile && testSdk() || (ads.status.mode === 'live' && ads.status.livesApproved === true);
  let adBreakTimer: ReturnType<typeof setTimeout> | undefined;
  let adBreakAttempt: string | undefined;
  const AD_BREAK_IDLE_MS = casual ? 130 : 1800;
  let transitionAd: { level: number; placement: CampaignInterstitialPlacement } | undefined;
  type PauseOpportunity = {
    attempt: string; dealId: string; revision: number; trigger: string; opportunity: string;
    acceptedAt: number; boardKey: string; moves: number | null; stage: 'settling' | 'preflight' | 'notice' | 'request';
    request?: AdRequest;
  };
  let pauseOpportunity: PauseOpportunity | undefined;
  let pauseTimer: ReturnType<typeof setTimeout> | undefined;
  let pausePaint = 0;
  let freshEndAttempt: string | undefined;
  let fullscreenRetryAt = 0;
  const coffeeLabel = Object.assign(document.createElement('aside'), { className: 'coffee-pause-label', hidden: true });
  let overlayExit: ReturnType<typeof setTimeout> | undefined;
  let requireLoadAfter: number | undefined;
  let pauseRearming = false;
  const cup = Object.assign(document.createElement('img'), { src: 'art/cozy271/events/tea.webp', alt: '', decoding: 'async' });
  const noticeTitle = Object.assign(document.createElement('strong'), { textContent: 'Рекламная пауза' });
  if (E4_M1) {
    coffeeLabel.classList.add('coffee-fullscreen');
    const card = document.createElement('div');
    card.className = 'coffee-card';
    const steam = Object.assign(document.createElement('span'), { className: 'tea-steam' });
    steam.setAttribute('aria-hidden', 'true');
    const adLabel = Object.assign(document.createElement('small'), { textContent: 'Рекламная пауза' });
    noticeTitle.textContent = 'Чайная пауза';
    card.append(steam, cup, noticeTitle, adLabel);
    coffeeLabel.append(card);
  } else coffeeLabel.append(cup, noticeTitle);
  coffeeLabel.setAttribute('role', 'status');
  $('#app').append(coffeeLabel);
  let adBreakHold = 0, adBreakRetryAt = 0;
  let lastAdBreakReason = '';
  const activePointers = new Set<number>();
  const campaignAdsApproved = () => releaseProfile && testSdk() || (ads.status.mode === 'live' && ads.status.campaignApproved === true);
  const coffeePreview = () => !releaseProfile && (ADS_CONTROLS_PREVIEW || campaignAdsApproved());
  let recoveryClock: ReturnType<typeof setTimeout> | undefined;
  let recoveryRetryDelay = 1000, recoverySyncing = false;
  let recoveryTimerAt: number | undefined;
  let recoveryWriteRetryAt = 0, recoveryWriteDelay = 1000;
  let unlimitedError: { attemptId: string; text: string } | undefined;
  function recoveryClockBlocked() {
    const attempt = save.attempt;
    return screen === 'game' && !attempt.daily && attempt.board.phase === 'playing' && attempt.board.movesLeft === null &&
      attempt.unlimited?.until !== undefined && !attempt.unlimited.expired && requiresNativeRecoveryClock(save, recoveryTime.read());
  }
  function updateRecoveryBlock() {
    const blocked = recoveryClockBlocked();
    runtime.activity.setBlocked('recovery-time', blocked);
    $('#app').dataset.recoveryClock = String(blocked);
    $('#recovery-clock-status').hidden = !blocked;
  }
  let banner: NativeBanner | undefined;
  const launchedAt = Date.now();
  function setAdBreakReason(reason: string) {
    if (lastAdBreakReason === reason) return;
    lastAdBreakReason = reason;
    trackProduct('ad_event', { format: 'interstitial', placement: 'ads-break', phase: reason });
  }
  function tracePause(phase: string, opportunity?: PauseOpportunity, reason?: string) {
    if (opportunity && ['accepted', 'notice-painted', 'return', 'cancel', 'ineligible'].includes(phase) &&
        (phase !== 'ineligible' || reason === 'not-ready')) {
      trackAdFunnel({ kind: 'interstitial', placement: 'ads-break', opportunity: opportunity.opportunity,
        phase: phase === 'accepted' ? 'eligible' : phase, reason },
        { attempt: opportunity.attempt, dealId: opportunity.dealId, mode: 'campaign' });
    }
    if (!testSdk()) return;
    const now = Date.now(), lastShown = save.platform?.lastFullscreenAt ?? 0;
    const detail = { phase, reason, now, performanceAt: performance.now(), blocks: runtime.activity.getBlockReasons(), launchedAt, lastShown, elapsed: now - Math.max(launchedAt, lastShown),
      eligibleAt: coffeeEligibleAt(save, deal, launchedAt), attempt: opportunity?.attempt, dealId: opportunity?.dealId,
      actionRevision: opportunity?.revision, trigger: opportunity?.trigger, stage: opportunity?.stage };
    document.dispatchEvent(new CustomEvent('solitaire:coffee', { detail }));
    if (runtime.native) console.info('coffee', JSON.stringify(detail));
  }
  function backoffPause() {
    fullscreenRetryAt = Math.max(fullscreenRetryAt, performance.now() + 30_000);
    requireLoadAfter = ads.interstitialEpoch;
    pauseRearming = true;
    void ads.discardInterstitial().finally(() => {
      pauseRearming = false;
      if (alive) void ads.prepareInterstitial();
    });
  }
  function cancelPause(reason: string, successfulReturn = false) {
    const previous = pauseOpportunity;
    if (!previous) return;
    pauseOpportunity = undefined;
    clearTimeout(pauseTimer);
    cancelAnimationFrame(pausePaint);
    ads.cancelReservation();
    if (E4_M1 && (previous.stage === 'notice' || previous.stage === 'preflight') && reason !== 'dispose') backoffPause();
    // A refused/invalidation path removes its own presentation immediately.
    // Only an actual SDK fullscreen return owns the normal cosmetic exit.
    if (E4_M1 && successfulReturn && !coffeeLabel.hidden && !reducedMotion()) {
      coffeeLabel.classList.add('leaving');
      clearTimeout(overlayExit);
      overlayExit = setTimeout(() => { coffeeLabel.hidden = true; updateBanner(); }, 220);
    } else coffeeLabel.hidden = true;
    runtime.activity.setBlocked('coffee-notice', false);
    tracePause('cancel', previous, reason);
  }
  function pauseContext(next: Save, opportunity: PauseOpportunity, ownBlock?: string) {
    return alive && ready && screen === 'game' && document.visibilityState === 'visible' && document.hasFocus() &&
      !saving && !serviceBusy && !store.needsRecovery && !inspectMode && !activePointers.size &&
      next.attempt.id === opportunity.attempt && next.attempt.board.movesLeft === opportunity.moves &&
      boardKey(next.attempt.board) === opportunity.boardKey &&
      next.attempt.dealId === opportunity.dealId && !training() &&
      runtime.activity.getBlockReasons().every(reason => reason === ownBlock) &&
      !teachingProtected(next, deal) && !noOrdinaryMoves(next.attempt.board);
  }
  function pauseReady() {
    return ads.status.interstitial && ads.status.interstitialLoaded === true && (!E4_M1 ||
      !pauseRearming && (requireLoadAfter === undefined || ads.interstitialEpoch > requireLoadAfter));
  }
  function pauseFieldSettled() {
    return Boolean(scene?.idleForAd()) && !$('#coin-layer').getAnimations({ subtree: true }).some(a => a.playState === 'running');
  }
  function offerPause(trigger: string, protectedAction: boolean) {
    const next: PauseOpportunity = { attempt: save.attempt.id, dealId: deal.id, revision: save.revision,
      trigger, opportunity: crypto.randomUUID(), acceptedAt: performance.now(), boardKey: boardKey(save.attempt.board),
      moves: save.attempt.board.movesLeft, stage: 'settling' };
    const reason = protectedAction ? 'tutorial' :
      coffeeBlocker(save, deal, Date.now(), launchedAt, campaignAdsApproved(), true);
    if (reason || performance.now() < fullscreenRetryAt || !pauseContext(save, next) || ads.showing || !pauseReady()) {
      tracePause('ineligible', next, reason ?? (!pauseReady() ? 'not-ready' : 'context'));
      if (!pauseReady()) void ads.prepareInterstitial();
      return false;
    }
    pauseOpportunity = next;
    tracePause('accepted', next);
    const settle = async () => {
      if (pauseOpportunity !== next) return;
      if (!pauseContext(save, next) || !pauseReady() || performance.now() - next.acceptedAt > releaseAdCadence.coffee.settleTimeoutMs) {
        cancelPause('before-settled'); return;
      }
      if (!pauseFieldSettled()) { pauseTimer = setTimeout(() => { void settle(); }, 34); return; }
      tracePause('settled', next);
      next.stage = 'preflight';
      const request: AdRequest = { kind: 'interstitial', placement: 'ads-break', mode: save.attempt.daily ? 'daily' : 'campaign', attempt: next.attempt, dealId: next.dealId, opportunity: next.opportunity };
      const reservation = await ads.reserveInterstitial(request);
      if (pauseOpportunity !== next) { if (reservation.ready) ads.cancelReservation(); return; }
      if (!reservation.ready) {
        tracePause('reserve-denied', next, reservation.reason); cancelPause('reserve-denied'); return;
      }
      next.request = { ...request, reservationToken: reservation.token, reservationGeneration: reservation.generation };
      if (!pauseContext(save, next) || !ads.reservationReady(next.request) ||
          coffeeBlocker(save, deal, Date.now(), launchedAt, campaignAdsApproved(), true)) {
        cancelPause('after-reserve'); return;
      }
      tracePause('reserved', next);
      next.stage = 'notice';
      clearTimeout(overlayExit);
      coffeeLabel.classList.remove('leaving');
      coffeeLabel.hidden = false;
      runtime.activity.setBlocked('coffee-notice', true);
      pausePaint = requestAnimationFrame(() => {
        pausePaint = requestAnimationFrame(() => {
          if (pauseOpportunity !== next) return;
          tracePause('notice-painted', next);
          runtime.play('cozy-tea', 'ui');
          pauseTimer = setTimeout(async () => {
            if (pauseOpportunity !== next) return;
            // The board settled before the notice. Suspension can queue cosmetic
            // tweens, but input and the accepted board are still guarded.
            const blocker = !pauseContext(save, next, 'coffee-notice') ? 'context' : !next.request || !ads.reservationReady(next.request) ? 'reservation' :
              coffeeBlocker(save, deal, Date.now(), launchedAt, campaignAdsApproved(), E4_M1 || pauseFieldSettled());
            if (blocker) {
              tracePause('request-blocked', next, blocker);
              cancelPause('before-request'); return;
            }
            next.stage = 'request';
            runtime.activity.setBlocked('coffee-notice', false);
            tracePause('request', next);
            const outcome = await showTrackedAd(next.request!);
            if (!outcome.shown && E4_M1) backoffPause();
            else if (!outcome.shown) fullscreenRetryAt = performance.now() + 30_000;
            tracePause('return', next, outcome.outcome);
            cancelPause('finished', outcome.shown);
            if (!pauseRearming) void ads.prepareInterstitial();
          }, releaseAdCadence.coffee.noticeMs);
        });
      });
    };
    void settle();
    return true;
  }
  function scheduleAdBreak(delay = 0) {
    if (casual || !alive || adBreakTimer !== undefined || screen !== 'game' || runtime.activity.isBlocked() ||
      !adBreakAttempt || save.attempt.id !== adBreakAttempt) return;
    adBreakTimer = setTimeout(() => {
      adBreakTimer = undefined;
      if (!alive || screen !== 'game' || runtime.activity.isBlocked() || save.attempt.id !== adBreakAttempt) return;
      const now = Date.now(), remainingIdle = Math.max(adBreakHold, adBreakRetryAt) - performance.now();
      const idle = !saving && !serviceBusy && !store.needsRecovery && !inspectMode && !activePointers.size && remainingIdle <= 0 &&
        !teachingProtected(save, deal, activelyTeaching(save, deal, currentLesson())) && Boolean(scene?.idleForAd());
      const blocker = adBreakBlocker(save, deal, now, launchedAt, campaignAdsApproved(), idle);
      if (blocker) {
        setAdBreakReason(blocker);
        if (blocker === 'cadence') {
          const untilOpen = Math.max(launchedAt, save.platform?.lastFullscreenAt ?? 0) + AD_BREAK_GAP_MS - now;
          if (untilOpen <= BALANCE.ads.fullscreenGapMs) void ads.prepareInterstitial();
          scheduleAdBreak(untilOpen > BALANCE.ads.fullscreenGapMs ? untilOpen - BALANCE.ads.fullscreenGapMs : untilOpen);
        } else if (blocker === 'busy') scheduleAdBreak(Math.max(250, remainingIdle));
        return;
      }
      if (!document.hasFocus()) { setAdBreakReason('focus'); return; }
      if (!ads.status.interstitial || ads.status.interstitialLoaded === false) {
        setAdBreakReason('waiting-load');
        void ads.prepareInterstitial();
        scheduleAdBreak(15_000);
        return;
      }
      setAdBreakReason('eligible');
      const attempt = adBreakAttempt!;
      adBreakRetryAt = performance.now() + 30_000;
      void showTrackedAd({ kind: 'interstitial', placement: 'ads-break', mode: 'campaign', attempt, dealId: deal.id }).then(result => {
        if (adBreakAttempt !== attempt) return;
        if (result.shown) { adBreakAttempt = undefined; lastAdBreakReason = ''; }
        else scheduleAdBreak(30_000);
      });
    }, delay);
  }
  const telemetry = createTelemetry(() => save, runtime.activity, AZUR_VICTORY_QA ? {
    track(event, params) {
      if (validEvent(event, params)) document.dispatchEvent(new CustomEvent('solitaire:qa-analytics', { detail: { event, params } }));
    },
    destroy() {},
  } : undefined);
  const diagnostics = createReleaseDiagnostics();
  const committed = createCommittedAnalytics(store, (reason, count) => {
    diagnostics.record({ reason, count });
    if (reason !== 'analytics_disabled') trackRuntime('analytics', reason);
  });
  type ProductParams = CommittedEvent['params'];
  type Operation = { source: string; method: ResourceMethod; split?: Split[] };
  const economy = (source: string, method: ResourceMethod = 'earned'): Operation => ({ source, method });
  function useHelper(next: Save, helper: string, method: ResourceMethod, cost?: number) {
    attemptCounts(next.attempt).helpers++;
    const id = next.attempt.id + ':' + store.state.revision + ':' + helper;
    productCommit(next, 'helper_used', { helper, method }, 'helper-use:' + id);
    if (cost && store.state.profile.coins - next.profile.coins === cost)
      productCommit(next, 'helper_purchase', { helper, cost }, 'helper-purchase:' + id);
  }
  let rejectedTotal = save.attempt.telemetry?.counts?.rejected ?? 0;
  const productContext = (state: Save, attempt = state.attempt, source = findDeal(attempt.dealId)) =>
    analyticsContext(state, source, analyticsSession,
      save.attempt.id === attempt.id ? telemetry.activeMs() : attempt.telemetry?.activeMs ?? 0, attempt);
  function trackProduct(event: ProductEvent, params: ProductParams = {}) {
    telemetry.product(event, { ...productContext(save), ...params });
  }
  function productCommit(next: Save, event: ProductEvent, params: ProductParams, id: string, attempt = next.attempt) {
    stageProduct(next, event, productContext(next, attempt), params, id);
  }
  function trackRuntime(operation: 'save' | 'ads' | 'review' | 'lifecycle' | 'analytics', reason: string) {
    trackProduct('runtime_error', { operation, reason });
  }
  const removeLifecycleObserver = runtime.onLifecycleFailure(reason => trackRuntime('lifecycle', reason));
  const engagement = createEngagement(store, runtime.activity, reason => {
    diagnostics.record({ stage: 'review', reason });
    if (reason === 'review_error') trackRuntime('review', reason);
  }, undefined, (feature, action, result) => trackProduct('engagement_event', {
    feature, action, ...(result && { result }),
  }));
  let drainingNotifications = false;
  let openNotificationBonus: (() => Promise<void>) | undefined;
  let openNotificationTasks: (() => Promise<void>) | undefined;
  const notificationUi: ReturnType<typeof createNotificationPresentation> | undefined = notificationExperience ? createNotificationPresentation(engagement, {
    state: () => save,
    update: change => store.mutate(change),
    safe: () => alive && ready && !saving && !serviceBusy && !store.needsRecovery && !ads.showing &&
      !document.hidden && !activePointers.size && !inspectMode && !dialogs.some(dialog => dialog.open) &&
      (screen !== 'game' || !currentLesson()) && !runtime.activity.getBlockReasons().some(reason => reason !== 'screen'),
    home: () => screen === 'home',
    clock: notificationClock,
    refreshClock: () => recoveryTime.refresh(),
    open: (selector, back) => openDialog(selector, false, back),
    settings: opener => openChildDialog('#notification-settings', '#settings', opener),
    close: () => closeDialogs(),
    resume: () => { if (save.attempt.board.phase === 'playing') showGame(); },
    fallback: () => {
      if (screen !== 'home') goHome();
      else if (dialogs.some(dialog => dialog.open)) closeDialogs();
    },
    async route(fact): Promise<boolean> {
      const currentResume = fact.route === 'resume' && save.attempt.id === fact.target;
      if (!currentResume && screen !== 'home') goHome();
      const opened = (selector: string) => $<HTMLDialogElement>(selector).open;
      switch (fact.route) {
        case 'daily':
          await activateMode('daily');
          return $('#app').dataset.screen === 'game' && save.attempt.daily?.dayId === fact.target;
        case 'bonus':
          await openNotificationBonus?.();
          return opened('#daily-bonus-dialog') && (fact.reason === 'bonus.ready' ?
            dailyBonusState(save, Date.now()).roundId === fact.target : new Date().toISOString().slice(0, 10) === fact.target);
        case 'tasks': {
          await openNotificationTasks?.();
          if (!opened('#daily-tasks-dialog')) return false;
          const tasks = taskRewardState(save, Date.now());
          if (fact.reason === 'tasks.weekstart')
            return 'week:' + tasks.today?.utc === fact.target && 'week:' + tasks.week?.startUtc === fact.target;
          if (fact.reason === 'tasks.rollover') return 'week:' + tasks.week?.startUtc === fact.target;
          if (fact.reason === 'tasks.ready' || fact.reason === 'tasks.weekly')
            return pendingTaskRewards(save).some(reward => reward.key === fact.target);
          if (fact.reason === 'tasks.chest') return Boolean(save.dailyTasks?.inventory.weeklyChests?.[fact.target]);
          return tasks.today?.utc === fact.target;
        }
        case 'treasure': {
          if (fact.reason === 'treasure.chest') {
            const origin = matchTreasureNotification(unlockedTreasureActions(Date.now())
              .filter(action => action.kind === 'gift').map(action => action.origin), fact.target);
            if (!origin) return false;
            await openTreasure(undefined, undefined, origin);
            const action = currentTreasure().action;
            return opened('#treasure-path') && action?.kind === 'gift' && sameTreasure(action.origin, origin);
          }
          await openTreasure();
          const view = currentTreasure();
          return opened('#treasure-path') && (fact.reason === 'treasure.start' ?
            Number(fact.target) === view.period?.start : view.action?.kind === 'free' &&
            !!matchTreasureNotification([view.action.origin], fact.target));
        }
        case 'treasure-archive': {
          const origin = matchTreasureNotification(treasurePreview(Date.now()).archive.flatMap(
            row => row.kind === 'gift' ? [row.origin] : []), fact.target);
          if (!origin) return false;
          await openTreasure(undefined, origin);
          const action = currentTreasure().action;
          return opened('#treasure-path') && action?.kind === 'gift' && sameTreasure(action.origin, origin);
        }
        case 'streak':
          $('#win-cycle-open').click();
          return opened('#cycle-info') && fact.target === String(fact.reason === 'streak.ready' ?
            save.meta?.winStreak?.claimed : save.meta?.winStreak?.earned);
        case 'collection': {
          openCollectionAlbum();
          const view = collectionView(save);
          return opened('#collection-album') && fact.target === (fact.reason === 'collection.fragment' ?
            view.picture?.id + ':' + view.mask : view.claim?.id);
        }
        case 'workshop': {
          const item = cozyCosmetics.find(row => row.id === fact.target);
          if (item) {
            workshop?.open(item.id);
            openDialog('#appearance');
            renderMeta(save, saving);
            workshop?.render();
            markWorkshopSeen();
          }
          return Boolean(item && workshop && opened('#appearance') && $('#appearance-preview').dataset.cozy === fact.target);
        }
        case 'resume': {
          const original = [save.attempt, save.parked?.campaign, save.parked?.daily].find(item => item?.id === fact.target);
          if (original) await activateMode(original.daily ? 'daily' : 'campaign', Boolean(original.daily));
          return $('#app').dataset.screen === 'game' && save.attempt.id === fact.target;
        }
        case 'gift': return notificationUi?.openGift() ?? false;
        case 'lives':
          await write(next => refreshCampaignLives(next, Date.now()), economy('life_timer', 'free'));
          openLives();
          return opened('#campaign-lives') && String(save.notifications?.lifeCycle?.fullAt) === fact.target;
        case 'return': return true;
      }
    },
    async claim(episode, origin) {
      if (saving || serviceBusy) return false;
      const previous = save, tier = previous.notifications?.gift?.tier;
      const granted = await write((next, _grants, now) => {
        const reward = claimReturnGift(next, episode, now);
        if (reward && tier) productCommit(next, 'notification_event', { action: 'gift_claimed', tier }, giftReceipt(episode));
        return reward;
      }, economy('return_gift', 'free'));
      if (!granted) return false;
      runtime.play('cozy-medal', 'ui');
      presentRewardDeltas('#notification-return', origin, previous);
      return true;
    },
    track(action, entry) {
      trackProduct('notification_event', { action, provider: entry.provider, reason: entry.reason, template: entry.template,
        ...(entry.creative && { creative: entry.creative }), version: entry.version });
    },
    observePermission: result => trackProduct('notification_event', { action: 'permission', result }),
  }, abort.signal) : undefined;
  async function collectNotificationEvents() {
    if (!notificationExperience || !engagement.available || drainingNotifications) return;
    drainingNotifications = true;
    try {
      const rows = await engagement.notificationEvents(save.notifications?.nativeCursor ?? 0);
      if (!alive || !rows.length) return;
      await store.mutate(next => {
        const state = notificationState(next);
        for (const { sequence, ...fields } of rows) {
          if (!Number.isSafeInteger(sequence) || sequence <= (state.nativeCursor ?? 0)) continue;
          productCommit(next, 'notification_event', fields, 'notification-native:' + sequence);
          state.nativeCursor = sequence;
        }
      });
    } catch { /* The bounded native journal stays readable on the next foreground. */ }
    finally { drainingNotifications = false; }
  }
  function notificationClock(): ClockSample | undefined {
    const clock = recoveryTime.read();
    const boot = /^android-(\d+)$/.exec(clock.timeline);
    return boot ? { boot: Number(boot[1]), elapsed: clock.elapsed } : undefined;
  }
  function markWorkshopSeen() {
    if (!notificationExperience || (save.notifications?.workshopSeen ?? 0) >= campaignCount(save)) return;
    void store.mutate(next => { notificationState(next).workshopSeen = campaignCount(next); }).catch(() => undefined);
  }
  let reviewActiveSince: number | undefined, reviewActiveMs = 0;
  const reviewSession = crypto.randomUUID();
  let answeringReminder = false;
  let reminderSync: ReturnType<typeof setTimeout> | undefined;
  const syncExperience = () => {
    const active = ready && screen === 'game' && !runtime.activity.isBlocked() && save.attempt.board.phase === 'playing' && save.attempt.telemetry?.started;
    if (active) reviewActiveSince ??= performance.now();
    else if (reviewActiveSince !== undefined) {
      reviewActiveMs += performance.now() - reviewActiveSince;
      reviewActiveSince = undefined;
    }
  };
  function stageExperience(next: Save) {
    if (!engagement.available) return;
    const elapsed = Math.round(reviewActiveMs + (reviewActiveSince === undefined ? 0 : performance.now() - reviewActiveSince));
    if (!elapsed) return;
    const state = next.reviewExperience ??= reviewExperience();
    const last = state.lastSession?.id === reviewSession ? state.lastSession : { id: reviewSession, ms: 0, qualified: false };
    state.activeMs += Math.max(0, elapsed - last.ms);
    last.ms = Math.max(last.ms, elapsed);
    if (last.ms >= 30_000 && !last.qualified) { last.qualified = true; state.sessions++; }
    state.lastSession = last;
  }
  const removeExperience = runtime.activity.onBlockReasonsChange(syncExperience);
  function scheduleReminderSync() {
    clearTimeout(reminderSync);
    reminderSync = setTimeout(() => {
      if (alive) void engagement.syncNotificationPermission();
    }, 300);
  }
  async function answerReminder(enabled: boolean) {
    if (answeringReminder) return;
    answeringReminder = true;
    const error = $('#daily-reminder-error');
    error.hidden = true;
    try {
      await write(next => {
        const settings = next.dailyReminder ??= reminderSettings();
        settings.enabled = enabled;
        if (enabled) settings.time = REMINDER_TIME;
        settings.invited = true;
        settings.entryAnswered = true;
        productCommit(next, 'engagement_event', { feature: 'reminder', action: enabled ? 'accepted' : 'declined' },
          `reminder-choice:${analyticsSession}`);
      });
      if (!alive) return;
      if (enabled) await engagement.askNotificationPermission();
      if (alive && $<HTMLDialogElement>('#daily-reminder-dialog').open) closeDialogs();
    } catch { error.hidden = false; }
    finally { answeringReminder = false; }
  }
  function promptForReminder() {
    if (notificationUi) { void notificationUi.present(); return; }
    if (!engagement.available || !alive || !ready || saving || serviceBusy || store.needsRecovery || ads.showing ||
        save.dailyReminder?.enabled || save.dailyReminder?.entryAnswered === true || dialogs.some(dialog => dialog.open) ||
        runtime.activity.getBlockReasons().some(reason => reason !== 'screen')) return;
    openDialog('#daily-reminder-dialog', false, () => { void answerReminder(false); });
    trackProduct('engagement_event', { feature: 'reminder', action: 'prompt_shown' });
  }
  async function openReminderEntry() {
    if (notificationUi) { await notificationUi.present(); return; }
    const allowed = () => alive && ready && !saving && !serviceBusy && !store.needsRecovery && !ads.showing &&
      !runtime.activity.getBlockReasons().some(reason => !['screen', 'modal'].includes(reason));
    if (dailyModeAvailable(save) && await engagement.takeDailyEntry(allowed) && allowed()) {
      trackProduct('engagement_event', { feature: 'reminder', action: 'notification_open' });
      await activateMode('daily');
    } else if (treasureUi && await engagement.takeTreasureEntry(allowed) && allowed()) {
      showingTreasureIntro = true;
      try {
        if (screen !== 'home') goHome();
        trackProduct('engagement_event', { feature: 'treasure', action: 'notification_open' });
        await openTreasure();
      } finally { showingTreasureIntro = false; }
    }
  }

  function reportAd(event: AdEvent) {
    diagnostics.record({
      format: event.kind, stage: event.phase, placement: event.placement, reason: event.reason,
      token: event.opportunity?.slice(0, 12), sdkMs: event.elapsedMs, level: deal.campaignLevel, screen,
      focused: document.hasFocus(), visible: !document.hidden, mode: ads.status.mode, build: ads.status.build,
      rewarded: ads.status.rewardedLoaded, interstitial: ads.status.interstitialLoaded,
      sinceLaunch: Date.now() - launchedAt,
      sinceLastShown: save.platform?.lastFullscreenAt ? Date.now() - save.platform.lastFullscreenAt : undefined,
      lesson: Boolean(currentLesson()), modal: Boolean(document.querySelector('dialog[open]')),
    });
  }
  function receiptContext(state: Save, receipt: Pick<AdRequest, 'attempt' | 'dealId' | 'mode' | 'placement'>) {
    const source = findDeal(receipt.dealId);
    const attemptId = isOfferPlacement(receipt.placement) ? offerShowContext(state, receipt)?.attemptId :
      receipt.placement === 'life-refill' ? (state.campaignLives?.pending?.id === receipt.attempt ?
        state.campaignLives.pending.attemptId : undefined) :
      receipt.placement === 'treasure-step' ? campaignAttempt(state)?.id : receipt.attempt;
    const attempt = [state.attempt, ...Object.values(state.parked ?? {})].find(row =>
      row?.id === attemptId && row?.dealId === receipt.dealId && (row.daily ? 'daily' : 'campaign') === receipt.mode);
    if (attempt) return productContext(state, attempt, source);
    // A retired attempt can still receive an earned native receipt. Keep its
    // known provenance and omit elapsed time, budget and balance version.
    return {
      schema: 2, mode: receipt.mode, dealId: receipt.dealId, sessionId: analyticsSession,
      rulesVersion: source ? boardRules(source.initial) : state.rulesVersion,
      contentVersion: source?.daily?.contentVersion ?? source?.version ?? state.contentVersion,
      difficulty: source?.difficultyTier ?? 'normal',
      ...(attemptId && { attemptId }),
      ...(receipt.mode === 'campaign' && source?.campaignLevel !== undefined && { level: source.campaignLevel }),
      ...(receipt.mode === 'daily' && source?.daily && { dayId: source.daily.dayId }),
      ...(source?.issuance255 && { issuancePolicy: source.issuance255.policy }),
    };
  }
  const adContexts = new Map<string, ProductParams>();
  const preloads = new Map<AdEvent['kind'], string>();
  function trackAdFunnel(event: AdEvent, identity?: Pick<AdRequest, 'attempt' | 'dealId' | 'mode'>, targetLevel?: number) {
    const correlated = event.opportunity ? adContexts.get(event.opportunity) : undefined;
    const attempt = identity && [save.attempt, ...Object.values(save.parked ?? {})].find(item => item?.id === identity.attempt);
    const context = correlated ?? (attempt ? productContext(save, attempt, findDeal(identity!.dealId)) : productContext(save));
    if (!event.opportunity && event.phase === 'request') preloads.set(event.kind, crypto.randomUUID());
    telemetry.product('ad_funnel', {
      ...context, format: event.kind, phase: event.phase, placement: event.placement ?? 'unspecified',
      reason: event.reason ?? 'none', opportunity: event.opportunity ?? preloads.get(event.kind) ?? 'shared',
      sdkMode: ads.status.mode, elapsedMs: event.elapsedMs ?? Math.round(performance.now()),
      ...(targetLevel !== undefined && { targetLevel }),
    });
  }
  async function showTrackedAd(request: AdRequest, offer?: AdOfferObservation) {
    const opportunity = request.opportunity ?? offer?.id ?? crypto.randomUUID();
    const treasure = request.placement === 'treasure-step' && save.events?.treasure ? treasureRequest(save.events.treasure, opportunity) : undefined;
    const context: ProductParams = { ...(treasure ? receiptContext(save, request) : productContext(save)),
      ...(treasure && treasureDimensions(treasure, 'rewarded')) };
    if (transitionAd?.placement === request.placement) context.targetLevel = transitionAd.level;
    adContexts.set(opportunity, context);
    if (adContexts.size > 64) adContexts.delete(adContexts.keys().next().value!);
    if (offer) reportOffer(offer, 'requested');
    const result = await ads.show({ ...request, opportunity });
    if (result.pendingTerminal) trackAdFunnel({ ...request, opportunity, phase: 'awaiting_terminal', reason: 'native_pending' });
    else if (result.shown) trackAdFunnel({ ...request, opportunity, phase: 'return', reason: result.outcome });
    return result;
  }
  let transitionPresentation: { resumeId?: string } | undefined;
  let sceneGeneration = 0;
  const albumUi = collectionHome && createAlbumUi({
    read: () => save,
    async write(action: CollectionSelection) {
      const source = action.kind === 'fragment' ? 'collection_fragment' :
        action.kind === 'picture' ? 'collection_picture' : action.kind === 'album' ? 'collection_album' : 'collection_final';
      return write(next => {
        const prior = collectionView(next);
        if (!settleCollection(next, action)) return false;
        const transactionId = `${next.attempt.id}:${next.revision + 1}`;
        const itemId = action.kind === 'fragment' ? `${action.id}:${action.part + 1}` : action.id;
        productCommit(next, 'meta_event', { feature: action.kind, action: action.kind === 'fragment' ? 'completed' : 'claimed',
          itemId, transactionId }, `collection:${action.kind}:${itemId}`);
        if (action.kind === 'fragment' && prior.mask === 0) {
          productCommit(next, 'meta_event', { feature: 'picture', action: 'started', itemId: action.id, transactionId },
            `collection:started:${action.id}`);
          if (prior.album?.pictures[0]?.id === action.id) productCommit(next, 'meta_event',
            { feature: 'album', action: 'started', itemId: prior.album.id, transactionId }, `collection:started:${prior.album.id}`);
        }
        if (action.kind === 'fragment' && collectionView(next).complete) productCommit(next, 'meta_event',
          { feature: 'picture', action: 'completed', itemId: action.id, transactionId }, `collection:assembled:${action.id}`);
        if (action.kind === 'picture' && collectionView(next).album && !collectionView(next).picture) {
          const album = collectionView(next).album!.id;
          productCommit(next, 'meta_event', { feature: 'album', action: 'completed', itemId: album, transactionId }, `collection:assembled:${album}`);
        }
        if (action.kind === 'picture' || action.kind === 'album') productCommit(next, 'reward_granted',
          { reason: source, amount: action.kind === 'picture' ? 100 : 200 }, `collection:reward:${action.id}`);
        return true;
      }, economy(source));
    },
    selection: (feature, itemId) => trackProduct('meta_event', { feature, itemId, action: 'selected' }),
    sound(cue) {
      runtime.play(cue === 'fragment' ? 'larets-piece' : cue === 'picture' ? 'larets-save' : 'cozy-album', 'ui');
      runtime.pulse(cue === 'fragment' ? 'button' : cue === 'picture' ? 'complete' : 'win');
    },
    signal: abort.signal,
  });
  let inboxFromResult = false;
  function returnToInbox() {
    return () => openCollectionDetails(inboxFromResult);
  }
  const treasureUi = collectionHome && createTreasureUi();
  const treasureReminder = treasureUi && document.createElement('label');
  const treasureReminderInput = treasureReminder && document.createElement('input');
  let treasureSelected: TreasureOrigin | undefined, treasureReturn: (() => void) | undefined;
  let treasureNotice = '', treasureFlight: string | undefined, showingTreasureIntro = false;
  let treasurePresentation: TreasureOrigin | undefined;
  const treasurePreview = (now: number) => observeTreasure(save.events?.treasure ?? { archive: [] }, now,
    save.events?.clocks.local ?? 0, completedLevels(save));
  const sameTreasure = (a: TreasureOrigin, b: TreasureOrigin) => a.start === b.start && a.version === b.version && a.item === b.item;
  function pendingTreasureOpportunity() {
    const progress = save.events?.treasure;
    const archived = progress?.archive.find(right => right.kind === 'rewarded');
    return progress?.current?.pending?.opportunity ?? (archived?.kind === 'rewarded' ? archived.request.opportunity : undefined);
  }
  function reminderTreasureState(state: Save) {
    const treasure = state.events?.treasure, current = treasure?.current;
    return treasure?.reminders && current ? `${current.start}:${current.step}:${current.gift}:${current.progress}:${Boolean(current.pending)}` : '';
  }
  function unlockedTreasureActions(now: number): TreasureAction[] {
    if (!treasureUi) return [];
    const progress = treasurePreview(now);
    const ready = progress.current && treasureAction(progress.current, now, save.events?.clocks.local ?? 0);
    return [...progress.archive.filter(right => right.kind === 'gift'), ...(ready && ready.kind !== 'rewarded' ? [ready] : [])];
  }
  const treasureAdReady = () => testSdk() && ads.status.rewarded && ads.status.rewardedLoaded !== false;
  function currentTreasure(now = Date.now()) {
    const progress = treasurePreview(now);
    const archived = treasureSelected && progress.archive.find(right => right.kind === 'gift' && sameTreasure(right.origin, treasureSelected!));
    const action = archived?.kind === 'gift' ? archived : !treasureSelected && progress.current
      ? treasureAction(progress.current, now, save.events?.clocks.local ?? 0) : undefined;
    return { period: progress.current, action, archived: Boolean(treasureSelected) };
  }
  function renderTreasure() {
    if (!treasureUi?.dialog.open) return;
    const now = Date.now(), view = currentTreasure(now);
    treasureUi.render(view.period, view.action, view.archived, {
      now, pending: Boolean(treasureFlight || !view.archived && view.period?.pending), playable: treasureAdReady(), message: treasureNotice,
    });
    if (treasurePresentation && view.period?.start === treasurePresentation.start && !treasureFlight) {
      const item = treasurePresentation.item;
      treasurePresentation = undefined;
      treasureUi.celebrate(item, false);
      runtime.play('larets-save', 'ui');
      runtime.pulse('button');
    }
  }
  function treasureDimensions(origin: TreasureOrigin, stepKind?: TreasureAction['kind']) {
    const stepIndex = /[sg](\d+)$/.exec(origin.item);
    return { periodId: new Date(origin.start).toISOString().slice(0, 10), configVersion: origin.version,
      ...(stepKind && { stepKind }), ...(stepIndex && { stepIndex: Number(stepIndex[1]) }) };
  }
  function treasureParams(origin: TreasureOrigin, stepKind?: TreasureAction['kind']) {
    return { feature: 'treasure', itemId: origin.item, ...treasureDimensions(origin, stepKind) };
  }
  function recordTreasureTransitions(before: Save, after: Save) {
    const previous = before.events?.treasure, updated = after.events?.treasure;
    if (!updated) return;
    const oldPeriod = previous?.current, newPeriod = updated.current;
    const emit = (action: string, origin: TreasureOrigin, kind?: TreasureAction['kind']) =>
      productCommit(after, 'meta_event', { ...treasureParams(origin, kind), action }, `treasure:${action}:${origin.start}:${origin.item}`);
    if (oldPeriod && oldPeriod.start !== newPeriod?.start) emit('expired',
      { start: oldPeriod.start, version: oldPeriod.config.version, item: oldPeriod.config.id });
    if (newPeriod) {
      const origin = { start: newPeriod.start, version: newPeriod.config.version, item: newPeriod.config.id };
      if (oldPeriod?.start !== newPeriod.start) emit('started', origin);
      const at = after.events?.clocks.local ?? newPeriod.start;
      const current = treasureAction(newPeriod, at, at);
      const prev = oldPeriod && treasureAction(oldPeriod, at, at);
      if (current && (!prev || !sameTreasure(current.origin, prev.origin))) {
        emit(current.kind === 'gift' ? 'ready' : 'advanced', current.origin, current.kind);
      } else if (!current && !newPeriod.pending && newPeriod.gift === newPeriod.config.gifts.length &&
          (oldPeriod?.start !== newPeriod.start || oldPeriod.gift !== newPeriod.gift)) emit('completed', origin);
    }
    for (const right of updated.archive) {
      if (right.kind === 'gift' && !previous?.archive.some(old => old.kind === 'gift' && sameTreasure(old.origin, right.origin)))
        emit('ready', right.origin, 'gift');
    }
  }
  async function openTreasure(back?: () => void, archive?: TreasureOrigin, earned?: TreasureOrigin) {
    if (!treasureUi || !ready || saving || serviceBusy || store.needsRecovery || screen !== 'home') return;
    try {
      const opened = await write((next, _grants, now) => {
        const progress = observeTreasureSave(next, now);
        if (earned && progress) {
          if (progress.archive.some(right => right.kind === 'gift' && sameTreasure(right.origin, earned))) archive = earned;
          else {
            const current = progress.current && treasureAction(progress.current, now, next.events?.clocks.local ?? 0);
            if (current?.kind !== 'gift' || !sameTreasure(current.origin, earned)) return false;
          }
        }
        if (!progress || !(archive ? progress.archive.some(right => right.kind === 'gift' && sameTreasure(right.origin, archive!)) : progress.current)) return false;
        if (notificationExperience) {
          if (!progress.opened) qualifyNotificationGuide(next, now);
          if (!archive && progress.current) notificationState(next).treasureSeen = progress.current.start;
        }
        progress.opened = progress.introSeen = true;
        const start = archive?.start ?? progress.current!.start;
        productCommit(next, 'meta_event', { feature: 'treasure', action: 'opened', itemId: 'treasure',
          configVersion: archive?.version ?? progress.current!.config.version, periodId: new Date(start).toISOString().slice(0, 10) },
        `treasure:opened:${start}:${next.revision + 1}`);
        return true;
      });
      if (!opened || !alive || screen !== 'home') return;
      treasureSelected = archive;
      treasureReturn = back;
      treasureNotice = '';
      openDialog('#treasure-path', false, back);
      renderTreasure();
    } catch { message('Не удалось открыть Путь сокровищ. Попробуйте ещё раз.', true); }
  }
  async function maybeTreasureIntro() {
    // Historical offline browser matrices exercise their original entry paths.
    // Treasure remains available there, but its one-time overlay must not
    // intercept unrelated archived touch scenarios.
    if (archiveGameplay267 || notificationUi?.processing()) return;
    const safe = () => Boolean(treasureUi && ready && alive && screen === 'home' && !saving && !serviceBusy &&
      !store.needsRecovery && !document.hidden && document.hasFocus() && !dialogs.some(dialog => dialog.open));
    if (!safe() || showingTreasureIntro || treasurePreview(Date.now()).introSeen || !treasurePreview(Date.now()).current) return;
    showingTreasureIntro = true;
    try {
      const expose = await write((next, _grants, now) => {
        const progress = observeTreasureSave(next, now);
        if (!progress?.current || progress.introSeen) return false;
        progress.introSeen = true;
        productCommit(next, 'meta_event', { feature: 'treasure', action: 'exposed', itemId: 'intro',
          periodId: new Date(progress.current.start).toISOString().slice(0, 10), configVersion: progress.current.config.version }, 'treasure:intro');
        return true;
      });
      if (expose && safe()) openDialog('#treasure-intro');
    } catch { /* A failed write leaves the introduction eligible. */ }
    finally { showingTreasureIntro = false; }
  }
  if (treasureUi && collectionHome) {
    collectionHome.treasure.addEventListener('click', () => void openTreasure(), domOptions);
    $('#treasure-intro-open').addEventListener('click', () => void openTreasure(), domOptions);
    treasureUi.button.addEventListener('click', async () => {
      if (saving || serviceBusy || store.needsRecovery || treasureFlight) return;
      const { action, archived } = currentTreasure();
      if (!action) { dismissDialog(treasureUi.dialog); return; }
      if (action.kind === 'rewarded' && !treasureAdReady()) return;
      const item = action.origin.item;
      treasureNotice = '';
      if (action.kind !== 'rewarded') {
        try {
          const grant = await write((next, _grants, now) => {
            const result = claimTreasureOnSave(next, action.origin, now);
            if (result) productCommit(next, 'meta_event', { ...treasureParams(result.origin, action.kind), action: 'claimed',
              transactionId: `${result.origin.start}:${item}` }, `treasure:claimed:${result.origin.start}:${item}`);
            return result;
          }, economy(action.kind === 'gift' ? 'treasure_chest' : 'treasure_free'));
          if (grant) {
            runtime.play(action.kind === 'gift' ? 'cozy-chest' : 'larets-save', 'ui');
            runtime.pulse(action.kind === 'gift' ? 'complete' : 'button');
            if (archived) dismissDialog(treasureUi.dialog);
            else {
              treasureNotice = treasureRewardText(grant.reward);
              renderTreasure();
              treasureUi.celebrate(item, action.kind === 'gift');
            }
          }
        } catch { treasureNotice = 'Не удалось сохранить награду. Попробуйте ещё раз.'; renderTreasure(); }
        return;
      }
      serviceBusy = true;
      const opportunity = crypto.randomUUID();
      const activeDeal = campaignAttempt(save)?.dealId ?? deal.id;
      const back = treasureReturn;
      let resume = false;
      try {
        if (!await ads.canAuthorizeOffer()) { treasureNotice = 'Проверяем предыдущий показ'; return; }
        treasureFlight = opportunity;
        const reserved = await write((next, _grants, now) => reserveTreasureOnSave(next, action.origin, opportunity, now));
        if (!reserved || !alive || screen !== 'home') return;
        resume = true;
        closeDialogs();
        runtime.activity.setBlocked('screen', false);
        const result = await showTrackedAd({ kind: 'rewarded', placement: 'treasure-step', attempt: opportunity,
          dealId: activeDeal, mode: 'campaign', opportunity });
        if (result.terminalNoReward) {
          await write(next => discardTreasureOnSave(next, opportunity));
          treasureNotice = result.shown ? 'Видео закрыто · награды нет' : 'Видео недоступно. Попробуйте позже.';
        }
      } catch { treasureNotice = 'Не удалось завершить проверку. Попробуйте ещё раз.'; }
      finally {
        treasureFlight = undefined;
        serviceBusy = false;
        if (screen === 'home') runtime.activity.setBlocked('screen', true);
        if (resume && alive && screen === 'home' && !document.hidden && document.hasFocus() && !dialogs.some(dialog => dialog.open))
          openDialog('#treasure-path', false, back);
        renderTreasure();
      }
    }, domOptions);
    const timer = setInterval(() => {
      if (treasureUi.dialog.open && !saving && !treasureFlight) renderTreasure();
    }, 60_000);
    abort.signal.addEventListener('abort', () => clearInterval(timer), { once: true });
  }
  if (treasureReminder && treasureReminderInput) {
    treasureReminder.className = 'setting';
    treasureReminder.hidden = true;
    treasureReminderInput.type = 'checkbox';
    treasureReminder.append(Object.assign(document.createElement('span'), { textContent: 'Напоминать о Пути сокровищ' }), treasureReminderInput);
    $('#pause-options').append(treasureReminder);
    treasureReminderInput.addEventListener('change', async () => {
      const enabled = treasureReminderInput.checked;
      try {
        await write((next, _grants, now) => {
          const progress = observeTreasureSave(next, now);
          if (!progress?.current) return;
          progress.reminders = enabled;
          productCommit(next, 'engagement_event', { feature: 'treasure', action: enabled ? 'reminder_enabled' : 'reminder_disabled' },
            `treasure:reminder:${next.revision + 1}`);
        });
        if (enabled && !await engagement.syncNotificationPermission())
          message('Уведомления отключены на устройстве. Разрешите их в настройках Android.');
      } catch {
        treasureReminderInput.checked = Boolean(save.events?.treasure?.reminders);
        message('Не удалось сохранить настройку. Попробуйте ещё раз.', true);
      }
    }, domOptions);
  }

  function openCollectionDetails(result = false) {
    inboxFromResult = result;
    const copy = $('#collection-details-copy');
    const state = readyAwards();
    const lines = result ? ['#result-copy', '#result-meta', '#result-bonus', '#result-unlock-track', '#result-monthly-confirmation']
      .flatMap(id => { const x = $(id); return x.hidden ? [] : [x.getAttribute('aria-label') ?? x.textContent ?? '']; })
      .filter(text => text.trim()) : [];
    if (!result) lines.push(state.total ? `Доступно наград: ${state.total}` : 'Пока нет готовых наград');
    copy.replaceChildren(...lines.map(line => Object.assign(document.createElement('p'), { textContent: line })));
    $('#collection-inbox-bonus').hidden = result || !state.bonus;
    $('#collection-inbox-tasks').hidden = result || !state.tasks;
    $('#collection-inbox-cycle').hidden = result || !state.cycle;
    $('#collection-inbox-liveops').hidden = result || !state.legacy;
    $('#collection-inbox-return').hidden = result || !notificationUi || !save.notifications?.gift;
    const claim = $('#collection-inbox-collection');
    claim.hidden = result || !state.collection;
    if (state.collection) claim.textContent = { picture: 'Готовая картина', album: 'Готовый альбом', final: 'Суперфинал коллекции' }[state.collection.kind];
    const treasureInbox = $('#collection-inbox-treasure');
    treasureInbox.hidden = result || !state.treasure.length;
    treasureInbox.replaceChildren(...(result ? [] : state.treasure.map(action => {
      const archived = action.origin.start !== treasurePreview(Date.now()).current?.start;
      const label = archived ? 'Сундук прошлой недели' : action.kind === 'gift' ? 'Сундук Пути сокровищ' : 'Дар Пути сокровищ';
      const button = Object.assign(document.createElement('button'), { type: 'button', className: 'secondary', textContent: label });
      button.addEventListener('click', () => void openTreasure(returnToInbox(), archived ? action.origin : undefined), domOptions);
      return button;
    })));
    $('#collection-inbox-apply').hidden = !result || $('#unlock-reward').hidden;
    openDialog('#collection-details', false, result ? () => outcome() : undefined);
  }
  function openCollectionAlbum(back?: () => void, art?: { id: string; title: string }) {
    if (!albumUi || !collectionVisible(save)) return;
    const current = collectionView(save);
    trackProduct('meta_event', { feature: art ? 'picture' : 'album', action: 'opened',
      itemId: art?.id ?? current.album?.id ?? 'campaign_final' });
    openDialog('#collection-album', false, back);
    albumUi.open(art);
  }
  function openCollectionGallery(track = true) {
    if (!albumUi || !collectionVisible(save)) return;
    if (track) trackProduct('meta_event', { feature: 'collection', action: 'opened', itemId: 'gallery' });
    openDialog('#collection-gallery');
    albumUi.gallery(art => openCollectionAlbum(() => openCollectionGallery(false), art));
  }
  if (collectionHome && albumUi) {
    collectionHome.buttons.forEach((button, i) => button.addEventListener('click', () => {
      const tab = collectionHome.tabIds[i];
      if (tab === collectionHome.tab) return;
      runtime.play('ui');
      collectionHome.select(tab);
      if (tab === 'collection' && collectionVisible(save))
        trackProduct('meta_event', { feature: 'collection', action: 'opened', itemId: 'collection' });
    }, domOptions));
    $('#events-view-all').addEventListener('click', () => {
      collectionHome.list.hidden = !collectionHome.list.hidden;
      $('#events-view-all').setAttribute('aria-expanded', String(!collectionHome.list.hidden));
    }, domOptions);
    $('#events-inbox').addEventListener('click', () => openCollectionDetails(), domOptions);
    $('#collection-inbox-cycle').addEventListener('click', () => { openDialog('#cycle-info', false, returnToInbox()); renderMeta(save, saving); }, domOptions);
    $('#collection-inbox-collection').addEventListener('click', () => {
      if (readyAwards().collection) openCollectionAlbum(returnToInbox());
      else openCollectionDetails();
    }, domOptions);
    $('#collection-inbox-apply').addEventListener('click', () => {
      outcome();
      $('#apply-unlock').click();
    }, domOptions);
    $('#collection-open').addEventListener('click', () => openCollectionAlbum(), domOptions);
    $('#collection-gallery-open').addEventListener('click', () => openCollectionGallery(), domOptions);
    $('#larets-puzzles').addEventListener('click', () => openCollectionAlbum(() => outcome()), domOptions);
    $('#larets-details').addEventListener('click', () => openCollectionDetails(true), domOptions);
    collectionHome.root.addEventListener('click', event => {
      const id = (event.target as HTMLElement).closest('button')?.id;
      if (id === 'shortcut-rewards') openCollectionDetails();
      if (id === 'shortcut-picture') openCollectionAlbum();
      if (id === 'shortcut-daily') void activateMode('daily', Boolean((event.target as HTMLElement).closest('button')?.hasAttribute('data-resume')));
      if (id === 'shortcut-daily-bonus') $('#daily-bonus-open').click();
      if (id === 'shortcut-treasure') void openTreasure();
    }, domOptions);
    $('#collection-album').addEventListener('close', () => {
      if (!$<HTMLDialogElement>('#collection-album').open) albumUi.reset();
    }, domOptions);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) for (const dialog of ['#collection-album', '#result', '#treasure-path']) {
        $(dialog).getAnimations({ subtree: true }).forEach(a => a.cancel());
        $(dialog).querySelectorAll('[data-collection-motion], .collection-fly').forEach(node => {
          if (node.classList.contains('collection-fly')) node.remove();
          else node.removeAttribute('data-collection-motion');
        });
      }
    }, domOptions);
  }
  const resultSheet = $<HTMLDialogElement>('#result');
  resultSheet.addEventListener('close', () => {
    if (!resultSheet.open) { laretsVictory.finish(); curriculumVictory.finish(); }
  }, domOptions);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { laretsVictory.finish(); curriculumVictory.finish(); }
  }, domOptions);
  const holdingResult = () => resultSheet.hasAttribute('data-board-handoff');
  const setInput = () => scene?.setEnabled(screen === 'game' && ready && $('#app').dataset.presentedDeal === save.attempt.dealId &&
    !holdingResult() && !saving && !runtime.activity.isBlocked() && !store.needsRecovery);
  function holdResult() {
    laretsVictory.finish();
    resultSheet.setAttribute('data-board-handoff', '');
    resultSheet.inert = true;
    setInput();
    // The sheet stays painted, but its modal activity must not veto the already requested ad.
    runtime.activity.setBlocked('modal', false);
  }
  function showHeldResultAgain() {
    resultSheet.removeAttribute('data-board-handoff');
    resultSheet.inert = false;
    runtime.activity.setBlocked('modal', resultSheet.open);
  }
  function updateBanner() {
    const free=adFree(save,Date.now(),'banner');
    const eligible = ads.status.banner && !free &&
      unlockedLevel(save) >= (releaseProfile ? releaseAdCadence.banner.minimumLevel : BALANCE.ads.bannerFromLevel);
    $('#banner-slot').dataset.policyReason = !ads.status.banner ? 'sdk-unavailable' : free ? 'ad-free' : eligible ? 'eligible' : 'minimum-level';
    // Native window ownership handles background, external windows and fullscreen.
    banner?.setEligible(eligible);
  }
  store.onChange = value => {
    // A previously ambiguous write can become confirmed during a later recovery.
    // Keep only its transient presentation; SaveStore still owns every reward.
    if (deferredMonthlyConfirmation?.state === value) {
      confirmMonthlyBonuses(deferredMonthlyConfirmation.grants);
      deferredMonthlyConfirmation = undefined;
    }
    const changedDeal = value.attempt.dealId !== save.attempt.dealId;
    const changedAttempt = value.attempt.id !== save.attempt.id;
    if (changedAttempt) {
      rejectedTotal = value.attempt.telemetry?.counts?.rejected ?? 0;
      clearTimeout(adBreakTimer); adBreakTimer = undefined; adBreakAttempt = undefined;
      cancelPause('attempt-changed');
    }
    if ((value.analyticsJournal?.dropped ?? 0) > (save.analyticsJournal?.dropped ?? 0))
      diagnostics.record({ reason: 'analytics_queue_overflow', count: value.analyticsJournal?.dropped });
    if (engagement.available &&
        (value.dailyReminder?.enabled !== save.dailyReminder?.enabled ||
        (value.dailyReminder?.enabled && (value.dailyReminder.time !== save.dailyReminder?.time ||
          dailyModeAvailable(value) !== dailyModeAvailable(save) ||
          value.meta?.dailyDates.at(-1) !== save.meta?.dailyDates.at(-1))) ||
         reminderTreasureState(value) !== reminderTreasureState(save))) scheduleReminderSync();
    const recoverResultTransition = transitionPresentation && resultSheet.open && save.attempt.board.phase === 'won';
    save = value; deal = findDeal(value.attempt.dealId)!;
    committed.notify();
    syncExperience();
    if (scene && (changedDeal || (changedAttempt && transitionPresentation))) {
      const animate = transitionPresentation?.resumeId !== value.attempt.id;
      transitionPresentation = undefined;
      if (recoverResultTransition && !holdingResult()) holdResult();
      presentLevelStart(animate);
    }
    wallet?.sync(value.profile.coins, presentingCommand);
    telemetry.sync();
    if (!pendingWrites) { renderHud(); renderHome(); }
    setInput(); updateBanner(); scheduleRecoveryClock();
  };
  function clearRecoveryClock() {
    clearTimeout(recoveryClock); recoveryClock = undefined; recoveryTimerAt = undefined;
  }
  function scheduleRecoveryClock() {
    updateRecoveryBlock();
    if (recoverySyncing) { clearRecoveryClock(); return; }
    const unknown = requiresNativeRecoveryClock(save, recoveryTime.read()), remaining = recoveryWait(save);
    if (!unknown && remaining === undefined) {
      clearRecoveryClock(); recoveryRetryDelay = 1000; recoveryWriteRetryAt = 0; recoveryWriteDelay = 1000; return;
    }
    const rawDelay = unknown ? Math.min(recoveryRetryDelay, remaining ?? Infinity) : remaining!;
    const now = performance.now(), delay = Math.min(2_147_483_647, Math.max(0, rawDelay, recoveryWriteRetryAt - now));
    const due = now + delay;
    // Unrelated SaveStore commits must not move an already scheduled native sample later.
    if (recoveryClock !== undefined && recoveryTimerAt !== undefined && recoveryTimerAt <= due) return;
    clearRecoveryClock(); recoveryTimerAt = due;
    recoveryClock = setTimeout(() => {
      recoveryClock = undefined; recoveryTimerAt = undefined;
      if (!alive) return;
      void syncRecoveryTime().catch(() => message('Не удалось восстановить лимит ходов.', true));
    }, delay);
  }
  async function syncRecoveryTime() {
    if (recoverySyncing || !alive) return;
    if (recoveryWait(save) === undefined && !requiresNativeRecoveryClock(save, recoveryTime.read())) { updateRecoveryBlock(); return; }
    recoverySyncing = true;
    try {
      if (requiresNativeRecoveryClock(save, recoveryTime.read())) {
        const refreshed = await recoveryTime.refresh();
        recoveryRetryDelay = refreshed ? 1000 : Math.min(60_000, recoveryRetryDelay * 2);
        // While the native clock is unavailable, a parked right need not interrupt
        // the active finite game just to write an unchanged snapshot.
        if (!refreshed && recoveryWait(save) === undefined) return;
      }
      if (!alive) return;
      const changed = await write(expireRecovery, economy('unlimited_expired'));
      recoveryWriteRetryAt = 0; recoveryWriteDelay = 1000;
      if (changed) { scene?.sync(); if (screen === 'game' && save.attempt.board.phase === 'exhausted') outcome(); }
    } catch (error) {
      recoveryWriteRetryAt = performance.now() + recoveryWriteDelay;
      recoveryWriteDelay = Math.min(60_000, recoveryWriteDelay * 2);
      throw error;
    } finally {
      recoverySyncing = false;
      if (alive) { scheduleRecoveryClock(); renderHud(); }
    }
  }
  function recordProductTransaction(before: Save, next: Save, operation?: Operation, grants: FreeCampaignBonusGrant[] = [], ledger = true) {
    const transactionId = `${before.attempt.id}:${before.revision + 1}`;
    const stage = (event: ProductEvent, extra: ProductParams, key: string, attempt = next.attempt) =>
      productCommit(next, event, extra, `tx:${transactionId}:${key}`, attempt);

    const changed = before.attempt.id !== next.attempt.id;
    const source = operation?.source ?? 'progression';
    if (changed && before.attempt.board.phase === 'playing') {
      const reason = Boolean(before.attempt.daily) !== Boolean(next.attempt.daily) || before.attempt.daily && next.attempt.daily ? 'mode_switch' : source === 'redeal' ? 'redeal' :
        source === 'restart' || source === 'retry' ? 'restart' : 'level_switch';
      stage('level_exit', { ...attemptSummary(before.attempt, findDeal(before.attempt.dealId),
        Math.max(0, rejectedTotal - (before.attempt.telemetry?.counts?.rejected ?? 0))), reason }, 'exit', before.attempt);
    }
    if (changed) {
      const issued = findDeal(next.attempt.dealId);
      const resumed = Object.values(before.parked ?? {}).some(attempt => attempt?.id === next.attempt.id);
      if (issued && !resumed) {
        const reason = next.attempt.daily ? 'daily' : source === 'redeal' ? 'redeal' :
          source === 'retry' || source === 'restart' ? 'retry' :
          before.platform?.completedCampaign.includes(campaignId(issued.campaignLevel ?? 0)) ? 'replay' : 'first';
        productCommit(next, 'deal_issued', issuanceDetails(next.attempt, issued, reason), `issue:${next.attempt.id}`);
        if (reason === 'retry' || reason === 'redeal') {
          const counts = attemptCounts(next.attempt);
          counts.restarts = (before.attempt.telemetry?.counts?.restarts ?? 0) + 1;
          stage('level_restart', { ...attemptSummary(next.attempt, issued), reason }, 'restart');
        }
      }
    } else if (before.attempt.board.phase === 'exhausted' && next.attempt.board.phase === 'playing' &&
        !before.attempt.continued && next.attempt.continued) {
      attemptCounts(next.attempt).continues++;
      stage('level_continue', { ...attemptSummary(next.attempt, findDeal(next.attempt.dealId)), reason: source }, 'continue');
    }

    const split = [...(operation?.split ?? [])];
    const oldLives = before.campaignLives?.remaining ?? LIVES_RULES.max;
    const lost = source === 'life_loss' || source === 'restart' || source === 'level_switch';
    if (lost && next.campaignLives && next.campaignLives.remaining < oldLives)
      split.push({ resource: 'lives', source: 'life_loss', delta: next.campaignLives.remaining - oldLives, method: 'earned' });
    for (const grant of grants) {
      split.push({ resource: 'coins', source: 'monthly_track', delta: grant.coins, method: 'earned' });
      stage('meta_event', { feature: 'monthly_track', action: 'claimed', itemId: grant.season, transactionId },
        `monthly:${grant.season}`);
    }
    if (ledger && (operation || split.length)) {
      const rows = resourceChanges(balances(before), balances(next), transactionId, source, operation?.method ?? 'earned', split);
      for (const week of next.dailyTasks?.weeks ?? []) {
        const old = before.dailyTasks?.weeks.find(entry => entry.startUtc === week.startUtc)?.totalMedals ?? 0;
        if (week.totalMedals > old) rows.push({ resource: 'medals', source, method: operation?.method ?? 'earned',
          delta: week.totalMedals - old, balanceBefore: old, balanceAfter: week.totalMedals, transactionId, periodId: week.startUtc });
      }
      rows.forEach((row, index) => stage('resource_changed', row, 'resource:' + index));
    }
    if (operation?.source !== 'tutorial_dismiss') {
      const learned = (next.campaign?.tutorials ?? []).filter(id => !before.campaign?.tutorials.includes(id) && !id.startsWith('intro:'));
      const canonical = learned.filter(id => id.startsWith('ftue:'));
      (canonical.length ? canonical : learned).forEach((lessonId, index) => {
        const summary = attemptSummary(next.attempt, findDeal(next.attempt.dealId));
        stage('tutorial_step', { lessonId, phase: 'completed',
          accepted: Number(summary.transfers) + Number(summary.draws) + Number(summary.recycles), rejected: summary.rejected }, `lesson:${index}`);
      });
    }
    if (collectionHome && !collectionVisible(before) && collectionVisible(next))
      stage('feature_unlocked', { feature: 'collection', threshold: 10 }, 'unlock:collection');
    for (const feature of unlockedBetween(before, next)) stage('feature_unlocked',
      { feature: feature.id, threshold: feature.at }, `unlock:${feature.id}`);
    for (const row of metaTransitions(before, next, source)) stage('meta_event', { ...row, transactionId },
      `meta:${row.feature}:${row.action}:${row.itemId}`);
  }
  function recordCommandEconomy(next: Save, before: Save, result: Result, split: Split[], tx: string) {
    const settled = (next.attempt.payout ?? []).filter(row => row.reason === 'campaign_combo');
    const combo = next.attempt.combo, oldCombo = before.attempt.combo;
    const hit = result.events.find(row => row.type === 'combo-bank' || row.type === 'coins');
    if (hit && (combo || oldCombo || before.attempt.streak.progress > 0)) {
      const stage = oldCombo?.stage ?? before.attempt.streak.tier;
      productCommit(next, 'combo_stage', { phase: 'reached', stage, count: oldCombo ? Math.min(8, stage + 4) :
        before.attempt.streak.progress + 1, pending: combo?.pending ?? 0, amount: hit.amount ?? 0 }, `combo:${tx}`);
    } else if (oldCombo?.progress && combo?.progress === 0) {
      productCommit(next, 'combo_stage', { phase: 'reset', stage: combo.stage, count: 0, pending: combo.pending ?? 0 }, `combo:${tx}`);
    }
    if (before.attempt.board.phase !== 'won' && next.attempt.board.phase === 'won') {
      const victory = next.attempt.victory;
      for (const grant of next.attempt.payout ?? []) {
        const bonus = grant.reason === 'win' ? victory?.movesBonus ?? 0 : 0;
        split.push({ resource: 'coins', source: grant.reason, delta: grant.coins - bonus });
        if (bonus) split.push({ resource: 'coins', source: 'remaining_moves', delta: bonus });
        if (grant.hints) split.push({ resource: 'hints', source: grant.reason, delta: grant.hints });
        if (grant.undos) split.push({ resource: 'undos', source: grant.reason, delta: grant.undos });
      }
      if (settled[0]) productCommit(next, 'combo_stage', { phase: 'settled', stage: combo?.stage ?? 0,
        count: combo?.progress ?? 0, pending: 0, amount: settled[0].coins }, `combo-settlement:${tx}`);
      else if (oldCombo?.pending && !combo?.pending) productCommit(next, 'combo_stage',
        { phase: 'discarded', stage: oldCombo.stage, count: oldCombo.progress, pending: 0, amount: oldCombo.pending }, `combo-settlement:${tx}`);
    }
    for (const [index, event] of result.events.entries()) {
      if (event.type === 'coins' && event.amount) split.push({ resource: 'coins', source: 'core_streak', delta: event.amount });
      if (event.type === 'undo' && event.amount) split.push({ resource: 'coins', source: 'stock_refund', delta: event.amount });
      if (event.amount && ['coins', 'meta-reward', 'win'].includes(event.type))
        productCommit(next, 'reward_granted', { reason: event.reason ?? (event.type === 'coins' ? 'core_streak' : 'level_win'),
          amount: event.amount }, `reward:${tx}:${index}`);
    }
  }
  async function write<T>(change: (next: Save, monthlyGrants: FreeCampaignBonusGrant[], now: number) => T,
      operation?: Operation): Promise<T> {
    pendingWrites++; saving = true; setInput();
    let confirmation: MonthlyConfirmation | undefined;
    try {
      const result = await store.mutate(next => {
        const before = store.state;
        const now = Date.now(), grant = freeSeasonalTrack ? settleFreeCampaignBonus(next, now) : undefined;
        const grants = grant ? [grant] : [];
        const value = change(next, grants, now);
        if (notificationExperience) trackLifeNotification(before, next, now, operation?.source);
        if (next.attempt.id === before.attempt.id && rejectedTotal > (next.attempt.telemetry?.counts?.rejected ?? 0))
          attemptCounts(next.attempt).rejected = rejectedTotal;
        recordProductTransaction(before, next, operation, grants);
        recordTreasureTransitions(before, next);
        confirmation = { state: next, grants };
        return value;
      });
      if (confirmation) confirmMonthlyBonuses(confirmation.grants);
      return result;
    } catch (error) {
      if (store.needsRecovery && confirmation?.grants.length) deferredMonthlyConfirmation = confirmation;
      trackRuntime('save', store.needsRecovery ? 'recovery_pending' : 'write_failed');
      throw error;
    }
    finally {
      if (!store.needsRecovery) {
        deferredMonthlyConfirmation = undefined;
        if (pendingWrites === 1) transitionPresentation = undefined;
      }
      saving = --pendingWrites > 0; setInput(); renderHud(); renderHome();
      if (!saving && ready && screen === 'game' && !runtime.activity.isBlocked()) showGuidance();
    }
  }
  const storefront = createStorefront(store);
  if (STOREFRONT_PREVIEW) void storefront.refresh().catch(() => undefined);
  let lifeVideoInFlight: string | undefined;
  const ads = createAds({
    pendingLife: () => lifeVideoInFlight ? undefined : save.campaignLives?.pending,
    pendingOffer: () => save.rewardOffers?.pending.find(offer => offer.attemptId !== undefined)?.id ??
      (treasureFlight ? undefined : pendingTreasureOpportunity()),
    async retireOffer(id) {
      await store.mutate(next => {
        if (!discardTreasureOnSave(next, id)) retireUnrewardedOffer(next, id);
      });
    },
    async retireLife(request) {
      if (lifeVideoInFlight || !matchesLifeVideo(save, request.id, request.dealId)) return;
      await store.mutate(next => {
        if (!lifeVideoInFlight && matchesLifeVideo(next, request.id, request.dealId)) cancelLifeVideo(next, request.id);
      });
    },
    activity: runtime.activity,
    async beforeShow(request) {
      await store.mutate(next => {
        if (request.placement === 'treasure-step') {
          const period = next.events?.treasure?.current, now = Date.now();
          if (!testSdk() || !treasureUi || screen !== 'home' || request.kind !== 'rewarded' || request.mode !== 'campaign' ||
              request.dealId !== campaignAttempt(next)?.dealId || request.attempt !== request.opportunity ||
              period?.pending?.opportunity !== request.attempt || now < period.start || now >= period.end ||
              now < (next.events?.clocks.local ?? 0)) throw Error('Шаг Пути сокровищ изменился');
          return;
        }
        if (request.placement === 'life-refill') {
          if (!LIVES_PREVIEW || !livesVideoApproved() || request.kind !== 'rewarded' || request.mode !== 'campaign' ||
              !matchesLifeVideo(next, request.attempt, request.dealId)) throw Error('Восстановление жизни недоступно');
          return;
        }
        if (isOfferPlacement(request.placement)) {
          const pending = next.rewardOffers?.pending.find(entry => entry.id === request.attempt);
          if (!rewardOffersEnabled || !approvedOffers() || request.kind !== 'rewarded' || request.mode !== 'campaign' ||
            !pending || offerShowContext(next, request)?.attemptId !== next.attempt.id) {
            throw Error('Предложение изменилось');
          }
          return;
        }
        const attempt = next.attempt;
        if (request.attempt !== attempt.id || request.dealId !== attempt.dealId ||
          request.mode !== (attempt.daily ? 'daily' : 'campaign')) throw Error('Партия изменилась');
        if (request.placement === 'coffee-break') {
          if (!coffeePreview() || !campaignAdsApproved() || request.kind !== 'rewarded' || !matchesCoffee(next, request.attempt, request.dealId))
            throw Error('Кофе-пауза недоступна');
          return;
        }
        if (request.placement === 'ads-break') {
          if (casual ? !pauseOpportunity || pauseOpportunity.stage !== 'request' ||
              !pauseContext(next, pauseOpportunity, 'ad') || !ads.reservationReady(request) ||
              coffeeBlocker(next, deal, Date.now(), launchedAt, campaignAdsApproved(), E4_M1 || pauseFieldSettled()) !== undefined
            : !eligibleAdBreak(next, deal, Date.now(), launchedAt, campaignAdsApproved(), true)) throw Error('Пауза недоступна');
          return;
        }
        if (request.kind === 'interstitial') {
          const level = findDeal(request.dealId)?.campaignLevel;
          const permitted = casual ? campaignAdsApproved() && transitionAd !== undefined &&
            transitionAd.placement === request.placement && !teachingProtected(next, deal) &&
            releasePlacementEligible(next, transitionAd.level, transitionAd.placement, Date.now(), launchedAt) :
            attempt.board.phase === 'won' && level !== undefined &&
            interstitialEligible(next, level, request.mode, Date.now(), launchedAt);
          if (!permitted) throw Error('Показ недоступен');
        }
        if (request.kind === 'rewarded' && request.placement === 'continue' && casual) {
          if (!canShowContinueVideo(next, request)) throw Error('Продолжение недоступно');
        } else if (request.kind === 'rewarded' && request.placement === 'continue' && requiresContinueProof(next.attempt)) {
          const proof = continueCheck.proof;
          if (!proof || request.attempt !== proof.attemptId || request.dealId !== proof.deal.id ||
            next.attempt.continued || !verifiesContinue(next.attempt, proof)) throw Error('Продолжение недоступно');
        }
      });
    },
    commitShown: shown => store.mutate(next => {
      const shownDeal = findDeal(shown.dealId);
      if (!shownDeal) throw Error('Unknown fullscreen deal');
      const applied = applyFullscreenShown(next, shown, shownDeal.campaignLevel, casual ? shownDeal : undefined);
      const treasure = shown.placement === 'treasure-step' && next.events?.treasure
        ? treasureRequest(next.events.treasure, shown.attempt) : undefined;
      if (applied === 'applied') stageProduct(next, 'ad_funnel', receiptContext(store.state, shown), {
        format: shown.kind, phase: 'display_committed', placement: shown.placement,
        reason: 'native_journal', opportunity: shown.opportunity ?? 'unknown', sdkMode: ads.status.mode,
        receiptId: shown.id, ...(treasure && treasureDimensions(treasure, 'rewarded')),
      }, 'ad-display:' + shown.id);
      return applied;
    }),
    async commit(receipt) {
      if (!findDeal(receipt.dealId)) throw Error('Unknown earned receipt deal');
      const placement = receipt.placement;
      let openedBonus = false, grantedOfferCoins = 0, creditedBonus = false, granted = false;
      let recordedTreasure: TreasureOrigin | undefined;
      const result = await store.mutate(next => {
        const before = store.state;
        const context = receiptContext(before, receipt);
        const slotKind = bonusKindFor(placement), beforeSlots = slotKind ? bonusSlotCreditCount(next, slotKind) : 0;
        const beforeCoins = next.profile.coins, hadExtra = next.attempt.continued;
        const treasure = placement === 'treasure-step' && before.events?.treasure
          ? treasureRequest(before.events.treasure, receipt.attempt) : undefined;
        const applied = applyReceipt(next, receipt, {
          offerNow: Date.now(),
          deal: findDeal(receipt.dealId), onBonusUnlocked: () => { openedBonus = true; }, continueProof: continueCheck.proof, unrestrictedVideo: casual,
        });
        grantedOfferCoins = next.profile.coins - beforeCoins;
        creditedBonus = Boolean(slotKind && bonusSlotCreditCount(next, slotKind) > beforeSlots);
        if (applied === 'applied' && grantedOfferCoins > 0)
          logTaskAction(next, 'EarnCoins', 'wallet', grantedOfferCoins, `rewarded:${receipt.id}`);
        if (placement === 'continue' && !hadExtra && next.attempt.continued) logTaskAction(next, 'BuyExtraMoves', 'continue');
        if (applied === 'applied') {
          const resumed = !hadExtra && Boolean(next.attempt.continued) && next.attempt.id === receipt.attempt;
          const rows = resourceChanges(balances(before), balances(next), receipt.id, placement, 'rewarded');
          if (resumed && next.attempt.board.movesLeft !== null && before.attempt.board.movesLeft !== null) {
            const balanceBefore = before.attempt.board.movesLeft, balanceAfter = next.attempt.board.movesLeft;
            if (balanceAfter > balanceBefore) rows.push({ resource: 'moves', source: placement, method: 'rewarded',
              delta: balanceAfter - balanceBefore, balanceBefore, balanceAfter, transactionId: receipt.id });
          }
          const themeGranted = placement === 'rewarded-theme' && (next.rewardOffers?.themeUntil ?? 0) > (before.rewardOffers?.themeUntil ?? 0);
          granted = hasCommittedReward(rows, openedBonus, themeGranted);
          const mainResource = placement === 'continue' ? (resumed ? 'moves' : 'continue_credits') :
            placement === 'hint' ? 'hints' : placement === 'undo' ? 'undos' :
            placement === 'life-refill' ? 'lives' : 'coins';
          const primary = rows.filter(row => row.resource === mainResource).reduce((total, row) => total + Number(row.delta), 0);
          const amount = primary || (treasure ? rows.reduce((total, row) => total + Number(row.delta), 0) :
            Number(openedBonus || creditedBonus || themeGranted || placement === 'life-refill' && granted));
          if (treasure) {
            recordedTreasure = treasure;
            stageProduct(next, 'meta_event', context, { ...treasureParams(treasure, 'rewarded'), action: 'claimed',
              transactionId: receipt.id }, 'treasure-receipt:' + receipt.id);
            recordTreasureTransitions(before, next);
          }
          if (granted && amount > 0) stageProduct(next, 'reward_granted', context,
            { reason: 'rewarded_' + placement, amount }, 'ad:' + receipt.id);
          rows.forEach((row, index) => stageProduct(next, 'resource_changed', context, row, 'ad-resource:' + receipt.id + ':' + index));
          stageProduct(next, 'ad_funnel', context, {
            format: 'rewarded', phase: granted ? 'grant' : 'receipt_reconciled', placement,
            reason: granted ? 'receipt_committed' : 'no_effect', opportunity: receipt.opportunity ?? 'unknown',
            sdkMode: ads.status.mode, receiptId: receipt.id, transactionId: receipt.id,
            ...(treasure && treasureDimensions(treasure, 'rewarded')),
          }, 'ad-grant:' + receipt.id);
          if (openedBonus || resumed) {
            const appliedAttempt = [next.attempt, ...Object.values(next.parked ?? {})].find(row => row?.id === receipt.attempt);
            if (appliedAttempt) attemptCounts(appliedAttempt).helpers++;
            stageProduct(next, 'helper_used', context, { helper: placement, method: 'rewarded' }, 'ad-use:' + receipt.id);
          }
          recordProductTransaction(before, next, { source: placement, method: 'rewarded' }, [], false);
        }
        return applied;
      });
      if (result === 'applied' && creditedBonus) message('Заработанный слот сохранён. Откройте подходящий «+» на поле, чтобы применить его.');
      if (result === 'applied' && placement === 'treasure-step' && (treasureFlight === receipt.attempt || treasureUi?.dialog.open)) {
        treasureNotice = 'Награда сохранена';
        treasurePresentation = granted ? recordedTreasure : undefined;
        renderTreasure();
      }
      if (result === 'applied') {
        const adEvent = { kind: 'rewarded' as const, phase: granted ? 'grant' : 'receipt_reconciled', placement, opportunity: receipt.opportunity };
        reportAd(adEvent);
      }
      // Ack failure must not freeze spending/restart or replay the already durable grant.
      if (!holdingResult() && runtime.activity.getBlockReasons().every(r => r === 'modal')) { scene?.sync(); if (save.attempt.board.phase === 'playing' && resultSheet.open) closeDialogs(); }
      if (E4_M1 && result === 'applied' && placement.startsWith('win-')) finishVideoWin();
      return result;
    },
    onStatus() {
      if (ads.status.mode === 'test') {
        diagnostics.enable();
        $('#ad-diagnostics').hidden = false;
      }
      renderLives(); renderHud(); updateBanner();
      renderTreasure();
      if (!treasureFlight && screen === 'home' && pendingTreasureOpportunity())
        void ads.canAuthorizeOffer().then(() => renderTreasure());
      if (ads.status.rewardedLoaded) for (const status of document.querySelectorAll<HTMLElement>('[data-ad-readiness]:not([hidden])')) {
        status.textContent = 'Видео готово. Нажмите ещё раз, чтобы посмотреть.';
      }
      const level = casual ? unlockedLevel(save) : deal.campaignLevel ?? 0;
      if (level >= (casual ? releaseAdCadence.interstitial.minimumLevel - 1 : BALANCE.ads.interstitialAfterLevel + 1)) void ads.prepareInterstitial();
      scheduleAdBreak();
    },
    onEvent(event) {
      reportAd(event);
      if (['init_error', 'init_timeout', 'load_error', 'show_error'].includes(event.phase)) trackRuntime('ads', event.phase);
      const placement = event.placement ?? (event.kind === 'banner' ? 'campaign-banner' :
        event.kind === 'interstitial' ? 'shared-preload' : 'unspecified');
      trackProduct('ad_event', { format: event.kind, phase: event.phase, placement });
      trackAdFunnel({ ...event, placement });
      if (event.kind === 'interstitial' && event.placement === 'ads-break' && pauseOpportunity)
        tracePause('sdk-' + event.phase, pauseOpportunity);
      if (event.phase === 'reservation_invalidated' && pauseOpportunity?.request?.reservationToken === event.reservationToken)
        cancelPause('native-' + (event.reason ?? 'invalidation'));
      if (!casual && event.kind === 'interstitial' && event.phase === 'loaded' && adBreakAttempt) {
        clearTimeout(adBreakTimer); adBreakTimer = undefined; scheduleAdBreak(250);
      }
      if (event.kind === 'banner' && event.phase === 'load_error') banner?.retryAfterLoadError(event.reason === 'watchdog' || event.reason === 'request_exception' ? 31_000 : 61_000);
    },
  });
  if (ads.bridge) banner = new NativeBanner(ads.bridge, $('#banner-slot'));
  committed.notify();
  void engagement.recoverReview();
  if (save.dailyReminder?.enabled || save.events?.treasure?.reminders) void engagement.syncNotificationPermission();
  if (notificationUi) {
    $('#collection-inbox-return').addEventListener('click', () => notificationUi.openGift(returnToInbox()), domOptions);
    if (save.notifications?.enabled) void notificationUi.refreshPermission();
  } else {
    $('#daily-reminder-consent').addEventListener('click', () => { void answerReminder(true); }, domOptions);
    $('#daily-reminder-decline').addEventListener('click', () => { void answerReminder(false); }, domOptions);
  }
  $('#ad-diagnostics').addEventListener('click', async () => {
    const native = await withinDeadline(ads.bridge?.bannerDiagnostics?.().catch(() => undefined) ?? Promise.resolve(undefined), 800);
    const method = await diagnostics.export($('#ad-diagnostics-output'), native);
    $('#ad-diagnostics-status').textContent = method === 'exposed' ? 'Можно выделить и скопировать текст.' : method ? 'Диагностика скопирована.' : '';
  }, domOptions);
  trackProduct('session_start');
  let helperFocus: 'hint' | 'undo' | 'joker' | undefined;
  let helperResource: 'definition' | undefined;
  let bonusSelection: { kind: BonusKind; attemptId: string } | undefined;
  function selectedBonus() {
    if (!bonusSelection || bonusSelection.attemptId !== save.attempt.id || save.attempt.board.phase !== 'playing') return;
    const offer = bonusOffer(deal, bonusSelection.kind);
    if (offer && pilesFor(save.attempt.board, bonusSelection.kind).length === offer.index) return offer;
  }
  function renderBonusSheet() {
    const offer = selectedBonus();
    const busy = saving || serviceBusy || store.needsRecovery;
    const buy = $<HTMLButtonElement>('#bonus-buy'), video = $<HTMLButtonElement>('#bonus-video');
    const credit = $<HTMLButtonElement>('#bonus-credit');
    const count = bonusSelection ? bonusSlotCreditCount(save, bonusSelection.kind) : 0;
    credit.hidden = !offer || count === 0;
    credit.disabled = busy || credit.hidden;
    credit.textContent = `Использовать заработанный слот · ${count}`;
    buy.disabled = busy || !offer || save.profile.coins < offer.coins;
    video.hidden = !offer || !ads.status.rewarded;
    video.disabled = busy || video.hidden;
    if (!offer) return;
    if(casual){$('#panel-bonus-amount').hidden=false;$('#panel-bonus-amount').textContent=bonusSelection?.kind==='foundation'?'+1 место для темы':'+1 столбец';}
    buy.textContent = `Открыть за ${offer.coins} монет`;
    $('#bonus-balance').textContent = save.profile.coins < offer.coins
      ? `Не хватает ${offer.coins - save.profile.coins} монет.` : `В кошельке ${save.profile.coins} монет.`;
  }
  let helperPressedButton:HTMLButtonElement|null=null;
  function openHelpers(focus?: typeof helperFocus, fromSettings = false, resource?: typeof helperResource) {
    helperPressedButton=null; helperFocus = focus; helperResource = resource;
    renderHud();
    // Order once on entry; purchases/count updates cannot move a focused action.
    const tools = $('#helpers .helper-tools');
    const offers = ['hint','undo','joker'].map(kind=>({node:$('#'+kind+'-offer'),available:!$<HTMLButtonElement>('#helper-use-'+kind).disabled}));
    for(const offer of offers.sort((a,b)=>Number(b.available)-Number(a.available))) tools.before(offer.node);
    if (fromSettings) openChildDialog('#helpers', '#settings', $('#helpers-open'));
    else openDialog('#helpers');
    if (resource) $('#helpers .sheet-body').scrollTop = 0;
  }
  function helperBought(helper: NonNullable<typeof helperFocus>) {
    if (helperFocus !== helper || screen !== 'game') return;
    closeDialogs();
    if (save.attempt.board.phase === 'exhausted') outcome();
    else { const button = $(`#${helper}`); button.classList.remove('bump'); void button.offsetWidth; button.classList.add('bump'); }
  }
  let activeHint: { key: string; action: BoardCommand } | undefined;
  let lessonSave: Save | undefined;
  let instruction: ReturnType<typeof lesson>;
  let lessonNote: { copy?: string; action?: BoardCommand } = {};
  let fieldNoteFrame: {attemptId:string;kind:'none'|'rule'|'actions'|'lesson'} | undefined;
  function reserveFieldNote() {
    if(fieldNoteFrame?.attemptId!==save.attempt.id){
      const native=Object.values(deal.initial.hitapps?.cards??{});
      const teaching=Boolean(deal.training||deal.frozen||deal.bound||deal.puzzle||deal.golden||deal.starter||currentLesson()?.copy||
        ((deal.campaignLevel ?? 0) <= 2 && ['learn:category','learn:match','learn:stock'].some(marker=>!seenTutorial(save,marker))));
      const actions=native.some(c=>c.scissors||c.bound);
      const rule=native.some(c=>c.ice||c.puzzle||c.gold||c.order||c.lock||c.key||c.kind>1)||Boolean(firstBonusOffer(save,deal));
      fieldNoteFrame={attemptId:save.attempt.id,kind:teaching?'lesson':actions?'actions':rule?'rule':'none'};
    }
    $('#app').dataset.fieldNote=fieldNoteFrame.kind;
    $('#app').dataset.lesson=String(fieldNoteFrame.kind==='lesson');
  }

  let pendingGuide: (() => void) | undefined;
  let tapGuide: HTMLButtonElement | undefined;
  function syncTapGuide() {
    const modal = document.querySelector<HTMLDialogElement>('dialog[open]');
    const guide = currentLesson();
    let next: HTMLButtonElement | undefined;
    if (!activePointers.size && !document.hidden && !saving && !serviceBusy && !store.needsRecovery) {
      if (modal?.id === 'learn-rule') next = modal.querySelector<HTMLButtonElement>('button.primary[data-lesson-close]') ?? undefined;
      else if (modal?.id === 'random-joker-warning' && deal.campaignLevel === 44 && canRequestRandomJoker())
        next = $<HTMLButtonElement>('#random-joker-confirm');
      else if (modal?.id === 'result' && modal.dataset.won === 'false' && hasVideoContinueCredit(save))
        next = $<HTMLButtonElement>('#result-continue');
      else if (modal?.id === 'helpers' && screen === 'game' && save.attempt.board.phase === 'playing') {
        if (deal.campaignLevel === 36 && restoreQuote(save.attempt, deal) === 0) next = $<HTMLButtonElement>('#restore-stock');
        else if (deal.campaignLevel === 44 && canRequestRandomJoker()) next = $<HTMLButtonElement>('#random-joker-open');
        else if (deal.campaignLevel === 46 && quoteUnlimitedAccess(save, deal, Date.now(), recoveryTime.read()))
          next = $<HTMLButtonElement>('#unlimited-preview');
      }
      else if (!modal && ready && screen === 'game' && !runtime.activity.isBlocked() && !inspectMode) {
        const priority = fieldPriority();
        if (priority === 'recovery') {
          if (!$('#stock-recovery').hidden && deal.campaignLevel === 36) next = $<HTMLButtonElement>('#stock-recovery-button');
        } else if (priority !== 'error') {
          const attention = guide?.attention;
          if (attention && !(attention === 'joker' && $('#joker').getAttribute('aria-pressed') === 'true'))
            next = $<HTMLButtonElement>('#' + attention);
          else if (!guide?.action && deal.curriculumLesson?.rule === 'bound' && !$('#source-special-actions').hidden)
            next = $('#source-special-actions').querySelector<HTMLButtonElement>('button') ?? undefined;
          else if (!guide?.action && (deal.campaignLevel === 18 || deal.campaignLevel === 22)) {
            const bonus = firstBonusOffer(save, deal);
            if (bonus) next = $<HTMLButtonElement>('#bonus-' + bonus);
          }
        }
      }
    }
    if (next) {
      const rect = next.getBoundingClientRect();
      if (next.disabled || !actualVisible(next, modal) ||
          !next.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))) next = undefined;
    }
    if (tapGuide === next) return;
    tapGuide?.removeAttribute('data-teach-tap');
    tapGuide = next;
    tapGuide?.setAttribute('data-teach-tap', '');
  }
  syncTeachingAffordance = syncTapGuide;
  $('#helpers .sheet-body').addEventListener('scroll', syncTapGuide, { ...domOptions, passive: true });
  function fieldPriority() {
    const shown = (selector: string) => !$(selector).hidden;
    if (shown('#recovery-clock-status') || shown('#dead-end') || shown('#stock-recovery')) return 'recovery';
    if ($('#message').classList.contains('error') && $('#message').textContent) return 'error';
    if (lessonNote.copy || shown('#source-special-actions')) return 'lesson';
    if ($('#message').textContent || shown('#no-transfer')) return 'status';
    return 'praise';
  }
  function syncLessonNote() {
    const { copy, action } = lessonNote;
    const priority = fieldPriority();
    $('#feedback-row').dataset.notice = priority;
    if (priority === 'error' || priority === 'recovery') scene?.clearTeaching();
    const actions = !$('#source-special-actions').hidden;
    const visible = Boolean(copy && (!action || (ready && screen === 'game' &&
      $('#app').dataset.presentedDeal === save.attempt.dealId && !runtime.activity.isBlocked() && scene?.guidanceReady(action))));
    const text = visible ? copy! : '';
    if ($('#lesson-copy').textContent !== text) $('#lesson-copy').textContent = text;
    $('#lesson-note').hidden = !actions && (!visible || priority === 'error' || priority === 'recovery');
    const actionKind = visible && action ? action.type : undefined;
    if (actionKind) $('#lesson-note').dataset.action = actionKind;
    else delete $('#lesson-note').dataset.action;
  }
  syncFieldNotice = syncLessonNote;
  const currentLesson = () => {
    if (save !== lessonSave) { lessonSave = save; instruction = lesson(save, deal); }
    return instruction;
  };
  const allowsLesson = (command: Command) => command.type === 'restart' || currentLesson()?.accepts?.(command) !== false;
  let pendingDealSound: string | undefined;
  function playDealSound() {
    if (pendingDealSound !== save.attempt.id || screen !== 'game' || runtime.activity.isBlocked() ||
      !runtime.native && navigator.userActivation?.hasBeenActive === false) return;
    if (runtime.play('deal') || !save.settings.sfx) pendingDealSound = undefined;
  }
  function announceDeal() {
    pendingDealSound = save.attempt.id;
    playDealSound();
    const attemptId = pendingDealSound;
    void runtime.soundReady.then(() => {
      playDealSound();
      if (runtime.native && pendingDealSound === attemptId && attemptId) setTimeout(() => {
        if (alive && pendingDealSound === attemptId) playDealSound();
      }, 90);
    });
  }
  window.addEventListener('pointerup', playDealSound, { ...domOptions, capture: true });
  window.addEventListener('keydown', playDealSound, domOptions);
  const repeatHint = () => {
    const candidate=activeHint?.key===boardKey(save.attempt.board)?activeHint.action:stagedHint(save.attempt)?.action??save.attempt.lessonHint;
    return candidate&&playerActionAllowed(save.attempt.board,deal,candidate)?candidate:undefined;
  };
  let hintSequence = 0;
  let pendingHint: Pick<HintRequest, 'requestId' | 'revision' | 'attemptId'> & { dealId: string } | undefined;
  let cancelShuffle: (() => void) | undefined;
  let cancelRandomJoker: (() => void) | undefined;

  runtime.setMute(!save.settings.sfx); runtime.setHaptics(save.settings.haptics);
  function coinBurst(origin = $('#streak-reward'), amount?: number) { wallet?.collect(origin, amount); }
  const hasTransfer = new WeakMap<Save['attempt']['board'], boolean>();
  const stuckBoards = new WeakMap<Save['attempt']['board'], boolean>();
  const progressSearch = new WeakMap<Save['attempt']['board'], ReturnType<typeof ordinaryProgress>>();
  let deadEndPaint = 0, dismissedDeadEnd: string | undefined, detectedDeadEnd: string | undefined;
  const progressAt = (board: Save['attempt']['board']) => {
    if (!progressSearch.has(board)) progressSearch.set(board, ordinaryProgress(board, deal));
    return progressSearch.get(board)!;
  };
  if (E4_M1) $('#dead-end-dismiss').addEventListener('click', () => {
    dismissedDeadEnd = save.attempt.id;
    renderDeadEnd();
  }, domOptions);
  function noOrdinaryMoves(board: Save['attempt']['board']) {
    if (E4_M1) return board.phase === 'playing' && progressAt(board) === 'stuck';
    if (board.phase !== 'playing' || board.stock.length || board.waste.length && board.recyclesLeft !== 0 ||
        hasTransfer.get(board) === true) return false;
    if (!stuckBoards.has(board)) stuckBoards.set(board, legalCommands(board, deal).length === 0);
    return stuckBoards.get(board)!;
  }
  function renderDeadEnd() {
    cancelAnimationFrame(deadEndPaint);
    const panel = $('#dead-end'), { attempt, profile } = save;
    const stuck = noOrdinaryMoves(attempt.board);
    if (detectedDeadEnd === attempt.id && !stuck && attempt.board.phase === 'playing') {
      detectedDeadEnd = undefined;
      trackProduct('no_useful_moves', { ...attemptSummary(attempt, deal), phase: 'cleared' });
    }
    if (stuck && ready && screen === 'game' && !saving && detectedDeadEnd !== attempt.id) {
      detectedDeadEnd = attempt.id;
      trackProduct('no_useful_moves', { ...attemptSummary(attempt, deal), phase: 'detected' });
    }
    if (E4_M1 && !stuck && attempt.board.phase === 'playing' && progressAt(attempt.board) === 'reachable') dismissedDeadEnd = undefined;
    const applicable = (dismissedDeadEnd !== attempt.id) && ready && screen === 'game' && !saving && !serviceBusy && !store.needsRecovery &&
      !recoveryClockBlocked() && !inspectMode && !runtime.activity.isBlocked() &&
      !currentLesson()?.accepts && stuck;
    panel.hidden = !applicable || !pauseFieldSettled();
    if (panel.hidden) {
      if (applicable) deadEndPaint = requestAnimationFrame(renderDeadEnd);
      syncLessonNote();
      return;
    }
    $('#dead-end-dismiss').hidden = !E4_M1;
    $('#dead-end-copy').hidden = !E4_M1;
    const canAct = (board: Save['attempt']['board']) => E4_M1 ? progressAt(board) === 'reachable' : legalCommands(board, deal).length > 0;
    const previous = attempt.undo.at(-1);
    $('#dead-end-undo').hidden = !(profile.undos > 0 && helperUnlocked(save, 'undo', deal) && previous && canAct(previous));
    $('#dead-end-joker').hidden = !(profile.jokers > 0 && !attempt.jokerUsed && helperUnlocked(save, 'joker', deal) &&
      attempt.board.tableau.some((_, index) => {
        const candidate = placeJoker(attempt.board, index, deal);
        return typeof candidate !== 'string' && canAct(candidate);
      }));
    const restore = restoreQuote(attempt, deal);
    $('#dead-end-restore').hidden = !recoveryEnabled() || restore === undefined || profile.coins < restore;
    $('#dead-end-shuffle').hidden = !canShuffle(save, deal) || ![0, 1].some(seed => {
      const candidate = prepareShuffleBoard(attempt.board, deal, seed);
      return candidate && canAct(candidate);
    });
    for (const kind of bonusKinds) {
      const offer = bonusOffer(deal, kind);
      const preview = offer && profile.coins >= offer.coins ? { ...attempt, undo: [], board: structuredClone(attempt.board) } : undefined;
      $(`#dead-end-${kind}`).hidden = !preview || !openBonusSlot(preview, deal, kind) || !canAct(preview.board);
    }
    syncLessonNote();
  }
  function renderUnlimitedTime() {
    const timed = save.attempt.unlimited;
    const left = timed && save.attempt.board.phase === 'playing'
      ? unlimitedRemaining(timed, Date.now(), recoveryTime.read()) : undefined;
    const countdown = $('#unlimited-countdown');
    countdown.hidden = left === undefined || save.attempt.board.movesLeft !== null || recoveryClockBlocked();
    if (countdown.hidden || left === undefined) return;
    const seconds = Math.ceil(left / 1000);
    const value = countdown.querySelector('strong')!;
    const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    if (value.textContent !== time) value.textContent = time;
  }
  function renderHud() {
    updateRecoveryBlock();
    renderUnlimitedTime();
    $('#campaign-store-open').hidden = !STOREFRONT_PREVIEW;
    $('#coffee-open').hidden = !coffeePreview() || (deal.campaignLevel ?? 0) < 16 || save.attempt.board.phase !== 'playing';
    const restore = $<HTMLButtonElement>('#restore-stock'), price = restoreQuote(save.attempt, deal);
    restore.hidden = !recoveryEnabled() || price === undefined;
    restore.disabled = price === undefined || save.profile.coins < price || saving;
    restore.textContent = price ? `Восстановить колоду · ${price} монет` : 'Восстановить колоду · бесплатно';
    const stockRecovery = $<HTMLButtonElement>('#stock-recovery-button');
    $('#stock-recovery').hidden = screen !== 'game' || save.attempt.board.phase !== 'playing' ||
      save.attempt.board.recyclesLeft !== 0 || save.attempt.board.stock.length > 0 || save.attempt.board.waste.length === 0;
    stockRecovery.hidden = restore.hidden;
    stockRecovery.disabled = restore.disabled || serviceBusy || store.needsRecovery || recoveryClockBlocked();
    stockRecovery.textContent = price ? `Восстановить · ${price} монет` : 'Восстановить бесплатно';
    $('#stock-cards').textContent = `Карт ${save.attempt.board.stock.length}`;
    const recycles=save.attempt.board.recyclesLeft==null?'∞':String(save.attempt.board.recyclesLeft);
    $('#stock-recycles').textContent=`Повт.: ${recycles}`;
    $('#stock-recycles').setAttribute('aria-label',`Осталось повторов: ${recycles}`);
    const stockBoard=save.attempt.board;
    const restoreReason=screen!=='game'?'Откройте партию, чтобы восстановить колоду.':deal.daily?'В ежедневной раздаче восстановление недоступно.':
      !deal.recovery?'В этой раздаче восстановление не предусмотрено.':stockBoard.phase!=='playing'?'Партия завершена.':
      stockBoard.stock.length?`В колоде ещё ${stockBoard.stock.length} карт.`:stockBoard.recyclesLeft==null?'Число повторов не ограничено.':
      stockBoard.recyclesLeft>0?`Сначала используйте оставшиеся повторы: ${stockBoard.recyclesLeft}.`:!stockBoard.waste.length?'Сброс пуст — возвращать пока нечего.':
      price!==undefined&&save.profile.coins<price?`Нужно ${price} монет. Сейчас ${save.profile.coins}.`:
      price===0?'Отдельное бесплатное восстановление; обычные повторы уже исчерпаны.':price!==undefined?'Цена следующего отдельного восстановления.':
      'Восстановление сейчас недоступно.';
    $('#restore-stock-status').textContent=restoreReason;
    $('#stock-recovery-reason').textContent = restore.hidden||price!==undefined&&save.profile.coins<price?restoreReason:'';
    const unlimited = $<HTMLButtonElement>('#unlimited-preview');
    unlimited.disabled = saving || serviceBusy || store.needsRecovery;
    const purchase = recoveryEnabled() && quotePurchasedUnlimited(save, deal, unlimitedAccount(), Date.now());
    const earned = quoteUnlimitedAccess(save, deal, Date.now(), recoveryTime.read());
    const trial = RECOVERY_PREVIEW && deal.recovery && save.attempt.board.phase === 'playing' && !save.attempt.unlimited;
    const buyUnlimited = canBuyUnlimitedAccess(save, deal);
    const clockPending = requiresNativeRecoveryClock(save, recoveryTime.read()) && Boolean(save.attempt.unlimited || save.attempt.unlimitedAccess);
    unlimited.hidden = !(purchase || earned || trial || buyUnlimited || clockPending);
    const unlimitedStatus = $('#unlimited-status');
    unlimitedStatus.hidden = !(clockPending || unlimitedError?.attemptId === save.attempt.id);
    unlimitedStatus.textContent = unlimitedError?.attemptId === save.attempt.id ? unlimitedError.text : clockPending ? 'Проверяем время. Заряд сохранён; исходный срок действия не меняется.' : '';
    unlimited.textContent = clockPending ? 'Проверить время ходов без лимита' : earned ? 'Активировать ходы без лимита' : purchase ? 'Применить купленные ходы без лимита' :
      buyUnlimited ? `Без лимита · ${deal.extraHelpers!.unlimitedMs / 1000} с · ${deal.extraHelpers!.unlimitedCoins} монет` : 'Ходы без лимита · 2 мин';
    const joker = $<HTMLButtonElement>('#random-joker-open');
    const jokerPrice = deal.extraHelpers?.randomJokerCoins;
    const canBuy = jokerPrice !== undefined && randomJokerCount(save) === 0 && allowsRandomJoker(save.attempt, deal);
    joker.hidden = !(canRequestRandomJoker() || canBuy);
    joker.disabled = saving || recoveryClockBlocked() || (canBuy && save.profile.coins < jokerPrice);
    joker.textContent = canBuy ? `Заряд случайного Джокера · ${jokerPrice} монет` : 'Случайный Джокер · 1';
    $('#app').dataset.screen = screen;
    syncHomePresentation();
    $('#game-surface').hidden = screen !== 'game';
    syncMotionPreference();
    const board = save.attempt.board;
    const shuffle = $<HTMLButtonElement>('#proof-shuffle');
    const shuffling = runtime.activity.getBlockReasons().includes('shuffle');
    shuffle.hidden = !deal.shufflePreview && !deal.shufflePolicy;
    shuffle.disabled = !canShuffle(save, deal) || saving || shuffling || recoveryClockBlocked();
    shuffle.setAttribute('aria-busy', String(shuffling));
    $('#proof-shuffle-label').textContent = shuffling ? 'Ищу…' : save.attempt.shuffleUsed ? 'Использовано' : 'Перемешать';
    const shuffleCount = $('#proof-shuffle-count');
    shuffleCount.hidden = !deal.shuffleCost || save.attempt.shuffleUsed === true;
    shuffleCount.textContent = String(save.dailyTasks?.inventory.shuffles ?? 0);
    if (shuffleCount.hidden) shuffle.removeAttribute('aria-describedby');
    else shuffle.setAttribute('aria-describedby', shuffleCount.id);
    $('#game').dataset.exhausted = String(board.phase === 'exhausted');
    if (screen === 'game' && board.phase === 'playing' && !hasTransfer.has(board)) {
      if (!E4_M1) hasTransfer.set(board, canReachTransfer(board, deal));
      else if (progressAt(board) !== 'unknown') hasTransfer.set(board, progressAt(board) === 'reachable');
    }
    $('#no-transfer').hidden = screen !== 'game' || board.phase !== 'playing' || hasTransfer.get(board) !== false || noOrdinaryMoves(board);
    renderDeadEnd();
    $('#app').dataset.practice = String(training());
    reserveFieldNote();
    $('#level-number').textContent = deal.daily ? `${training() ? 'ТРЕНИРОВКА' : 'ДЕНЬ'} · ${deal.daily.dayId}` : deal.campaignLevel ? `Уровень ${deal.campaignLevel}` : 'ПРОБНАЯ РАЗДАЧА';
    $('.level h1').textContent = deal.daily ? 'Ежедневный уровень' : deal.title;
    const hintUnlocked = helperUnlocked(save, 'hint', deal), undoUnlocked = helperUnlocked(save, 'undo', deal);
    $('#hint').hidden = !hintUnlocked; $('#undo').hidden = !undoUnlocked;
    $('#hint-offer').hidden = Boolean(helperResource) || !hintUnlocked || Boolean(helperFocus && helperFocus !== 'hint'); $('#undo-offer').hidden = Boolean(helperResource) || !undoUnlocked || Boolean(helperFocus && helperFocus !== 'undo');
    const hasContextOffers = productOfferEnabled && !save.attempt.daily && (deal.campaignLevel ?? 0) >= 3;
    const jokerUnlocked = helperUnlocked(save, 'joker', deal);
    $('#joker').hidden = !jokerUnlocked; $('#joker-offer').hidden = Boolean(helperResource) || !jokerUnlocked || Boolean(helperFocus && helperFocus !== 'joker');
    $('#buy-joker').textContent = '+1 за ' + BALANCE.helperPrices.joker + ' монет';
    $('#joker-count').textContent = String(save.profile.jokers); $('#joker-stock').textContent = String(save.profile.jokers);
    $<HTMLButtonElement>('#buy-joker').disabled = serviceBusy || saving || (!hasContextOffers && save.profile.coins < BALANCE.helperPrices.joker);
    const canInspectInventory = unlockedLevel(save) >= 2 || hintUnlocked || undoUnlocked || jokerUnlocked;
    $<HTMLButtonElement>('#wallet-open').disabled = !casual && !canInspectInventory;
    $('.wallet-plus').hidden = casual ? $<HTMLDialogElement>('#coins-dialog').open : !canInspectInventory;
    $('#helpers-coins-open').hidden = !casual;
    $('#helpers-open').hidden = !canInspectInventory;
    renderHelperInventory();
    $('#helper-locked').hidden = hintUnlocked || undoUnlocked || jokerUnlocked;
    $('#restart').hidden = screen === 'home'; $('#levels-open').hidden = screen === 'home';
    const done = $('#settings-done');
    done.replaceChildren(document.createTextNode(screen === 'home' ? 'Готово' : 'Продолжить игру'));
    if (casual) done.prepend(casualIcon('dailyDeal'));
    $('#pause-title').textContent = screen === 'home' || $<HTMLDetailsElement>('#pause-options').open ? 'Настройки' : 'Пауза';
    const difficulty = $('#field-difficulty');
    difficulty.hidden = false;
    difficulty.textContent = difficultyLabel(deal) || 'Обычный';
    $('#pause-level').textContent = screen === 'home' ? 'РУССКИЙ СОЛИТЁР: АССОЦИАЦИИ' : $('#level-number').textContent;
    const hasDeck = Boolean(deal.initial.stock.length || deal.initial.waste.length);
    $('#app').dataset.deckEdge = hasDeck ? save.settings.deckSide ?? 'right' : 'right';
    $('#app').dataset.deckRow = hasDeck ? save.settings.deckPosition ?? 'top' : 'top';
    positionBonusSlots(save);
    if (deal.bonusSlots) renderBonusSheet();
    const instruction = screen === 'game' ? currentLesson() : undefined;
    const ice = screen === 'game' && board.phase === 'playing' &&
      Object.keys(deal.frozen?.layers ?? {}).some(id => frozenLayers(board, deal, id));
    const binding = screen === 'game' && board.phase === 'playing' &&
      Object.keys(deal.bound?.scissorsByCard ?? {}).some(id => isBoundCard(board, deal, id));
    const puzzle = screen === 'game' && board.phase === 'playing' &&
      deal.puzzle?.pairs.some(({ top }) => !board.collected.includes(top));
    const golden = screen === 'game' && board.phase === 'playing' ? deal.golden : undefined;
    const goldNote = golden && (save.profile.rewards.includes(goldenRewardKey(deal))
      ? 'Награда за золотые карты уже получена.'
      : `Золотые карты: ${collectedGold(board, deal)} из ${golden.ids.length}. Награда за победу.`);
    const nextBooster = screen === 'game' && board.phase === 'playing'
      ? Object.entries(deal.starter?.cards ?? {}).find(([id]) => !board.collected.includes(id) && !board.foundations.some(pile => pile.includes(id)))?.[1]
      : undefined;
    const source = screen === 'game' && board.phase === 'playing' ? board.hitapps : undefined;
    const sourceGlyphs = source ? Object.values(source.cards) : [];
    const sourceActions = $('#source-special-actions');
    const choices = sourceGlyphs.some(card => card.scissors || card.bound === 1)
      ? legalCommands(board, deal).filter((action): action is Extract<BoardCommand, {type:'transfer'}> =>
        action.type === 'transfer' && (action.scissors === 'unbind' || action.scissors === 'discard')) : [];
    sourceActions.hidden = !choices.length;
    sourceActions.replaceChildren(...choices.slice(0, 2).map(action => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'secondary';
      const title = action.scissors === 'discard' ? 'Убрать ножницы' : 'Снять связь';
      button.textContent = title + ' · ' + (action.from.kind === 'waste' ? 'сброс' : action.from.index + 1);
      button.setAttribute('aria-describedby','lesson-copy');
      button.setAttribute('aria-label', `${title} · ${action.from.kind === 'waste' ? 'сброс' : `столбец ${action.from.index + 1}`}`);
      button.addEventListener('click', () => { void execute(action); });
      return button;
    }));
    const sourceNote = source ? choices.length ? 'Связь можно снять.' : specialRuleNote(save, deal)?.copy : undefined;
    const boosterNote = nextBooster === 'magnet' ? 'Магнит в слоте темы подтянет карту из колоды.'
      : nextBooster === 'hammer' ? 'Молоток в слоте темы откроет карту в столбце.' : undefined;
    const note = instruction?.attention === 'joker' && $('#joker').getAttribute('aria-pressed') === 'true'
      ? (instruction.jokerColumn === undefined ? 'Коснитесь отмеченного столбца, чтобы поставить Джокера.'
        : 'Для примера коснитесь выделенного столбца с камнем.')
      : instruction?.copy ?? sourceNote ?? (casual && screen === 'game' ? (firstBonusOffer(save, deal) === 'foundation'
        ? (campaignCoreDealId(deal.id) ? 'Доп. место для темы освобождает верхний ряд.' : 'Дополнительный слот можно открыть за монеты или видео.')
        : firstBonusOffer(save, deal) === 'tableau'
          ? (campaignCoreDealId(deal.id) ? 'Доп. столбец даёт место для сортировки карт.' : 'Дополнительный столбец можно открыть за монеты или видео.') : specialRuleNote(save, deal)?.copy) : binding ? 'Перенесите ножницы в верхний слот, чтобы разрезать связь.'
        : ice ? 'Соберите тему, чтобы снять один слой льда.'
        : puzzle ? 'Соедините половины в столбце и перенесите пару в слот темы.' : goldNote ?? boosterNote);
    lessonNote = { copy: note, action: instruction?.copy ? instruction.action : undefined };
    syncLessonNote();
    $<HTMLButtonElement>('#joker').disabled = recoveryClockBlocked() || board.phase !== 'playing' || Boolean(save.attempt.jokerUsed) || saving ||
      Boolean(instruction?.accepts && instruction.attention !== 'joker');
    for (const helper of ['hint', 'undo', 'joker']) $('#' + helper).classList.toggle('attention', instruction?.attention === helper);

    $('#wallet-open').setAttribute('aria-label', `${save.profile.coins} монет. Кошелёк`);
    $('#moves').textContent = recoveryClockBlocked() ? '…' : board.movesLeft === null ? '∞' : String(board.movesLeft);
    $('.moves').dataset.urgency = board.movesLeft === 0 ? 'lost' : board.movesLeft !== null && board.movesLeft <= 5 ? board.movesLeft <= 2 ? 'critical' : 'low' : '';
    $('#move-fill').style.width = `${100 * (board.movesLeft ?? 1) / (deal.initial.movesLeft ?? 1)}%`;
    const replayHint = Boolean(repeatHint());
    const searching = Boolean(pendingHint);
    $('#hint-label').textContent = searching ? 'Ищу…' : replayHint ? 'Повторить' : 'Подсказка';
    $('#hint-count').hidden = replayHint;
    $('#hint').setAttribute('aria-busy', String(searching));
    $('#hint').setAttribute('aria-label', searching ? 'Ищу подсказку' : replayHint ? 'Повторить подсказку бесплатно' : 'Подсказка');
    $('#hint-count').textContent = String(save.profile.hints); $('#undo-count').textContent = String(save.profile.undos);
    $<HTMLButtonElement>('#hint').disabled = recoveryClockBlocked() || board.phase !== 'playing' || Boolean(workerDeadline) || saving || Boolean(instruction?.accepts && instruction.attention !== 'hint' && !replayHint);
    $<HTMLButtonElement>('#undo').disabled = recoveryClockBlocked() || board.phase === 'won' || !save.attempt.undo.length || saving || Boolean(instruction?.accepts && instruction.attention !== 'undo');
    const combo = save.attempt.combo;
    const bank = $('#streak-bank');
    bank.hidden = !E4_M1 || combo?.policy !== 'azur-combo-deferred-r2' || !combo.pending;
    if (!bank.hidden) bank.textContent = '+' + combo!.pending + ' к победе';
    const tier = E4_M1 && !combo ? { count: 0, coins: 0 } : combo ? COMBO_STAGES[combo.stage] ?? { count: 0, coins: 0 } : STREAK[save.attempt.streak.tier];
    const progress = combo?.progress ?? save.attempt.streak.progress;
    const streak = $('#streak');
    if (streak.children.length !== tier.count) streak.replaceChildren(...Array.from({ length: tier.count }, () => document.createElement('i')));
    [...streak.children].forEach((cell, index) => {
      const filled = index < progress;
      if (filled && !cell.classList.contains('filled') && !reducedMotion()) cell.animate([{ transform: 'scale(.8)' }, { transform: 'translateY(-2px) scale(1.2)', offset: .55 }, { transform: 'translateY(-1px) scale(1)' }], { duration: 240 });
      cell.classList.toggle('filled', filled);
    });
    $('#streak').setAttribute('aria-label', tier.count ? `${progress} из ${tier.count}, следующая награда ${tier.coins} монет` : 'Серия завершена');
    $('#streak-label').hidden = !combo || !tier.count;
    $('#streak-reward').firstChild!.textContent = !tier.count || (save.attempt.daily && !dailyRewardEligible(save, localDay())) ? '— ' : `+${tier.coins} `;
    $('#card-language-controls').hidden = !LOCALE_PREVIEW;
    if (LOCALE_PREVIEW) {
      $<HTMLSelectElement>('#card-language').value = save.settings.contentLanguage ?? 'ru';
      const target = canSwitchCardLanguage(deal) ? campaignDeals[80] : undefined;
      const restart = $<HTMLButtonElement>('#locale-restart');
      restart.hidden = !target || screen !== 'game' || localizedCampaignDeal(save, target).id === deal.id;
      restart.disabled = saving || serviceBusy;
    }
    $<HTMLInputElement>('#sfx').checked = save.settings.sfx;
    $<HTMLInputElement>('#reduced').checked = save.settings.reducedMotion;
    $<HTMLInputElement>('#haptics').checked = save.settings.haptics;
    $('#helper-title').textContent = helperResource ? 'Связь слов' : helperFocus ? { hint: 'Подсказка', undo: 'Отмена', joker: 'Джокер' }[helperFocus] : 'Помощники';
    $('#helpers').dataset.focus = helperResource ?? helperFocus ?? 'all';
    for (const helper of ['hint', 'undo', 'joker']) $(`#buy-${helper}`).className = helperFocus === helper ? 'primary' : 'secondary';
    $('#joker-next-attempt').hidden = !save.attempt.jokerUsed || !jokerUnlocked || Boolean(helperFocus && helperFocus !== 'joker');

    $('#hint-stock').textContent = String(save.profile.hints); $('#undo-stock').textContent = String(save.profile.undos);
    for (const helper of ['hint', 'undo'] as const) {
      $(`#buy-${helper}`).textContent = '+1 за ' + BALANCE.helperPrices[helper] + ' монет';
      $<HTMLButtonElement>(`#buy-${helper}`).disabled = serviceBusy || saving ||
        (!hasContextOffers && save.profile.coins < BALANCE.helperPrices[helper]);
      $<HTMLButtonElement>(`#video-${helper}`).disabled = serviceBusy || !ads.status.rewarded;
      $(`#video-${helper}`).hidden = !ads.status.rewarded;
    }
    const credits = casual ? Number(hasVideoContinueCredit(save)) : (save.platform?.continueCredits ?? 0);
    const exhausted = board.phase === 'exhausted' && board.movesLeft === 0 && !save.attempt.continued && !save.attempt.lostLife;
    const requiresProof = requiresContinueProof(save.attempt);
    continueCheck.update(save.attempt, deal, ready && screen === 'game' && exhausted && requiresProof);
    const proofStatus = continueCheck.status;
    const canContinue = exhausted && (credits > 0 || ads.status.rewarded) && (casual || !requiresProof || proofStatus === 'PROVEN_RECOVERABLE');
    const videoFailed = continueVideoFailed === save.attempt.id;
    const retryVideo = canContinue && !credits && videoFailed;
    const showCoinOffer = exhausted && requiresProof && proofStatus === 'PROVEN_RECOVERABLE' && credits === 0;
    const canBuyContinue = showCoinOffer && save.profile.coins >= BALANCE.continueCoinPrice;
    if(casual){$('#panel-continue-amount').hidden=!(showCoinOffer||canContinue);$('#panel-continue-amount').textContent=`+${BALANCE.continueMoves} ходов`;}
    const continueBusy = saving || serviceBusy || store.needsRecovery;
    const coinButton = $<HTMLButtonElement>('#result-continue-coins');
    const recoveryLabel = recoveryEnabled() && deal.recovery ? 'Возродить партию' : 'Продолжить';
    coinButton.hidden = !showCoinOffer;
    coinButton.disabled = !canBuyContinue || continueBusy;
    coinButton.textContent = `+${BALANCE.continueMoves} ходов за ${BALANCE.continueCoinPrice} монет`;
    if (recoveryEnabled() && deal.recovery && !coinButton.hidden) coinButton.textContent = `${recoveryLabel} · +${BALANCE.continueMoves} ходов за ${BALANCE.continueCoinPrice}`;
    const continueButton = $<HTMLButtonElement>('#result-continue');
    continueButton.hidden = !canContinue;
    continueButton.disabled = !canContinue || continueBusy;
    continueButton.className = canBuyContinue || retryVideo || store.needsRecovery ? 'secondary' : 'primary';
    continueButton.textContent = credits > 0 ? '+10 ходов · использовать запас' : retryVideo ? 'Повторить запрос видео' : '+10 ходов · видео';
    markVideoAction(continueButton, credits === 0);
    $('#result').dataset.continueStatus = proofStatus ?? '';
    if (casual) coinButton.className = canBuyContinue ? 'primary' : 'secondary';
    const continueNote = $('#result-continue-note');
    continueNote.hidden = casual ? !videoFailed : !proofStatus;
    continueNote.textContent = casual ? videoFailed ? 'Видео сейчас недоступно.' : '' : proofStatus === 'CHECKING' ? 'Проверяем, хватит ли ещё 10 ходов.'
      : proofStatus === 'UNSOLVABLE' ? 'Из этой позиции за 10 ходов не выиграть.'
      : proofStatus === 'UNKNOWN' ? 'Путь к победе за 10 ходов не подтверждён.'
      : proofStatus === 'PROVEN_RECOVERABLE' ? videoFailed && !credits
        ? 'Видео сейчас недоступно.' : showCoinOffer && !canBuyContinue
          ? 'На +10 ходов не хватает монет.' : casual ? '' : 'Из этой позиции можно выиграть за 10 ходов или меньше.'
      : '';
    const undoRecovery = board.phase === 'exhausted' && !save.attempt.lostLife && save.attempt.undo.length > 0 && (save.profile.undos > 0 || save.profile.coins >= BALANCE.helperPrices.undo || ads.status.rewarded);
    const resultRetry = $<HTMLButtonElement>('#result-save-retry');
    $('#result').toggleAttribute('data-save-recovery', store.needsRecovery);
    resultRetry.hidden = !store.needsRecovery;
    resultRetry.disabled = saving || serviceBusy;
    const alternate = campaignRedeal(save.attempt);
    const adaptive = casual ? quoteLayoutRetry(save) : quoteAdaptiveRetry(save), adaptiveButton = $<HTMLButtonElement>('#result-new-attempt');
    adaptiveButton.hidden = casual || !adaptive;
    adaptiveButton.disabled = saving || serviceBusy || store.needsRecovery;
    if (adaptive) $('#result-new-attempt small').textContent = (adaptive.changesLayout ? 'Новый расклад' : 'Больше ходов') + ' · лимит ' + adaptive.selected.initial.movesLeft;
    const lifeNote = $('#result-life-note');
    lifeNote.hidden = !LIVES_PREVIEW || Boolean(save.attempt.daily) || board.phase !== 'exhausted';
    lifeNote.textContent = save.attempt.lostLife ? 'Жизнь за это поражение уже учтена.' : 'При повторе или новой попытке спишется одна жизнь за это поражение.';
    const redeal = $<HTMLButtonElement>('#result-redeal');
    redeal.hidden = casual ? !qaLevelPicker || board.phase === 'won' : !alternate;
    if (casual && redeal.textContent !== 'Тот же расклад') redeal.textContent = 'Тот же расклад';
    redeal.disabled = saving || serviceBusy || store.needsRecovery;
    if (casual) {
      $('#replay').textContent = 'Заново';
      $('#replay').setAttribute('aria-description', adaptive ? 'Новая раздача этого уровня' :
        save.attempt.daily ? 'Раздача этого дня' : 'Повтор текущей раздачи');
    } else if (alternate) {
      $('#result-redeal small').textContent = `Лимит ${alternate.initial.movesLeft}`;
      $('#replay').textContent = 'Тот же расклад';
    }
    const hasContinueAction = (canContinue && !retryVideo) || canBuyContinue || !resultRetry.hidden;
    $('#result-undo').className = !hasContinueAction && undoRecovery ? 'primary' : 'secondary';
    $('#replay').className = board.phase === 'exhausted' && !hasContinueAction && !undoRecovery ? 'primary' : 'secondary';
    const applied = unlockChoice === 'palette' ? save.settings.palette === 'ink' : save.settings.cardBack === 'diamonds';
    $('#apply-unlock').textContent = applied ? 'Применено' : 'Примерить';
    $<HTMLButtonElement>('#apply-unlock').disabled = !unlockChoice || applied || saving || serviceBusy;
    $('#save-retry').hidden = !store.needsRecovery;
    if (rewardOffersEnabled) renderRewardOffers();
    if (PICTURE_PREVIEW || save.picture) renderPicture();
    if (TASKS_PREVIEW) renderTasks();
    if (dailyBonusEnabled) renderDailyBonus();
    if (productOfferEnabled) renderProductContext();
    renderHelperActions();
    syncTapGuide();
  }
  function showCountdown(element: HTMLElement, at: number | undefined, label: string) {
    if (at === undefined) {
      delete element.dataset.countdownAt; delete element.dataset.countdownLabel;
      if (element.getAttribute('role') === 'timer') element.removeAttribute('role');
      element.textContent = label; return;
    }
    element.dataset.countdownAt = String(at); element.dataset.countdownLabel = label;
    renderCountdown(element, Date.now());
  }
  function renderCountdown(element: HTMLElement, now: number) {
    const seconds = Math.max(0, Math.ceil((Number(element.dataset.countdownAt) - now) / 1000));
    const digits = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(n => String(n).padStart(2, '0')).join(':');
    const value = seconds >= 86400 ? `${Math.floor(seconds / 86400)} д. ${Math.floor(seconds / 3600) % 24} ч.` : digits;
    const label = element.dataset.countdownLabel ?? '';
    let time = element.querySelector('time');
    if (!time || element.firstChild?.textContent !== label + ' ') {
      time = document.createElement('time');
      element.replaceChildren(document.createTextNode(label + ' '), time);
      element.setAttribute('role', 'timer');
    }
    if (time.textContent !== value) time.textContent = value;
  }
  function resetText(at: number | undefined) {
    if (at === undefined) return '';
    return new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(at);
  }
  function bonusStatusText() {
    const state = dailyBonusState(save, Date.now());
    if (state.phase === 'ready') return 'Забрать приз';
    if (state.phase === 'playing') return 'Продолжить · открыто ' + state.revealedCount + '/12';
    if (state.phase === 'claimed') return casual ? 'Получено' : 'Получено · следующий ' + resetText(state.nextResetAt);
    if (state.phase === 'future') return casual ? 'Бонус пока закрыт' : 'Доступно ' + resetText(state.availableAt);
    if (state.phase === 'locked') return 'Откроется на уровне 2';
    if (state.phase === 'unavailable') return 'Проверьте дату устройства';
    return 'Доступен';
  }
  // Presentation forwards to the existing guarded action; never owns charges/quotes.
  function renderHelperActions() {
    const here = screen === 'game';
    const blocked = Boolean(!ready || saving || serviceBusy || store.needsRecovery || runtime.activity.getBlockReasons().some(reason => !['modal', 'screen'].includes(reason)));
    $('#helper-play').hidden = here || Boolean(helperResource);
    for (const kind of ['hint', 'undo', 'joker'] as const) {
      const dock = $<HTMLButtonElement>('#' + kind), use = $<HTMLButtonElement>('#helper-use-' + kind);
      const hasCharge = kind === 'hint' ? availableHintCharges(save) > 0 || freeHintDemo(save, deal) || Boolean(repeatHint())
        : kind === 'undo' ? save.profile.undos > 0 || freeUndoPractice(save, deal)
          : save.profile.jokers > 0 || freeJokerPractice(save, deal);
      use.disabled = !here || blocked || dock.disabled || !hasCharge;
      const why = !here ? 'Откройте партию, чтобы применить.' : blocked ? 'Дождитесь текущего действия.'
        : kind === 'joker' && save.attempt.jokerUsed ? 'Уже применён. Оставшийся запас — для следующей партии.'
        : kind === 'undo' && !save.attempt.undo.length ? 'Появится после первого хода.'
        : dock.disabled ? save.attempt.board.phase === 'won' ? 'Партия завершена.' : 'Сначала завершите действие на поле.'
        : !hasCharge ? kind === 'hint' && save.profile.hints > 0 ? 'Заряд ожидает применения в другой партии.' : 'Пополните запас ниже.'
        : kind === 'hint' && repeatHint() ? 'Повтор показанного хода — бесплатно.' : kind === 'joker' ? 'После нажатия укажите столбец на поле.' : '';
      $('#helper-state-' + kind).textContent = why;
      use.textContent = kind === 'hint' ? repeatHint() ? 'Повторить подсказку' : 'Показать ход' : kind === 'undo' ? 'Отменить ход' : 'Выбрать столбец';
      if (!use.querySelector('img')) use.prepend(casualIcon(kind));
    }
    const shuffle = $<HTMLButtonElement>('#helper-use-shuffle'), dock = $<HTMLButtonElement>('#proof-shuffle');
    shuffle.disabled = Boolean(!here || blocked || dock.hidden || dock.disabled);
    const count = save.dailyTasks?.inventory.shuffles ?? 0;
    shuffle.replaceChildren(casualIcon('shuffle'), document.createTextNode('Перемешать · ' + count));
    $('#helper-state-shuffle').textContent = !here ? 'Применяется в открытой партии.' : !shuffle.disabled ? 'Сменит порядок скрытых карт; открытые останутся на местах.'
      : save.attempt.shuffleUsed ? 'Уже применено в этой партии.' : !count ? 'Заряд можно получить в наградах.' : 'Заряд сохранён для поля со скрытыми картами.';
    for(const selector of ['#restore-stock','#unlimited-preview','#random-joker-open']) {
      const button = $<HTMLButtonElement>(selector);
      button.disabled ||= !here && (selector !== '#random-joker-open' || randomJokerCount(save) > 0);
    }
    const words = $<HTMLButtonElement>('#helper-use-words');
    words.disabled = !here || blocked || save.attempt.board.phase !== 'playing';
    const journal = casualIcon('book');
    // Preserve the intrinsic icon box of the original helper when the casual CSS is inactive.
    journal.width = journal.height = 176;
    words.replaceChildren(journal, document.createTextNode('Рассмотреть слова · бесплатно'));
    for (const kind of ['foundation', 'tableau'] as const) {
      const offer = $<HTMLButtonElement>('#bonus-' + kind), button = $<HTMLButtonElement>('#helper-use-' + kind);
      const state = bonusSlotState(save, deal, kind), credits = bonusSlotCreditCount(save, kind);
      button.hidden = false;
      button.disabled = !here || blocked || !state.eligible || offer.disabled;
      button.textContent = (kind === 'foundation' ? 'Верхний слот' : 'Доп. столбец') + ' · ' + (!here ? 'Откройте партию' : state.reason) + (credits ? ` · запас ${credits} для подходящей раздачи` : '');
    }
  }
  function renderHelperInventory() {
    const visible = unlockedLevel(save) >= 2;
    $('#helper-inventory').hidden = !visible || Boolean(helperFocus || helperResource);
    if (!visible) return;
    const playing = save.attempt.board.phase === 'playing';
    const rows = [
      { icon: 'hint', name: 'Подсказки', count: save.profile.hints, source: 'Награды и монеты',
        usable: playing && helperUnlocked(save, 'hint', deal) && (availableHintCharges(save)>0 || Boolean(repeatHint())),
        condition: save.profile.hints>0 && availableHintCharges(save)===0 ? 'Ожидает применения в другой партии'
          : repeatHint() ? 'Примените показанный ход'
          : helperUnlocked(save, 'hint', deal) ? 'Показывают ход на поле' : `С уровня ${helperUnlockLevel('hint', deal)}` },
      { icon: 'undo', name: 'Отмены', count: save.profile.undos, source: 'Награды и монеты', usable: save.attempt.board.phase !== 'won' && helperUnlocked(save, 'undo', deal) && Boolean(save.attempt.undo.length),
        condition: !helperUnlocked(save, 'undo', deal) ? `С уровня ${helperUnlockLevel('undo', deal)}` : 'После первого хода' },
      { icon: 'joker', name: 'Ручные Джокеры', count: save.profile.jokers, source: 'Награды и монеты', usable: playing && helperUnlocked(save, 'joker', deal) && !save.attempt.jokerUsed,
        condition: helperUnlocked(save, 'joker', deal) ? 'Один на раздачу' : `С уровня ${helperUnlockLevel('joker', deal)}` },
      { icon: 'book', name: 'Объяснения', count: definitionCount(save), source: 'Бонус дня и задания', usable: playing,
        condition: 'Через кнопку «Слова»' },
      { icon: 'shuffle', name: 'Перемешать', count: save.dailyTasks?.inventory.shuffles ?? 0, source: 'Награды', usable: playing && canShuffle(save, deal),
        condition: CAMPAIGN_CORE_STAGE1 ? 'Когда на доске можно перемешать скрытые карты' : 'Уровни ' + SHUFFLE_LEVELS.join(', ') },
      { icon: 'joker', name: 'Случайные Джокеры', count: randomJokerCount(save), source: 'Монеты за отдельный заряд', usable: playing && canRequestRandomJoker(),
        condition: CAMPAIGN_CORE_STAGE1 ? 'Один на подходящую раздачу кампании' : 'На уровне 16, один на раздачу' },
    ] as const;
    function renderRows(group: string, list: string, usable: boolean) {
      const entries = rows.filter(row => (row.usable && row.count > 0) === usable);
      $(group).hidden = !entries.length;
      $(list).replaceChildren(...entries.map(({ icon, name, count, source, condition }) => {
        const row = document.createElement('div'), title = document.createElement('dt');
        const detail = document.createElement('dd'), quantity = document.createElement('span');
        title.textContent = name; quantity.textContent = String(count); title.append(quantity);
        if (casual) {
          const label = document.createElement('b');
          label.textContent = name;
          title.replaceChildren(casualIcon(icon), quantity, label);
          detail.textContent = condition;
        } else detail.textContent = condition + ' · ' + source;
        row.append(title, detail); return row;
      }));
    }
    renderRows('#helper-inventory-now', '#helper-inventory-list', true);
    renderRows('#helper-inventory-future', '#helper-inventory-later', false);
    const count = save.dailyTasks?.inventory.shuffles ?? 0, shuffleNote = $('#shuffle-stock-note');
    shuffleNote.hidden = !count && (CAMPAIGN_CORE_STAGE1 ? !dailyTasksAvailable(save) : unlockedLevel(save) < SHUFFLE_LEVELS[0]);
    shuffleNote.textContent = CAMPAIGN_CORE_STAGE1
      ? count ? `В запасе ${count}. ${canShuffle(save, deal) ? 'Перемешать можно на этой доске.' : 'Заряды сохранены для подходящего поля.'}`
        : hasFutureShuffleUse(save) ? 'Заряд может выпасть в бонусе дня.' : ''
      : count ? 'В запасе ' + count + ' перемешиваний. ' +
      (canShuffle(save, deal) ? 'Кнопка «Перемешать» доступна на доске.' : hasFutureShuffleUse(save)
        ? 'Применяются на уровнях ' + SHUFFLE_LEVELS.join(', ') + '.' : 'Можно использовать при повторной игре на уровнях ' + SHUFFLE_LEVELS.join(', ') + '.')
      : 'Перемешивания закончились. ' + (hasFutureShuffleUse(save) ? 'Новый заряд может выпасть в бонусе дня.' : 'Поддерживаемые уровни уже пройдены.');
  }
  function renderProductContext() {
    const pending = save.productOffers?.reservation;
    const context = pending?.attemptId === save.attempt.id ? pending : undefined;
    const helpersText = $('#product-offer-helpers'), resultText = $('#product-offer-result');
    const forHelpers = !save.attempt.daily && Boolean(helperResource || context && context.surface !== 'result');
    const resource = helperResource ?? context?.resource;
    const forResult = Boolean(context?.surface === 'result' && save.attempt.board.phase !== 'playing');
    helpersText.hidden = !forHelpers;
    resultText.hidden = !forResult;
    const bonus = dailyBonusState(save, Date.now());
    $('#context-bonus-open').hidden = !forHelpers || !dailyBonusEnabled || !bonus.canOpen;
    $('#context-bonus-open').textContent = bonus.phase === 'ready' ? 'Забрать приз бонуса дня' : bonus.phase === 'playing' ? 'Продолжить бонус дня' : 'Открыть бонус дня';
    if (forHelpers) {
      const now = Date.now();
      const bonusCopy = bonus.phase === 'ready' ? 'Сохранённый приз можно забрать в бонусе дня.'
        : bonus.phase === 'claimed' ? 'Бонус дня получен. Следующий — ' + resetText(bonus.nextResetAt) + '.'
        : bonus.phase === 'future' ? 'Бонус будет доступен ' + resetText(bonus.availableAt) + '.'
        : bonus.phase === 'playing' ? 'Можно продолжить бонус дня. Приз случайный.' : 'Приз бонуса дня случайный.';
      helpersText.textContent = resource === 'definition'
        ? 'Объяснения могут выпасть в бонусе дня; нужный приз не гарантирован. ' + bonusCopy
        : canClaimShopCoins(save, deal, now) ? 'Доступны бесплатные монеты.'
          : approvedOffers() && ads.status.rewarded && offerQuote(save, deal, 'shop-free-coins', now, integratedOffers)
            ? 'Можно пополнить монеты за видео.' : context?.eventId.startsWith('short-')
              ? 'Не хватает монет. ' + bonusCopy : 'Помощников можно пополнить за монеты или из наград. ' + bonusCopy;
    }
    if (forResult) {
      resultText.textContent = save.attempt.board.phase === 'won'
        ? (casual ? '' : 'Награду можно забрать без видео.') : (casual ? '' : 'Попробуйте отмену, доступное продолжение или начните заново.');
    }
  }
  function recordedVictoryReward() {
    const victory = save.attempt.victory;
    if (victory?.policy === M1_ID) return { base: victory.tierBase, bonus: victory.movesBonus,
      total: victory.tierBase + victory.movesBonus, difficulty: victory.tier };
    if (!victoryPolicy || save.attempt.daily || deal.campaignLevel === undefined || save.attempt.board.phase !== 'won') return;
    const difficulty = victoryDifficulty(deal);
    const grant = save.attempt.payout?.find(reward => reward.key === `win:${save.attempt.id}` && reward.reason === 'win');
    if (!grant) return;
    const quote = quoteVictoryReward(victoryPolicy, difficulty, save.attempt.board.movesLeft);
    if (quote.total === grant.coins) return { ...quote, difficulty };
  }
  let resultTransitionErrorAttempt: string | undefined;
  function outcome(collectionDeadline = Infinity) {
    if (save.attempt.board.phase === 'playing') return;
    // The final count gets its reading beat. A delayed frame may skip the
    // decorative tail, but it must never cancel a streak flight before contact.
    const holdingCategory = !reducedMotion() && scene?.holdingCollection && performance.now() < collectionDeadline;
    if (save.attempt.board.phase === 'won' && (holdingCategory || wallet?.settling || !reducedMotion() && performance.now() < victoryBeatUntil)) {
      outcomeTimer = setTimeout(() => outcome(collectionDeadline), 32); return;
    }
    if (save.attempt.board.phase === 'won' && freshFeelWin === save.attempt.id && !reducedMotion() &&
        demonstratedWin !== save.attempt.id && !runtime.activity.isBlocked()) {
      celebrateBoard(lastWinningAction);
      if (performance.now() < victoryBeatUntil) {
        outcomeTimer = setTimeout(() => outcome(collectionDeadline), 32);
        return;
      }
    }
    if (casual && !releaseAdCadence.interstitial.levelStart && freshEndAttempt === save.attempt.id &&
        screen === 'game' && !runtime.activity.isBlocked()) {
      freshEndAttempt = undefined;
      const attempt = save.attempt.id;
      void showTransitionAd(deal.campaignLevel, 'level-end').then(() => {
        if (alive && screen === 'game' && attempt === save.attempt.id) outcome(collectionDeadline);
      });
      return;
    }
    // A local result coin layer must join the dialog's top layer to stay visible.
    laretsVictory.finish();
    $('#result').dataset.won = String(save.attempt.board.phase === 'won');
    const won = save.attempt.board.phase === 'won';
    $('#result').toggleAttribute('data-larets', Boolean(collectionHome && won));
    if (!store.needsRecovery && resultTransitionErrorAttempt !== save.attempt.id) $('#result-continue-error').hidden = true;
    outcomeViewed = true;
    $('#result-title').textContent = won ? 'Всё сошлось!' : 'Ходы закончились';
    const daily = Boolean(save.attempt.daily), payout = save.attempt.payout;
    const freshResult = freshFeelWin === save.attempt.id;
    const stagedLaretsWin = Boolean(collectionHome && E4_M1 && won && freshResult && !reducedMotion() &&
      !document.hidden && !store.needsRecovery);
    if (collectionHome && won) {
      if (resultSheet.dataset.resultAttempt !== save.attempt.id) {
        const kind = integratedOffers ? selectedWinMultiplier(save, deal) : $<HTMLSelectElement>('#win-video-kind').value as WinOffer;
        const dual = !daily && (runtime.native || approvedOffers()) &&
          Boolean(kind && offerQuote(save, deal, kind, Date.now(), integratedOffers));
        resultSheet.dataset.resultAttempt = save.attempt.id;
        resultSheet.toggleAttribute('data-video-slot', dual);
      }
    } else {
      delete resultSheet.dataset.resultAttempt;
      resultSheet.removeAttribute('data-video-slot');
    }
    $('#result').dataset.rewardPhase = casual && !E4_M1 && won && freshResult ? 'claim' : 'claimed';
    $('#result-copy').textContent = won ? daily ? payout?.length ? 'Ежедневный уровень пройден. Награда уже на вашем счёте.' : 'Тренировка завершена. Награда за эту дату уже получена или её день закончился.' : (deal.campaignLevel === CAMPAIGN_LENGTH ? `Все ${CAMPAIGN_LENGTH} уровней пройдены.` : '') : '';
    if (casual && won) {
      $('#result-copy').textContent = daily ? payout?.length ? 'Ежедневная раздача пройдена' : 'Тренировка завершена'
        : deal.campaignLevel === CAMPAIGN_LENGTH ? 'Последняя раздача пройдена' : '';
      const emblem = $('.result-star img') as HTMLImageElement;
      emblem.src = collectionHome ? laretsOpen : 'art/generated/panels255-v1/chest.webp';
    } else if (casual) ($('.result-star img') as HTMLImageElement).src = 'art/cozy271/events/hourglass.webp';
    const goldenReward = won && payout?.find(reward => reward.reason === 'golden_cards');
    if (goldenReward) $('#result-copy').textContent = `За золотые карты начислено ${goldenReward.coins} монет.`;
    const cycleReward = payout?.find(r => r.reason === 'campaign_win_cycle');
    $('#result-bonus').hidden = !won || !cycleReward;
    $('#result-bonus-copy').textContent = cycleReward ? `Получено: +${cycleReward.coins} монет${cycleReward.hints ? ` и +${cycleReward.hints} подсказка` : ''}` : '';
    const cycle = save.meta!.winCycle, progress = $('#result-meta'), legacyCount = cycleReward ? 5 : cycle;
    const staged = won && !daily && !cycleReward && stagedStreak(save) && deal.campaignLevel && save.meta?.winStreak
      ? streakStatus(save) : undefined;
    const progressLabel = daily ? `Серия дней · ${currentDailyStreak(save, localDay())}`
      : staged ? staged.ready ? `Серия побед · наград готово ${staged.ready}` : `Серия побед · ${staged.progress}/${staged.goal}`
      : `Пять побед · ${legacyCount}/5`;
    progress.hidden = !won || !daily && (completedLevels(save) >= CAMPAIGN_LENGTH || !cycleReward && (!deal.campaignLevel || cycle === 0));
    progress.removeAttribute('aria-label');
    progress.textContent = daily ? `Серия дней · ${currentDailyStreak(save, localDay())}`
      : cycleReward ? 'Новый цикл · 0 / 5' : `Пять побед · ${cycle} / 5`;
    let pulseTarget = cycleReward ? $('#result-bonus') : progress;
    if (casual && won && cycleReward) {
      progress.hidden = false;
      $('#result-bonus').querySelector('strong')!.textContent = 'Подарок за 5 побед';
      $('#result-bonus-copy').replaceChildren(prizeToken({ kind: 'Coins', quantity: cycleReward.coins }));
      if (cycleReward.hints) $('#result-bonus-copy').append(prizeToken({ kind: 'MoveHint', quantity: cycleReward.hints }));
    }
    if (staged) {
      progress.hidden = false;
      progress.textContent = progressLabel;
      progress.setAttribute('aria-label', progressLabel);
    } else if (casual && !progress.hidden && !daily) {
      const stamps = winStamps(legacyCount);
      progress.replaceChildren(stamps, Object.assign(document.createElement('span'), { textContent: legacyCount + '/5' }));
      progress.setAttribute('aria-label', `Пять побед: ${legacyCount} из 5`);
      pulseTarget = cycleReward ? $('#result-bonus') : stamps;
      if (freshResult && legacyCount > 0) stamps.children.item(legacyCount - 1)?.classList.add('new');
    } else if (!progress.hidden && !daily && !cycleReward) {
      const pips = document.createElement('span');
      pips.className = 'result-cycle-pips';
      pips.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 5; i++) {
        const pip = document.createElement('i');
        pip.classList.toggle('lit', i < cycle);
        pips.append(pip);
      }
      pulseTarget = pips.children.item(cycle - 1) as HTMLElement;
      progress.append(pips);
    }
    $('#replay').hidden = casual && won;
    $('#replay').textContent = daily && won ? 'Сыграть как тренировку' : daily ? 'Ещё раз' : 'Тот же расклад';
    const earned = (payout ? payout.reduce((sum, r) => sum + r.coins, 0) : !daily ? BALANCE.winCoins + BALANCE.coinsPerRemainingMove * (save.attempt.board.movesLeft ?? 0) : 0);
    const displayedEarned = casual && !collectionHome ? Math.max(0, earned - (cycleReward?.coins ?? 0)) : earned;
    const puzzleControl = $('#larets-puzzles');
    const gain = won && !daily && save.events?.collections?.campaign?.lastWinAttempt === save.attempt.id;
    puzzleControl.hidden = !gain || !collectionVisible(save);
    puzzleControl.querySelector('strong')!.textContent = gain ? '+2' : '';
    $('#larets-progress').hidden = !collectionHome || !won;
    const resultDetails = $('#larets-details');
    resultDetails.textContent = progress.hidden ? 'Подробнее' : progressLabel + ' ›';
    if (!progress.hidden) resultDetails.prepend(casualIcon('gift'));
    const dailyPrize = freshResult && daily && payout?.find(reward => reward.reason === 'daily_streak_milestone');
    if (dailyPrize) {
      const seal = casualIcon('gift');
      seal.src = 'art/cozy271/events/seal.webp';
      resultDetails.replaceChildren(seal, document.createTextNode(dailyPrize.label + ' · +' + dailyPrize.coins +
        ' монет' + (dailyPrize.undos ? ' и отмена' : '')));
      if (!reducedMotion()) animateActionFeedback(resultDetails, 'daily-seal', [{ opacity: .72, transform: 'scale(.91)' }, { opacity: 1, transform: 'none' }], 430);
      runtime.play('cozy-seal', 'ui');
    }
    if (freshResult && !daily && streakJustFinished === save.attempt.id) {
      const trophy = casualIcon('gift');
      trophy.src = 'art/cozy271/events/trophy.webp';
      resultDetails.replaceChildren(trophy, document.createTextNode('Круг серии завершён'));
      streakJustFinished = undefined;
      if (!reducedMotion()) {
        animateActionFeedback(trophy, 'series-trophy', [{ transform: 'scale(.62)' }, { transform: 'scale(1.18)', offset: .52 }, { transform: 'none' }], 620);
      }
    }
    $('#result').dataset.resultLevel = deal.campaignLevel ? `Уровень ${deal.campaignLevel} пройден` : 'Ежедневная раздача';
    $('#result-total').textContent = `+${displayedEarned}`; $('#result-earnings').hidden = !won || earned === 0;
    const sourceReward = recordedVictoryReward();
    $('#result-source-breakdown').hidden = !sourceReward;
    if (sourceReward) {
      $('#result-source-base').textContent = `+${sourceReward.base}`;
      $('#result-source-moves').textContent = `+${sourceReward.bonus}`;
      const extras = earned - sourceReward.total;
      $('#result-source-extras').hidden = extras <= 0;
      $('#result-source-extra-amount').textContent = `+${extras}`;
    }
    unlockChoice = payout?.some(r => r.key === 'milestone:20') ? 'cardBack' : payout?.some(r => r.key === 'milestone:10') ? 'palette' : undefined;
    $('#unlock-reward').hidden = !won || !unlockChoice;
    $('#unlock-title').textContent = unlockChoice === 'palette' ? 'Открыт стол «Чернила»' : 'Открыта рубашка «Ромбы»';
    $('#unlock-preview').dataset.palette = unlockChoice === 'palette' ? 'ink' : save.settings.palette ?? 'green';
    $('#unlock-preview').dataset.back = unlockChoice === 'cardBack' ? 'diamonds' : save.settings.cardBack ?? 'classic';
    renderHud();
    $('#result-undo').hidden = won || Boolean(save.attempt.lostLife) || !save.attempt.undo.length;
    $('#result-undo').textContent = save.profile.undos ? 'Отменить последний ход' : 'Получить отмену';
    finishRewardClaim();
    nextLevelButton.hidden = !won;
    const next = nextCampaignDeal();
    const nextDifficulty = setDifficulty(nextLevelButton, next);
    const nextLabel = casual ? (daily || !next ? 'На главную' : collectionHome ? 'Следующий уровень' : 'Дальше') : daily ? 'На главную' : !next ? 'К уровням' :
      `${nextDifficulty ? nextDifficulty + ' уровень' : 'Уровень'} ${next.campaignLevel} →`;
    setNextLevelText(nextLabel);
    $('#result-home').hidden = casual && won || daily || deal.campaignLevel === CAMPAIGN_LENGTH;
    if (!holdingResult()) openDialog('#result', true);
    const newCurriculum = Boolean(collectionHome && won && !daily &&
      (deal.curriculum === CAMPAIGN_CURRICULUM || HITAPPS_FIXTURE_UI || acceptedGameplay267));
    const clearedBefore = freshResult && unlockVictory?.attempt === save.attempt.id ? unlockVictory.previousClears : undefined;
    const clears = completedLevels(save);
    curriculumVictory.render(newCurriculum ? clears : undefined, clearedBefore, newCurriculum && stagedLaretsWin);
    const newCozy = newCurriculum && save.platform?.completedCampaign.includes(campaignId(deal.campaignLevel ?? 0))
      ? cozyCosmetics.find(item => item.clears === clears && item.clears === deal.campaignLevel &&
        (clearedBefore === clears - 1 || resultSheet.dataset.cozyAttempt === save.attempt.id)) : undefined;
    const tryCozy = $<HTMLButtonElement>('#cozy-result-try');
    tryCozy.hidden = !newCozy;
    if (newCozy) {
      if (resultSheet.dataset.cozyAttempt !== save.attempt.id && !stagedLaretsWin) runtime.play('cozy-unlock', 'ui');
      resultSheet.dataset.cozyAttempt = save.attempt.id;
      tryCozy.dataset.cozy = newCozy.id;
      tryCozy.setAttribute('aria-label', 'Примерить «' + newCozy.title + '»');
    }
    const unlock = $('#result-unlock-track');
    unlock.hidden = true;
    if (casual && won && !daily && !newCurriculum) {
      const opened = freshResult && unlockVictory?.attempt === save.attempt.id ? unlockVictory : undefined;
      renderUnlockTrack(unlock, opened?.features.length ? opened.features : undefined, Boolean(opened?.features.length));
      if (opened && !reducedMotion()) {
        const fill = unlock.querySelector<HTMLElement>('.casual-track i');
        if (fill && opened.previous.goal > 0)
          animateActionFeedback(fill, 'feature-track', [{ width: opened.previous.progress / opened.previous.goal * 100 + '%' }, { width: fill.style.width }], 500);
        if (opened.features.length) animateActionFeedback(unlock, 'feature-open',
          [{ opacity: .65, transform: 'scale(.95)' }, { opacity: 1, transform: 'scale(1)' }], 340);
      }
    }
    if (pendingRewardProgress === save.attempt.id) {
      pendingRewardProgress = undefined;
      if (won && !collectionHome && (cycleReward || !progress.hidden)) animateRewardProgress(pulseTarget);
    }
    if (casual && won && freshResult && !reducedMotion() && !document.hidden) {
      if (!collectionHome) $('#result').setAttribute('data-chest-motion', '');
    }
    if (stagedLaretsWin) {
      const attempt = save.attempt.id;
      const balance = wallet?.stageVictory(displayedEarned);
      laretsVictory.play({
        amount: displayedEarned,
        puzzles: !puzzleControl.hidden,
        canRun: () => alive && save.attempt.id === attempt && !store.needsRecovery && !reducedMotion() &&
          runtime.activity.getBlockReasons().every(reason => reason === 'modal'),
        openSound: () => runtime.play('larets-latch', 'ui'),
        contactSound: () => { runtime.play('coins', 'ui'); runtime.pulse('coin-land'); },
        walletArrival: index => balance?.arrive(index / 2),
        finish: () => {
          balance?.finish(); curriculumVictory.finish();
          if (newCozy && resultSheet.open && !document.hidden && save.attempt.id === attempt) runtime.play('cozy-unlock', 'ui');
        },
      });
    } else if (won && (!casual || freshResult) && (!collectionHome || !E4_M1)) wallet?.reveal($('#result-total'), displayedEarned);
    if (freshFeelWin === save.attempt.id) {
      freshFeelWin = undefined;
      if (!E4_M1 && won && (casual ? earned > 0 : wallet?.pending && !reducedMotion())) {
        rewardClaim = { attemptId: save.attempt.id, nextLabel, flying: false };
        setNextLevelText('Забрать');
        return;
      }
    }
    if (casual && won) { $('#result').dataset.rewardPhase = 'claimed'; renderRewardOffers(); }
    if (won && collectionHome && E4_M1 && !stagedLaretsWin) wallet?.cancel();
    if (won && wallet?.pending && (!collectionHome || !E4_M1)) {
      $('#result').append($('#coin-layer'));
      const attemptId = save.attempt.id, presentation = coinPresentation;
      // Wait for the actual panel entrance, not a wall-clock guess: a transformed
      // dialog temporarily changes the fixed layer's coordinate system.
      const entrance = [...$('#result').getAnimations(), ...$('.chest-lid').getAnimations()];
      void Promise.allSettled(entrance.map(a => a.finished)).then(() => {
        if (alive && presentation === coinPresentation && save.attempt.id === attemptId && $<HTMLDialogElement>('#result').open && !runtime.activity.getBlockReasons().some(r => r !== 'modal')) coinBurst($('#result-total'));
      });
    }
  }
  let streakJustFinished: string | undefined;
  async function execute(cmd: Command) {
    if (!alive || saving || screen !== 'game' || (runtime.activity.isBlocked() && !(cmd.type === 'restart' && runtime.activity.getBlockReasons().every(reason => reason === 'recovery-time')))) return false;
    cancelPause('new-command');
    if (!allowsLesson(cmd)) {
      rejectedTotal++;
      trackProduct('move_rejected', { reason: 'lesson' });
      scene?.cancel();
      showGuidance();
      return false;
    }
    const before = save.attempt.board, metaBefore = save.meta, saveBefore = save;
    const ordinary = cmd.type === 'transfer' || cmd.type === 'draw' || cmd.type === 'recycle';
    const wasTeaching = casual && activelyTeaching(save, deal, currentLesson());
    const protectedAction = casual && teachingProtected(save, deal, wasTeaching);
    const firstSlot = casual && ordinary ? firstBonusOffer(save, deal) : undefined;
    const progressBefore = save.attempt.combo?.progress ?? save.attempt.streak.progress, movesBefore = before.movesLeft;
    const helper = cmd.type === 'hint' ? 'hints' : cmd.type === 'undo' ? 'undos' : undefined;
    const helperBefore = helper ? save.profile[helper] : 0;
    let result: Result | undefined;
    const commandEconomy: Operation = { source: cmd.type, method: 'earned', split: [] };
    let started = false, finished = false, coveredWaste = false, blockedLives = false;
    try {
      presentingCommand = true;
      await write((next, monthlyGrants, now) => {
        expireRecovery(next);
        if (LIVES_PREVIEW && !next.attempt.daily && deal.campaignLevel &&
            (cmd.type === 'restart' ? !mayStartCampaignAttempt(next, next.attempt, Date.now()) : Boolean(next.attempt.lostLife && next.attempt.board.phase === 'exhausted'))) {
          blockedLives = true; return;
        }
        const beforeBoard = next.attempt.board;
        result = dispatch(next, cmd, deal, localDay(), victoryPolicy);
        if ((STOREFRONT_PREVIEW || freeSeasonalTrack) && result.accepted && !result.next.attempt.daily &&
            (result.next.platform?.completedCampaign.length ?? 0) > (next.platform?.completedCampaign.length ?? 0)) {
          if (freeSeasonalTrack && !STOREFRONT_PREVIEW) monthlyGrants.push(...recordFreeCampaignClear(result.next, now).grants);
          else recordStoreClear(result.next, now);
        }
        if (LIVEOPS_PREVIEW && result.accepted) recordLiveOpsWin(next, result.next, deal, Date.now());
        if (deal.hitapps?.gold && result.accepted) recordSourceGoldRush(next, result.next, deal, now);
        if (PICTURE_PREVIEW && result.accepted && result.next.attempt.board.phase === 'won') {
          recordPictureWin(next, result.next, deal, Date.now());
        }
        if (result.accepted && (TASKS_PREVIEW || result.next.dailyTasks)) {
          syncRetention(result.next, now);
          if (result.next.dailyTasks) {
            if (TASKS_PREVIEW && dailyTasksAvailable(result.next)) scheduleTaskDay(result.next, now);
            for (const signal of acceptedTaskSignals(next, result, cmd, deal)) recordTaskSignal(result.next, now, signal);
          }
        }
        Object.assign(next, result.next);
        if (result.accepted) {
          if (notificationExperience && ordinary) recordMeaningfulPlay(next, now, notificationClock(), !Capacitor.isNativePlatform());
          if (notificationExperience && next.attempt.daily && beforeBoard.phase !== 'won' && next.attempt.board.phase === 'won')
            qualifyNotificationGuide(next, now);
          if (collectionHome && recordCollectionWin(store.state, next, deal)) {
            const migrated = !store.state.events?.collections?.campaign
              ? (next.events?.collections?.campaign?.legacy ?? 0) * 2 : 0;
            if (migrated) commandEconomy.split!.push({ resource: 'puzzles', source: 'collection_migration', delta: migrated, method: 'legacy' });
            commandEconomy.split!.push({ resource: 'puzzles', source: 'collection_first_clear', delta: 2 });
          }
          if (releaseProfile) recordReleaseLearning(next, beforeBoard, cmd, deal, result.events);
          if (cmd.type === 'transfer' || cmd.type === 'draw' || cmd.type === 'recycle') {
            recordLearning(next, beforeBoard, cmd, deal, result.events);
            if (firstSlot) markTutorial(next, 'intro:bonus-' + firstSlot);
            if (!seenTutorial(next, 'learn:covered-waste') && coversPlayableWaste(beforeBoard, cmd, deal)) {
              coveredWaste = true;
              markTutorial(next, 'learn:covered-waste');
            }
          }
          if (casual && cmd.type !== 'restart') recordTeachingAction(next, deal, wasTeaching, ordinary);
          const t = next.attempt.telemetry ??= { started: false, finished: false, activeMs: 0 };
          t.activeMs = cmd.type === 'restart' ? 0 : telemetry.activeMs();
          const counts = attemptCounts(next.attempt);
          if (cmd.type !== 'restart') counts.rejected = Math.max(counts.rejected, rejectedTotal);
          if (cmd.type === 'transfer') counts.transfers++;
          if (cmd.type === 'draw') counts.draws++;
          if (cmd.type === 'recycle') counts.recycles++;
          if (['transfer', 'draw', 'recycle'].includes(cmd.type) && !t.started) { t.started = true; started = true; }
          if (next.attempt.board.phase !== 'playing' && !t.finished) { t.finished = true; finished = true; }
          const id = next.attempt.id, daily = next.attempt.daily;
          const tx = `${id}:${store.state.revision + 1}`;
          if (started) {
            productCommit(next, 'level_start', {}, `level-start:${id}`);
            if (daily) productCommit(next, 'daily_start', {}, `daily-start:${id}`);
          }
          if (finished) {
            const won = next.attempt.board.phase === 'won', count = won ? ++counts.wins : ++counts.failures;
            const firstWin = won && Boolean(daily ? next.attempt.payout?.some(item => item.reason === 'daily_completion') :
              deal.campaignLevel !== undefined && !store.state.platform?.completedCampaign.includes(campaignId(deal.campaignLevel)));
            productCommit(next, won ? 'level_win' : 'level_fail', {
              ...attemptSummary(next.attempt, deal), reason: won ? (firstWin ? 'first_win' : 'replay') :
                next.attempt.board.movesLeft === 0 ? 'exhaustion' : 'terminal', ...(won && { firstWin }),
            }, `level-${won ? 'win' : 'fail'}:${id}:${count}`);
          }
          const used = cmd.type === 'undo' ? 'undo' : cmd.type === 'place-joker' ? 'joker' :
            result.events.some(event => event.type === 'hint' && event.reason !== 'offered') ? 'hint' : undefined;
          if (used) {
            counts.helpers++;
            const old = balances(store.state), updated = balances(next);
            const charged = updated.hints < old.hints || updated.undos < old.undos || updated.jokers < old.jokers;
            productCommit(next, 'helper_used', { helper: used, method: charged ? 'earned' : 'free' }, `helper:${tx}`);
          }
          if (deal.curriculum === CAMPAIGN_CURRICULUM && deal.campaignLevel !== undefined && deal.plannedReserve !== undefined &&
              settledFirstWin(store.state, next, deal)?.mode === 'campaign') {
            const oldDirector = next.campaignDirector ?? startCampaignDirector();
            const director = updateCampaignDirector(oldDirector, {
              level: deal.campaignLevel, firstClear: true, mode: 'campaign', tier: deal.difficultyTier ?? 'normal',
              guided: Boolean(deal.training || deal.curriculumLesson) || counts.partial,
              actualLosses: next.attempt.director?.previousLosses ?? 0,
              appliedContinue: Boolean(next.attempt.continued), appliedHelpers: counts.helpers,
              plannedReserve: deal.plannedReserve, remainingMoves: next.attempt.board.movesLeft ?? -1,
            });
            if (director !== oldDirector) next.campaignDirector = director;
          }
          if (daily && result.events.some(e => e.type === 'meta-reward' && e.reason === 'daily_completion'))
            productCommit(next, 'daily_completion', {}, `daily-win:${daily.dayId}`);
          if (finished) stageExperience(next);
          recordCommandEconomy(next, store.state, result, commandEconomy.split!, tx);
        } else if (result.next.attempt.combo?.progress === 0 && (store.state.attempt.combo?.progress ?? 0) > 0) {
          const combo = result.next.attempt.combo!;
          productCommit(next, 'combo_stage', { phase: 'reset', stage: combo.stage, count: 0, pending: combo.pending ?? 0 },
            `combo-reset:${next.attempt.id}:${store.state.revision + 1}`);
        }
      }, commandEconomy);
    } catch {
      message(store.needsRecovery ? 'Проверяем сохранение. Нажмите «Повторить сохранение».' : 'Не удалось сохранить ход. Попробуйте ещё раз.', true);
      scene?.cancel(); renderHud(); return false;
    } finally { presentingCommand = false; }
    if (blockedLives) { retryLifeRestart = true; blockedLifeLevel = undefined; openLives(); return false; }
    if (!result) return false;
    if (result.accepted) {
      if (finished && save.attempt.board.phase === 'won') {
        const id = save.attempt.id;
        void engagement.afterWin(() => alive && save.attempt.id === id && save.attempt.board.phase === 'won' && !saving &&
          !serviceBusy && !pauseOpportunity && !ads.showing && !store.needsRecovery &&
          runtime.activity.getBlockReasons().every(reason => reason === 'modal') &&
          !document.querySelector('dialog[open]:not(#result)'));
      }
      if (started) offerFact({ trigger: OfferTrigger.LevelStarted, key: 'start' });
      if (finished && deal.campaignLevel !== undefined && save.attempt.board.phase === 'won') {
        if (casual && completedLevels(save) > completedLevels(saveBefore))
          unlockVictory = { attempt: save.attempt.id, previousClears: completedLevels(saveBefore), features: unlockedBetween(saveBefore, save), previous: unlockTrack(saveBefore) };
        offerFact({ trigger: OfferTrigger.LevelCompleted, completedLevel: deal.campaignLevel, key: 'win' });
      } else if (finished && save.attempt.board.phase === 'exhausted') {
        offerFact({ trigger: OfferTrigger.LevelFailed, key: 'failure' });
      } else if (productOfferEnabled && (cmd.type === 'transfer' || cmd.type === 'draw' || cmd.type === 'recycle') &&
          !save.offerCampaigns?.accounts.some(account => account.accountId === 'local-c8-profile' &&
            account.events.some(item => item.id === `no-valid-moves:${save.attempt.id}`))) {
        const fact = noUsefulMoveFact(save, deal, board => E4_M1 ? progressAt(board) !== 'stuck' : hasTransfer.get(board) ?? canReachTransfer(board, deal));
        if (fact) offerFact(fact);
      }
      if (cmd.type === 'undo' && result.events[0]?.amount)
        message(`Возврат за колоду · +${result.events[0].amount} монет`);
      if (cmd.type === 'restart') announceDeal();
      const sourceReward = recordedVictoryReward();
      if (victoryPolicy && sourceReward && result.events.some(event => event.type === 'win')) {
        telemetry.track('azur_victory_qa', {
          policy: victoryPolicy.id, sourceBuild: victoryPolicy.sourceBuild, provenance: victoryPolicy.provenance,
          difficulty: sourceReward.difficulty, base: sourceReward.base, bonus: sourceReward.bonus, amount: sourceReward.total,
        });
      }
      if (cmd.type !== 'hint') activeHint = undefined;
      scene?.clearHint();
      const boardCommand = ['transfer', 'draw', 'recycle'].includes(cmd.type) ? cmd as BoardCommand : undefined;
      const major = result.events.find(e => e.type === 'win') ?? result.events.find(e => e.type === 'unlock') ?? result.events.find(e => e.type === 'complete') ?? result.events.find(e => e.type === 'key') ?? result.events.find(e => e.type === 'coins') ?? result.events[0];
      const coreCoins = result.events.filter(e => e.type === 'coins').reduce((n,e) => n + (e.amount ?? 0), 0);
      const freshWin = before.phase === 'playing' && save.attempt.board.phase === 'won' &&
        (casual || azurInteractionFeedback && !reducedMotion() && !save.attempt.daily && deal.campaignLevel !== undefined);
      if (freshWin) {
        freshFeelWin = save.attempt.id;
        lastWinningAction = boardCommand;
        const previousStages = saveBefore.meta?.winStreak?.earned ?? 0, stages = save.meta?.winStreak?.earned ?? 0;
        if (stages > previousStages && stages % 3 === 0) {
          streakJustFinished = save.attempt.id;
          markStreakFinale(stages);
        }
      }
      const movesBonus = freshWin && !casual
        ? sourceReward?.bonus ?? BALANCE.coinsPerRemainingMove * (save.attempt.board.movesLeft ?? 0)
        : 0;
      const hasCoinFlight = !(freshWin && casual) && (coreCoins > 0 || movesBonus > 0);
      const lost = save.attempt.board.phase === 'exhausted';
      // The save/grant is already durable. Only optional sound/haptics/coins
      // follow the visible contact and may be dropped when superseded.
      let presented = false;
      const present = () => {
        if (presented) return; presented = true;
        if (freshWin) celebrateBoard(boardCommand);
        if (lost) { runtime.play('loss'); runtime.pulse('loss'); }
        else if (major) {
          runtime.play(major.type === 'coins' ? 'transfer' : major.type);
          if (major.type === 'key' || major.type === 'unlock' || major.type === 'joker') runtime.pulse(major.type === 'key' ? 'coins' : major.type === 'unlock' ? 'complete' : 'hint');
          if (azurInteractionFeedback && major.type === 'draw') runtime.pulse('draw');
          if (['transfer', 'complete', 'coins', 'win', 'undo', 'hint'].includes(major.type)) runtime.pulse(major.type === 'coins' ? 'transfer' : major.type as 'transfer' | 'complete' | 'win' | 'undo' | 'hint');
        }
        // A first-clear receipt includes the last combo reward. Present that
        // commit once from the result, rather than two competing amounts.
        if (coreCoins && !(freshWin && casual)) coinBurst($('#streak-reward'), coreCoins);
        if (movesBonus) coinBurst($('#moves'), movesBonus);
      };
      scene?.sync(result.events, cmd.type === 'restart', boardCommand, boardCommand && major ? { kind: major.type, before, play: present } : undefined);
      if (cmd.type !== 'transfer') present();
      const comboBank = result.events.find(event => event.type === 'combo-bank')?.amount;
      if (comboBank && !freshWin) {
        runtime.play('cozy-combo');
        showPraise(`Комбо! +${comboBank} к победе`, true);
        if (!reducedMotion()) $('#streak').setAttribute('data-combo-flash', '');
      } else if (ordinary && progressBefore && save.attempt.combo?.progress === 0 && !reducedMotion()) {
        animateActionFeedback($('#streak'), 'combo-reset', [{ opacity: .45 }, { opacity: 1 }], 210);
      }
      const trigger = releaseAdCadence.coffee;
      const category = result.events.some(event => event.type === 'complete');
      const pauseTrigger = boardCommand && !(boardCommand.type === 'transfer' && boardCommand.scissors) && (category && trigger.triggerCategory ? 'category' :
        boardCommand.type === 'recycle' ? trigger.triggerRecycle && 'recycle' : trigger.triggerMove && boardCommand.type);
      const paused = casual && pauseTrigger ? offerPause(pauseTrigger, protectedAction) : false;
      if (casual && !paused && category && !save.attempt.daily && save.attempt.board.phase === 'playing' &&
          !protectedAction && releaseAdCadence.interstitial.theme && pauseFieldSettled())
        void showTransitionAd(deal.campaignLevel, 'theme');
      if (!casual && boardCommand && campaignAdsApproved() && (deal.campaignLevel ?? 0) >= 16) {
        if (adBreakAttempt !== save.attempt.id) { lastAdBreakReason = ''; adBreakRetryAt = 0; }
        adBreakAttempt = save.attempt.id;
        adBreakHold = performance.now() + AD_BREAK_IDLE_MS;
        scheduleAdBreak(AD_BREAK_IDLE_MS);
      }
      if (coveredWaste)
        message('Подходящая карта теперь под верхней картой сброса. Её можно вернуть на новом круге.');
      if (before.phase === 'playing' && save.attempt.board.phase === 'won' &&
          (save.meta!.winCycle !== metaBefore?.winCycle || save.meta!.cycles !== metaBefore?.cycles ||
           save.meta!.dailyStreak !== metaBefore?.dailyStreak)) pendingRewardProgress = save.attempt.id;
      if (save.attempt.board.phase !== 'playing') {
        if (before.phase === 'playing') freshEndAttempt = save.attempt.id;
        const delay = reducedMotion() ? 100 : save.attempt.board.phase === 'won' ? 0 : 465;
        const collectionDeadline = hasCoinFlight ? Infinity : performance.now() + 720;
        clearTimeout(outcomeTimer); outcomeTimer = setTimeout(() => outcome(collectionDeadline), delay);
      }
    } else {
      scene?.cancel(); scene?.reject(['transfer', 'draw', 'recycle'].includes(cmd.type) ? cmd as BoardCommand : undefined);
      const broken = progressBefore > 0 && (save.attempt.combo?.progress ?? save.attempt.streak.progress) === 0;
      runtime.play(broken ? 'streak-break' : 'invalid');
      runtime.pulse(azurInteractionFeedback && cmd.type === 'transfer' ? 'invalid-heavy' : broken ? 'streak-break' : 'invalid');
      if (broken) {
        for (const cell of [...$('#streak').children].slice(0, progressBefore)) {
          cell.getAnimations().forEach(animation => animation.cancel());
          const fade = { background: '#e7a999', borderColor: '#ffd0b4' };
          cell.animate(reducedMotion() ? [fade, {}] : [fade, { ...fade, transform: 'translateY(2px) scale(.83)' }, {}], { duration: 240 });
        }
      }
      const reason=ordinary?orderedDropMessage(before,deal,cmd as BoardCommand)??result.reason:result.reason;
      rejectedTotal++; trackProduct('move_rejected', { reason: 'invalid' }); message(reason ?? 'Сюда не подходит', true);
    }
    renderHud();
    if (result.accepted && !reducedMotion() && !runtime.activity.isBlocked()) {
      const moves = save.attempt.board.movesLeft;
      if (cmd.type === 'restart') clearActionFeedback();
      else if (moves !== null && movesBefore !== null && moves !== movesBefore) {
        animateActionFeedback($('#moves'), 'move-count', [
          { transform: `translateY(${moves < movesBefore ? 3 : -3}px)`, opacity: .74 },
          { transform: 'none', opacity: 1 },
        ], 145);
      }
      if (helper && save.profile[helper] < helperBefore) {
        animateActionFeedback($(`#${cmd.type} .helper-icon`), 'helper-spend', [
          { transform: 'none' }, { transform: 'scale(.9)', offset: .34 }, { transform: 'none' },
        ], 190);
      }
    }
    if (save.attempt.board.phase === 'playing') showGuidance(cmd.type !== 'hint');
    return result.accepted;
  }
  function restoreRewardedResult() {
    if (!rewardedResultAttempt) return false;
    if (screen !== 'game' || save.attempt.id !== rewardedResultAttempt || save.attempt.board.phase !== 'exhausted') {
      rewardedResultAttempt = undefined;
      return false;
    }
    if (runtime.activity.isBlocked()) return false;
    rewardedResultAttempt = undefined;
    outcome();
    return true;
  }
  function logTaskAction(next: Save, kind: TaskSignal['kind'], channel: TaskSignal['channel'], amount = 1,
    id = `game:${next.attempt.id}:${next.revision}:${kind}`) {
    const now = Date.now();
    syncRetention(next, now);
    if (!next.dailyTasks || !dailyTasksAvailable(next)) return;
    if (TASKS_PREVIEW) scheduleTaskDay(next, now);
    recordTaskSignal(next, now, { id, kind, channel, amount });
  }
  function logTaskContinue(next: Save, moved: boolean) {
    if (moved) logTaskAction(next, 'BuyExtraMoves', 'continue');
    return moved;
  }
  function buyTaskHelper(next: Save, helper: 'hint'|'undo'|'joker') {
    const bought = purchaseHelper(next, helper);
    if (bought) {
      logTaskAction(next, 'BuyBoosters', 'wallet');
      productCommit(next, 'helper_purchase', { helper, cost: BALANCE.helperPrices[helper] }, 'purchase:' + next.attempt.id + ':' + store.state.revision);
    }
    return bought;
  }
  let tasksEntering = false;
  function playPrizeFlight(from: DOMRect, target: HTMLElement, image: HTMLImageElement, landed?: () => void) {
    const owner = target.closest<HTMLDialogElement>('dialog[open]');
    const to = target.getBoundingClientRect();
    const viewport = owner?.getBoundingClientRect();
    const visible = viewport && to.width && to.height &&
      to.top >= viewport.top && to.bottom <= viewport.bottom && to.top >= 0 && to.bottom <= innerHeight &&
      (from.width || from.height);
    if (!casual || !owner || !target.isConnected || !visible || reducedMotion()) { landed?.(); return; }
    image.classList.add('casual-flight');
    image.style.left = (from.x + from.width / 2 - 14) + 'px';
    image.style.top = (from.y + from.height / 2 - 14) + 'px';
    owner.append(image);
    const dx = (to.x + to.width / 2) - (from.x + from.width / 2), dy = (to.y + to.height / 2) - (from.y + from.height / 2);
    animateActionFeedback(image, 'prize-flight', [
      { transform: 'scale(.72)', opacity: .6 },
      { transform: `translate(${dx * .34}px,${dy * .25 - 18}px) scale(1.24)`, opacity: 1, offset: .38 },
      { transform: `translate(${dx}px,${dy}px) scale(.75)`, opacity: .5 },
    ], 440);
    const complete = () => { image.remove(); landed?.(); };
    void actionFeedback.get(image)?.finished.then(() => { complete(); if (owner.open) animateRewardProgress(target); }, complete);
  }
  function rewardBalances(state: Save) {
    return {
      Coins: state.profile.coins, MoveHint: state.profile.hints, Undo: state.profile.undos, Joker: state.profile.jokers,
      Definition: state.dailyTasks?.inventory.definitions ?? 0, Shuffle: state.dailyTasks?.inventory.shuffles ?? 0,
    };
  }
  function presentRewardDeltas(selector: string, from: DOMRect, before: Save) {
    if (!casual) return;
    const owner = $<HTMLDialogElement>(selector);
    if (!owner.open) return;
    const counters = owner.querySelector<HTMLElement>('.reward-counts');
    if (!counters) return;
    const previous = rewardBalances(before), current = rewardBalances(save);
    let changed = false;
    for (const [kind, total] of Object.entries(current)) {
      const delta = total - previous[kind as keyof typeof previous];
      if (delta <= 0) continue;
      changed = true;
      const counter = document.createElement('span');
      counter.dataset.rewardCounter = kind;
      counter.setAttribute('aria-label', prizeLabel({ kind, quantity: total }) + ', получено ' + delta);
      const count = document.createElement('strong');
      count.textContent = total.toLocaleString('ru-RU');
      counter.append(prizeIcon(kind), count);
      const existing = counters.querySelector(`[data-reward-counter="${kind}"]`);
      if (existing) existing.replaceWith(counter); else counters.append(counter);
      if (!reducedMotion()) {
        count.textContent = (total - delta).toLocaleString('ru-RU');
        playPrizeFlight(from, counter, prizeIcon(kind), () => { count.textContent = total.toLocaleString('ru-RU'); });
      }
    }
    if (changed) { runtime.play('coins', 'ui'); runtime.pulse('complete'); }
  }
  function layoutTaskWeek() {
    const weekly = $('#weekly-main');
    if (!weekly.hasAttribute('data-week-inline')) return;
    const freeHeight = document.documentElement.getBoundingClientRect().height - $('#banner-slot').getBoundingClientRect().height;
    const list = $('#daily-tasks-list');
    if (freeHeight <= 540) {
      if (weekly.previousElementSibling !== list) list.after(weekly);
    } else if (weekly.parentElement?.firstElementChild !== weekly) weekly.parentElement?.prepend(weekly);
  }

  function renderTasks() {
    const now = Date.now(), state = taskRewardState(save, now), busy = saving || serviceBusy || store.needsRecovery;
    $('#daily-tasks-open').hidden = !TASKS_PREVIEW || (releaseTasks || sourceDailyTasks) && !dailyTasksAvailable(save);
    $('#daily-tasks-open').dataset.rewardReady = String(state.readyCount > 0);
    $('#daily-tasks-open').dataset.taskClaims = state.readyCount > 9 ? '9+' : String(state.readyCount);
    $('#daily-tasks-home-status').textContent = state.readyCount ? 'Забрать награды · ' + state.readyCount
      : state.clock === 'future' ? 'Задания пока закрыты'
        : state.todayTotal ? 'Выполнено ' + state.todayCompleted + '/' + state.todayTotal : 'Задания дня';
    if (!$<HTMLDialogElement>('#daily-tasks-dialog').open) return;
    const taskNames: Record<string, string> = {
      DailyLogin: 'Зайти в игру', DrawCards: 'Взять карты из колоды', ExecuteMoves: 'Сделать ходы',
      CollectThemes: 'Собрать темы', CompleteLevels: 'Впервые пройти уровни', WinNoHints: 'Впервые пройти раздачу без подсказок',
      UseHints: 'Использовать подсказки', CollectDailyBonuses: 'Забрать бонус дня',
      UseDefinitions: 'Открыть объяснения', UseJokers: 'Применить Джокеры', UseRollbacks: 'Отменить ходы',
      UseShuffles: 'Перемешать колоду', EarnCoins: 'Заработать монеты', BuyExtraMoves: 'Продолжить игру',
      BuyBoosters: 'Пополнить помощников', MakePurchase: 'Покупка',
    };
    showCountdown($('#daily-tasks-day-status'), state.clock === 'future' ? state.availableAt : state.nextDayAt,
      state.clock === 'future' ? 'До открытия заданий' : 'До новых заданий');
    const firstClear = $('#daily-tasks-first-clear');
    firstClear.hidden = !state.today?.tasks.some(task => task.progress < task.target &&
      (task.kind === 'CompleteLevels' || task.kind === 'WinNoHints'));
    firstClear.textContent = firstClear.hidden ? ''
      : 'В заданиях на первое прохождение повторы не засчитываются. Условия действуют до обновления заданий.';
    const medals = $('#daily-tasks-medals'), week = state.week;
    showCountdown($('#cozy-task-week-clock'), state.nextWeekAt, 'До конца недели');
    $('#cozy-task-stamp').hidden = !state.today?.tasks.length || !state.today.tasks.every(task => task.claimed);
    const legacyWeek = !sourceDailyTasks && week?.catalog === 'azur-compiled-r1';
    const legacyNote = $('#daily-tasks-legacy-week');
    $('#daily-tasks-week-title').textContent = legacyWeek ? 'Неделя прежней версии' : 'Бонус недели';
    legacyNote.hidden = !legacyWeek;
    legacyNote.textContent = legacyWeek
      ? 'Здесь сохранены прежние пороги. С обычными заданиями этой недели часть наград может быть недоступна. Обычный недельный бонус начнётся ' + resetText(state.nextWeekAt) + '.'
      : '';
    const cap = Math.max(0, ...(week?.milestones.map(entry => entry.medals) ?? []));
    medals.textContent = week ? 'Медали недели · ' + (legacyWeek ? week.totalMedals : Math.min(week.totalMedals, cap) + '/' + cap)
      : 'Новая неделя — ' + resetText(state.nextWeekAt);
    if (casual && week) {
      const track = progressTrack(week.totalMedals, cap);
      if (tasksEntering) {
        const previous = taskProgressBaseline('week:' + week.startUtc + ':' + week.catalog, week.totalMedals);
        if (previous < week.totalMedals && cap > 0 && !reducedMotion()) {
          animateActionFeedback(track.firstElementChild as HTMLElement, 'weekly-progress',
            [{ width: Math.min(100, previous / cap * 100) + '%' }, { width: Math.min(100, week.totalMedals / cap * 100) + '%' }], 440);
        }
      }
      medals.setAttribute('aria-label', medals.textContent ?? '');
      const value = document.createElement('span'); value.textContent = legacyWeek ? String(week.totalMedals) : Math.min(week.totalMedals, cap) + '/' + cap;
      if (!collectionHome) value.append(track);
      medals.replaceChildren(casualIcon('medal'), value);
    }
    $('#daily-tasks-list').replaceChildren(...(state.today?.tasks ?? []).map(task => {
      const row = document.createElement('section'), label = document.createElement('strong'), button = document.createElement('button');
      const utc = state.today!.utc, weekStart = week!.startUtc, before = week!.totalMedals;
      row.dataset.task = task.id;
      label.textContent = (taskNames[task.kind] ?? task.kind) + ' · ' + task.progress + '/' + task.target;
      button.className = 'secondary';
      button.textContent = task.claimed ? 'Получено' : 'Получить · ' + [task.prize, ...(task.bonus ? [task.bonus] : [])].map(prizeLabel).join(' + ');
      button.disabled = busy || Boolean(task.claimed) || task.progress < task.target;
      const readyPrize = !task.claimed && task.progress >= task.target;
      if (casual) {
        row.className = 'task-card'; row.dataset.ready = String(readyPrize);
        if (!task.claimed) {
          button.setAttribute('aria-label', button.textContent ?? '');
          button.replaceChildren(prizeToken(task.prize));
          if (task.bonus) button.append(prizeToken(task.bonus));
          if (readyPrize) button.append(Object.assign(document.createElement('small'), { textContent: 'Забрать' }));
        }
      }
      button.addEventListener('click', async () => {
        if (saving || serviceBusy) return;
        try {
          const origin = button.getBoundingClientRect(), previousSave = save;
          if (!await write(next => claimTask(next, utc, task.id), economy('daily_task'))) return;
          const recorded = save.dailyTasks?.weeks.find(item => item.startUtc === weekStart);
          if (!$<HTMLDialogElement>('#daily-tasks-dialog').open) return;
          if (recorded && recorded.totalMedals > before) {
            if (casual) taskProgressBaseline('week:' + recorded.startUtc + ':' + recorded.catalog, recorded.totalMedals);
            playPrizeFlight(origin, medals, prizeIcon('Medals'), () => { if ($<HTMLDialogElement>('#daily-tasks-dialog').open) runtime.play('cozy-medal', 'ui'); });
          }
          presentRewardDeltas('#daily-tasks-dialog', origin, previousSave);
        } catch { message('Не удалось сохранить награду.', true); }
      });
      if (casual) {
        const progress = progressTrack(task.progress, task.target);
        const kindIcon = task.kind === 'DrawCards' ? 'draw' : task.kind === 'ExecuteMoves' ? 'dailyDeal' :
          task.kind === 'CollectThemes' ? 'link' : task.kind === 'EarnCoins' ? 'coin' :
          task.kind === 'UseHints' ? 'hint' : task.kind === 'UseRollbacks' ? 'undo' : 'task';
        const previous = tasksEntering || task.claimed
          ? taskProgressBaseline(utc + ':' + task.id + ':' + task.target, task.progress) : task.progress;
        if (tasksEntering && previous < task.progress && !reducedMotion()) {
          const fill = progress.firstElementChild as HTMLElement;
          animateActionFeedback(fill, 'task-progress', [{ width: previous / task.target * 100 + '%' }, { width: Math.min(100, task.progress / task.target * 100) + '%' }], 420);
        }
        const copy = document.createElement('span'); copy.append(label, progress);
        row.append(casualIcon(kindIcon), copy, button);
      } else row.append(label, button);
      return row;
    }));
    const inlineWeek = Boolean(collectionHome && !archiveGameplay267);
    const weekly = $<HTMLButtonElement>('#daily-tasks-weekly');
    weekly.hidden = !week || week.milestones.length !== 1;
    const single = week?.milestones.find(entry => entry.id === 'week');
    const weeklyClaimed = Boolean(week?.claimedMilestones.includes('week'));
    if (casual && !inlineWeek) {
      const heading = $('#daily-tasks-dialog .sheet-heading');
      const readyRow = $('#daily-tasks-ready');
      const ready = !weekly.hidden && Boolean(single && week && week.totalMedals >= single.medals && !weeklyClaimed);
      readyRow.hidden = !ready;
      if (ready) {
        if (!readyRow.contains(weekly)) readyRow.append(medals, weekly);
        if (readyRow.parentElement !== heading) heading.append(readyRow);
      } else if (readyRow.contains(weekly)) {
        $('#daily-tasks-week-title').after(medals);
        $('#daily-tasks-milestones').after(weekly);
      }
    }
    weekly.disabled = busy || !week || !single || week.totalMedals < single.medals || weeklyClaimed;
    const weekTimer = $('#daily-tasks-week-reset');
    weekTimer.hidden = !weeklyClaimed;
    showCountdown(weekTimer, weeklyClaimed ? state.nextWeekAt : undefined, 'До нового бонуса недели');
    weekly.textContent = weeklyClaimed ? 'Бонус недели получен'
      : single ? 'Получить бонус недели · ' + [single.prize, ...(single.bundle ?? [])].map(prizeLabel).join(' + ') : 'Бонус недели';
    const milestones = $('#daily-tasks-milestones');
    const multiWeek = Boolean(week && week.milestones.length > 1);
    const weeklyMain = $('#weekly-main'), taskBody = $('#daily-tasks-dialog .sheet-body');
    const chest = $<HTMLButtonElement>('#task-chest-open');
    const chestCount = Object.keys(save.dailyTasks?.inventory.weeklyChests ?? {}).length;
    chest.hidden = chestCount === 0;
    chest.disabled = busy;
    chest.textContent = chestCount > 1 ? `Открыть сундук · ${chestCount}` : 'Открыть сундук';
    weeklyMain.toggleAttribute('data-week-ladder', casual && multiWeek);
    weeklyMain.toggleAttribute('data-week-inline', inlineWeek);
    if (inlineWeek) {
      layoutTaskWeek();
      if (!weeklyMain.contains(medals)) $('#daily-tasks-week-title').parentElement!.after(medals);
    } else if (casual && multiWeek) {
      $('#daily-tasks-list').after(weeklyMain);
      if (!weeklyMain.contains(medals)) $('#daily-tasks-week-title').after(medals);
    } else if (taskBody.firstElementChild === weeklyMain) {
      $('#daily-tasks-list').after(weeklyMain);
    }
    milestones.replaceChildren(...(week && multiWeek ? week.milestones.map(entry => {
      const claim = document.createElement('button'); claim.type = 'button'; claim.className = 'secondary';
      const claimed = week.claimedMilestones.includes(entry.id);
      const ready = !claimed && week.totalMedals >= entry.medals;
      const rewards = [entry.prize, ...(entry.bundle ?? [])].map(prizeLabel).join(' + ') + (entry.chest ? ' + сундук' : '');
      const status = claimed ? 'Получено' : ready ? 'Забрать' : 'Закрыто';
      claim.dataset.weekClaim = claimed ? 'claimed' : ready ? 'ready' : 'locked';
      claim.toggleAttribute('data-chest', Boolean(entry.chest));
      claim.disabled = busy || !ready;
      if (casual && (week.catalog === M1_RETENTION.id || week.catalog === M2_WEEK_CATALOG)) {
        claim.setAttribute('aria-label', `${entry.medals} мед. · ${rewards} · ${status}`);
        const description = document.createElement('span');
        const threshold = document.createElement('strong'); threshold.textContent = entry.medals + ' мед.';
        const prize = document.createElement('small'); prize.textContent = rewards;
        description.append(threshold, prize);
        if (inlineWeek) {
          const art = prizeIcon(entry.chest ? 'RandomBoostersChest' : entry.prize.kind);
          if (entry.chest) art.src = laretsClosed;
          const amounts = document.createElement('span'); amounts.className = 'weektrack-rewards';
          for (const reward of [entry.prize, ...(entry.bundle ?? [])]) amounts.append(prizeToken(reward));
          threshold.textContent = String(entry.medals);
          const inlineStatus = ready ? 'За\u00adбрать' : status;
          claim.append(art, threshold, amounts, Object.assign(document.createElement('small'), { className: 'weektrack-status', textContent: inlineStatus }));
        } else claim.append(prizeIcon(entry.chest ? 'RandomBoostersChest' : entry.prize.kind), description,
          Object.assign(document.createElement('b'), { textContent: status }));
      } else claim.textContent = `${entry.medals} мед. · ${claimed ? 'Получено' : rewards}`;
      claim.addEventListener('click', () => {
        if (saving || serviceBusy) return;
        const origin = claim.getBoundingClientRect(), previousSave = save;
        void write(next => claimTaskMilestone(next, week.startUtc, entry.id), economy('weekly_milestone'))
          .then(granted => { if (granted) presentRewardDeltas('#daily-tasks-dialog', origin, previousSave); })
          .catch(() => message('Не удалось сохранить награду.', true));
      });
      return claim;
    }) : []));
    const weekDetails = $<HTMLDetailsElement>('#daily-tasks-week-details');
    weekDetails.hidden = !multiWeek;
    if (inlineWeek || week?.catalog !== M1_RETENTION.id && week?.catalog !== M2_WEEK_CATALOG) weekDetails.open = true;
    if (inlineWeek && week && multiWeek) {
      // R2 spaces the five subject rewards evenly, then interpolates between their real thresholds.
      const points = week.milestones.map(entry => entry.medals);
      const next = points.findIndex(value => value > week.totalMedals);
      const position = next < 0 ? 1 : next === 0 ? 0 :
        (next - 1 + (week.totalMedals - points[next - 1]) / (points[next] - points[next - 1])) / (points.length - 1);
      milestones.style.setProperty('--week-progress', `${100 * position}%`);
    }
    const readyMilestone = $<HTMLButtonElement>('#daily-tasks-ready-milestone');
    const firstReady = milestones.querySelector<HTMLButtonElement>('button[data-week-claim=ready]');
    readyMilestone.hidden = !firstReady;
    readyMilestone.disabled = busy;
    readyMilestone.textContent = firstReady ? 'Получить · ' + (firstReady.getAttribute('aria-label')?.split(' · ')[1] ?? firstReady.textContent) : '';
    if (casual && firstReady && week) {
      const entry = week.milestones.find(entry => !week.claimedMilestones.includes(entry.id) && week.totalMedals >= entry.medals);
      if (entry) {
        const label = document.createElement('span'); label.textContent = 'Забрать';
        readyMilestone.replaceChildren(label, prizeToken(entry.prize));
        readyMilestone.setAttribute('aria-label', 'Получить награду недели: ' + [entry.prize, ...(entry.bundle ?? [])].map(prizeLabel).join(' + ') + (entry.chest ? ' + сундук' : ''));
      }
    }
    readyMilestone.onclick = () => firstReady?.click();
    if (casual && multiWeek && !inlineWeek) {
      const readyRow = $('#daily-tasks-ready');
      readyRow.hidden = false;
      readyRow.replaceChildren(medals, readyMilestone);
    }
    if (collectionHome) {
      readyMilestone.hidden = true;
      const primary = $<HTMLButtonElement>('#daily-tasks-primary');
      const task = $('#daily-tasks-list').querySelector<HTMLButtonElement>('.task-card[data-ready=true] button');
      const target = !chest.hidden ? chest : firstReady ?? (!weekly.hidden && !weeklyClaimed && single && week && week.totalMedals >= single.medals ? weekly : task);
      primary.hidden = !target;
      primary.disabled = busy || Boolean(target?.disabled);
      primary.textContent = target === chest ? 'Открыть сундук' : target === task ? 'Забрать награду задания' : 'Забрать награду недели';
      primary.onclick = () => target?.click();
    }
    const archive = $<HTMLDetailsElement>('#daily-tasks-previous');
    archive.hidden = !state.previous.length;
    if (!state.previous.length) archive.open = false;
    $('#daily-tasks-archive-toggle').textContent = 'Архив наград · ' + state.previous.length;
    $('#daily-tasks-previous-list').replaceChildren(...state.previous.map(reward => {
      const row = document.createElement('section'), title = document.createElement('strong'), claim = document.createElement('button');
      row.dataset.rewardKey = reward.key;
      title.textContent = reward.kind === 'task' ? reward.utc + ' · ' + (taskNames[reward.task.kind] ?? reward.task.kind) : 'Неделя ' + reward.weekStart;
      claim.type = 'button'; claim.className = 'secondary'; claim.disabled = busy;
      claim.textContent = 'Получить · ' + reward.prizes.map(prizeLabel).join(' + ');
      claim.addEventListener('click', () => {
        if (saving || serviceBusy) return;
        const origin = claim.getBoundingClientRect(), previousSave = save;
        void write(next => reward.kind === 'task' ? claimTask(next, reward.utc, reward.id) : claimTaskMilestone(next, reward.weekStart, reward.id), economy(reward.kind === 'task' ? 'daily_task' : 'weekly_milestone'))
          .then(granted => { if (granted) presentRewardDeltas('#daily-tasks-dialog', origin, previousSave); })
          .catch(() => message('Не удалось сохранить награду.', true));
      });
      row.append(title, claim); return row;
    }));
  }
  const prizeNouns: Record<string, readonly [string, string, string]> = {
    Coins: ['монета', 'монеты', 'монет'], MoveHint: ['подсказка', 'подсказки', 'подсказок'],
    Undo: ['отмена', 'отмены', 'отмен'], Medals: ['мед.', 'мед.', 'мед.'],
    Joker: ['Джокер', 'Джокера', 'Джокеров'], Definition: ['объяснение', 'объяснения', 'объяснений'],
    Shuffle: ['перемешивание', 'перемешивания', 'перемешиваний'], CardBack: ['рубашка', 'рубашки', 'рубашек'],
    RandomBoostersChest: ['сундук', 'сундука', 'сундуков'],
  };
  const prizePlural = new Intl.PluralRules('ru');
  function prizeLabel(prize: { kind: string; quantity: number }) {
    const form = prizePlural.select(prize.quantity);
    return prize.quantity + ' ' + (prizeNouns[prize.kind]?.[form === 'one' ? 0 : form === 'few' ? 1 : 2] ?? '');
  }
  function bonusClaimMessage(prize: { kind: string; quantity: number }) {
    const helper = ({ MoveHint: 'hint', Undo: 'undo', Joker: 'joker' } as const)[prize.kind as 'MoveHint'|'Undo'|'Joker'];
    const locked = helper && !helperUnlocked(save, helper, deal);
    return 'Получено: ' + prizeLabel(prize) + (locked ? '. В запасе: ' + save.profile[{ hint: 'hints', undo: 'undos', joker: 'jokers' }[helper] as 'hints'|'undos'|'jokers'] + '. Откроется на уровне ' + helperUnlockLevel(helper, deal) + '.'
      : prize.kind === 'Coins' ? '. Монеты в кошельке.' : '. Заряд в запасе помощников.');
  }
  const bonusGrid = $('#daily-bonus-cards');
  function drawBonusLinks() {
    if (!collectionHome || !$<HTMLDialogElement>('#daily-bonus-dialog').open) return;
    const bounds = bonusGrid.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    bonusGrid.querySelector('.bonus-links')?.remove();
    const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    lines.setAttribute('class', 'bonus-links'); lines.setAttribute('aria-hidden', 'true');
    lines.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    const round = save.dailyBonus;
    if (!round) return;
    for (let column = 0; column < round.columns.length; column++) {
      if (round.won !== undefined && column !== round.won) continue;
      const cards = [...bonusGrid.querySelectorAll<HTMLElement>(`[data-bonus-column="${column}"]`)];
      if (cards.length < 2) continue;
      const points = cards.map(card => {
        const r = card.getBoundingClientRect();
        return { x: r.left + r.width / 2 - bounds.left, y: r.top + r.height / 2 - bounds.top };
      });
      const trail = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const d = points.map((p, index) => {
        if (!index) return `M${p.x} ${p.y}`;
        const previous = points[index - 1];
        return `Q${(p.x + previous.x) / 2} ${(p.y + previous.y) / 2 - 15} ${p.x} ${p.y}`;
      }).join(' ');
      trail.setAttribute('d', d); lines.append(trail);
    }
    if (lines.childElementCount) bonusGrid.append(lines);
  }
  if (collectionHome) new ResizeObserver(drawBonusLinks).observe(bonusGrid);
  function renderDailyBonus() {
    const state = dailyBonusState(save, Date.now());
    const entry = $('#daily-bonus-open');
    entry.hidden = !dailyBonusEnabled || state.phase === 'locked';
    entry.dataset.rewardReady = String(state.canClaim);
    $('#daily-bonus-home-status').textContent = bonusStatusText();
    if (!$<HTMLDialogElement>('#daily-bonus-dialog').open) return;

    const round = save.dailyBonus, counts = new Map<number, number>();
    for (const index of round?.revealed ?? []) {
      const column = round!.slots[index];
      counts.set(column, (counts.get(column) ?? 0) + 1);
    }
    const status = $('#daily-bonus-status'), best = Math.max(0, ...counts.values());
    $('#daily-bonus-dialog').dataset.phase = state.phase;
    status.textContent = state.phase === 'playing'
      ? (casual ? 'Найди три одинаковых приза' : 'Открывайте карточки, пока не соберёте три одинаковых приза.') + (!collectionHome && best ? ` · ${best}/3` : '')
      : state.phase === 'ready' && state.prize ? (collectionHome ? 'Три совпадения!' : '3/3 · Ваш приз — ' + prizeLabel(state.prize))
        : state.phase === 'expired' ? 'День закончился. Можно открыть новый бонус.'
          : state.canStartRound && round?.claimed ? 'Бонус получен. Доступен новый бонус дня.' : bonusStatusText();
    if (casual && (state.phase === 'claimed' || state.phase === 'future')) {
      showCountdown(status, state.phase === 'future' ? state.availableAt : state.nextResetAt, 'До бонуса дня');
    } else { delete status.dataset.countdownAt; delete status.dataset.countdownLabel; }
    const claim = $<HTMLButtonElement>('#daily-bonus-claim'), next = $<HTMLButtonElement>('#daily-bonus-new');
    const pending = saving || serviceBusy || store.needsRecovery;
    claim.hidden = !state.canClaim; claim.disabled = pending;
    next.hidden = !state.canStartRound; next.disabled = pending;
    const grid = bonusGrid, roundId = round?.roundId ?? '';
    grid.toggleAttribute('data-winner', round?.won !== undefined && !round.claimed);
    const beads = (filled: number) => Array.from({ length: 3 }, (_, index) => {
      const bead = document.createElement('i');
      bead.toggleAttribute('data-lit', index < filled);
      return bead;
    });
    const progress = $('#daily-bonus-progress');
    progress.hidden = !round || !collectionHome;
    progress.setAttribute('aria-label', `Совпадения: ${best} из 3`);
    progress.replaceChildren(...beads(best));
    const reward = $('#daily-bonus-reward');
    const earned = round?.won === undefined ? undefined : round.columns[round.won];
    reward.hidden = !collectionHome || !earned || !['ready', 'claimed'].includes(state.phase);
    if (earned && !reward.hidden) {
      const title = document.createElement('strong'); title.textContent = prizeLabel(earned);
      const label = document.createElement('small'); label.textContent = round?.claimed ? 'Подарок получен' : 'Ваш подарок';
      const copy = document.createElement('span'); copy.append(label, title);
      reward.replaceChildren(prizeIcon(earned.kind), copy);
    }
    $('#daily-bonus-combinations').replaceChildren(...(round?.columns ?? []).map((reward, index) => {
      const marker = document.createElement('span');
      const known = counts.get(index) ?? 0;
      marker.toggleAttribute('data-matched', known >= 2);
      const line = document.createElement('span'); line.className = 'cozy-beads';
      line.append(...beads(known));
      marker.setAttribute('aria-label', (known ? prizeLabel(reward) : `Комбинация ${index + 1}`) + `, ${known} из трёх`);
      marker.append(known ? prizeToken(reward) : casualIcon('gift'), collectionHome ? line : document.createTextNode(known + '/3'));
      return marker;
    }));
    if (grid.dataset.roundId !== roundId) {
      grid.dataset.roundId = roundId;
      $('#daily-bonus-error').hidden = true;
      grid.replaceChildren(...(round?.slots ?? []).map((_, index) => {
        const button = document.createElement('button');
        button.type = 'button'; button.className = 'daily-bonus-card'; button.dataset.revealed = 'false';
        button.addEventListener('click', async () => {
          if (saving || serviceBusy || store.needsRecovery || button.disabled) return;
          const error = $('#daily-bonus-error');
          error.hidden = true;
          try {
            const accepted = await write(next => revealDailyBonusCard(next, roundId, index, Date.now()));
            if (!accepted || !button.isConnected || !$<HTMLDialogElement>('#daily-bonus-dialog').open) return;
            const matched = save.dailyBonus?.won !== undefined;
            runtime.play(matched ? 'cozy-combo' : 'flip', 'ui');
            if (matched) runtime.pulse('complete');
            if (!reducedMotion()) {
              animateActionFeedback(button, 'bonus-flip', [{ transform: 'scaleX(.14)' }, { transform: 'scaleX(1.06)', offset: .76 }, { transform: 'none' }], 230);
              const linked = [...grid.querySelectorAll<HTMLElement>('[data-matched=true]')];
              if (!collectionHome && !matched && linked.length === 2 && linked.includes(button)) {
                const [a, b] = linked.map(card => card.getBoundingClientRect());
                const parent = grid.getBoundingClientRect();
                const dx = b.x + b.width / 2 - a.x - a.width / 2, dy = b.y + b.height / 2 - a.y - a.height / 2;
                const ribbon = Object.assign(document.createElement('span'), { className: 'cozy-bonus-link' });
                ribbon.setAttribute('aria-hidden', 'true');
                Object.assign(ribbon.style, { left: a.x + a.width / 2 - parent.x + 'px', top: a.y + a.height / 2 - parent.y + 'px',
                  width: Math.hypot(dx, dy) + 'px', rotate: Math.atan2(dy, dx) + 'rad' });
                grid.append(ribbon);
                const draw = ribbon.animate([{ scale: '0 1', opacity: .9 }, { scale: '1 1', opacity: 1, offset: .73 }, { scale: '1 1', opacity: 0 }],
                  { duration: 410, easing: 'ease-out' });
                void draw.finished.then(() => ribbon.remove(), () => ribbon.remove());
              }
              if (matched) {
                animateActionFeedback(grid, 'bonus-match', [{ filter: 'brightness(1)' }, { filter: 'brightness(1.15)', offset: .45 }, { filter: 'brightness(1)' }], 450);
                if (!reward.hidden) animateActionFeedback(reward, 'bonus-reward', [{ opacity: .3, scale: '.9' }, { opacity: 1, scale: '1.06', offset: .65 }, { opacity: 1, scale: '1' }], 380);
              }
            }
            if (matched) claim.focus({ preventScroll: true });
            else if (document.activeElement === button || document.activeElement === document.body) {
              grid.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
            }
          } catch {
            error.textContent = 'Не удалось сохранить открытие карты. Повторите попытку.';
            error.hidden = false;
          }
        });
        return button;
      }));
      if (!round?.revealed.length && state.canReveal && !reducedMotion()) {
        [...grid.children].forEach((child, index) => child.animate(
          [{ opacity: 0, transform: 'translateY(-18px) rotate(-5deg)' }, { opacity: 1, transform: 'none' }],
          { duration: 160, delay: index * 21, fill: 'backwards', easing: 'ease-out' }));
      }
    }
    for (const [index, child] of [...grid.querySelectorAll<HTMLButtonElement>('.daily-bonus-card')].entries()) {
      const button = child as HTMLButtonElement, column = round!.slots[index];
      const revealed = round!.revealed.includes(index);
      const label = revealed ? prizeLabel(round!.columns[column]) : 'Открыть карту ' + (index + 1);
      button.disabled = revealed || !state.canReveal;
      button.setAttribute('aria-disabled', String(button.disabled || pending));
      button.setAttribute('aria-label', revealed ? label + ` · ${counts.get(column)}/3` : label);
      button.dataset.revealed = String(revealed);
      if (revealed) button.dataset.bonusColumn = String(column);
      else delete button.dataset.bonusColumn;
      button.dataset.matched = String(revealed && (counts.get(column) ?? 0) > 1);
      button.dataset.won = String(revealed && column === round!.won);
      if (revealed) {
        const title = document.createElement('strong'), progress = document.createElement('small');
        title.textContent = label; progress.textContent = `${counts.get(column)}/3`;
        if (casual) button.replaceChildren(prizeToken(round!.columns[column]), progress);
        else button.replaceChildren(title, progress);
      }
    }
    if (collectionHome) drawBonusLinks();
  }

  const showPicture = () => PICTURE_PREVIEW || Boolean(save.picture);
  function renderPicture() {
    const picture = save.picture, tokens = pictureTokens(save), parts = picture?.parts ?? [];
    const gallery = Boolean(picture?.gallery), complete = parts.length === PICTURE_PRICES.length;
    const home = $('#picture-home'), result = $('#picture-result');
    home.hidden = !showPicture();
    home.textContent = parts.length ? `Альбом · ${parts.length}/${PICTURE_PRICES.length}` : 'Альбом';
    if (casual) home.prepend(casualIcon('album'));
    result.hidden = !showPicture() || save.attempt.board.phase !== 'won' || Boolean(save.attempt.daily);
    result.textContent = picture?.lastWinAttempt === save.attempt.id ? 'Альбом · +2 жетона и 3 монеты' : 'Альбом';
    if (!$<HTMLDialogElement>('#picture-dialog').open) return;
    $('#picture-title').textContent = PICTURE_TITLE;
    $('#picture-status').textContent = gallery ? 'Иллюстрация сохранена в альбоме.' : `Жетоны · ${tokens}  •  Открыто ${parts.length} из ${PICTURE_PRICES.length}`;
    $('#picture-prize').textContent = gallery ? '' : PICTURE_PREVIEW && !pictureClosed(save, Date.now())
      ? 'За первую победу на каждом уровне — 2 жетона и 3 монеты.'
      : 'Открывайте фрагменты за сохранённые жетоны. Соберите все части, чтобы забрать иллюстрацию.';
    const claim = $<HTMLButtonElement>('#picture-claim');
    claim.hidden = !complete || gallery;
    claim.disabled = saving || serviceBusy;
    for (const button of document.querySelectorAll<HTMLButtonElement>('#picture-grid button')) {
      const part = Number(button.dataset.part);
      const open = parts.includes(part);
      button.toggleAttribute('data-open', open);
      button.setAttribute('aria-label', open ? `Фрагмент ${part + 1} открыт` : `Открыть фрагмент ${part + 1} за ${PICTURE_PRICES[part]} жетона`);
      button.textContent = open ? '' : `${PICTURE_PRICES[part]} жет.`;
      button.disabled = open || saving || serviceBusy || tokens < PICTURE_PRICES[part];
    }
  }
  async function showPictureDialog() {
    if (!showPicture() || saving || serviceBusy) return;
    pictureReturnToResult = $<HTMLDialogElement>('#result').open;
    try {
      await write(next => {
        const now = Date.now();
        if (PICTURE_PREVIEW && !next.picture) openPictureEvent(next, now);
        else observePictureClock(next, now);
      });
      if (!save.picture || !alive) return;
      openDialog('#picture-dialog');
      renderPicture();
    } catch { message('Не удалось открыть альбом. Попробуйте ещё раз.', true); }
  }
  function renderRewardOffers() {
    const now = Date.now(), sdkAvailable = approvedOffers() && ads.status.rewarded;
    const available = screen === 'game' && sdkAvailable;
    const busy = saving || serviceBusy || store.needsRecovery;
    const select = $<HTMLSelectElement>('#win-video-kind');
    select.hidden = integratedOffers;
    const kind = integratedOffers ? selectedWinMultiplier(save, deal) : select.value as WinOffer;
    const quote = kind ? offerQuote(save, deal, kind, now, integratedOffers) : undefined;
    $('#win-video-offers').hidden = !available || !quote || (!E4_M1 && casual && ($('#result').dataset.rewardPhase !== 'claimed' || rewardClaim?.flying === true));
    $('#win-video-label').hidden = E4_M1;
    const win = $<HTMLButtonElement>('#win-video-claim');
    win.textContent = quote && kind ? 'Получить ещё ' + quote.amount + ' монет' : '';
    if (E4_M1 && quote && kind) {
      const total = (save.attempt.payout ?? []).reduce((sum, grant) => sum + grant.coins, 0) + quote.amount;
      const factor = kind === 'win-fivefold' ? 5 : 3;
      win.replaceChildren(document.createTextNode(`Видео · ${total} монет`),
        Object.assign(document.createElement('small'), { textContent: `×${factor} к базовой награде` }));
      win.setAttribute('aria-label', `Видео · всего ${total} монет, ×${factor} к базовой награде`);
    } else if (casual && quote && kind) {
      win.replaceChildren(prizeToken({ kind: 'Coins', quantity: quote.amount }));
      win.setAttribute('aria-label', 'Реклама: получить +' + quote.amount + ' монет');
    }
    markVideoAction(win, Boolean(quote));
    win.disabled = busy || ads.status.rewardedLoaded === false;
    win.setAttribute('aria-busy', String(Boolean(ads.status.rewardedLoading)));
    const availability = $('#win-video-availability');
    const occupied = resultSheet.hasAttribute('data-video-slot') && screen === 'game' && Boolean(quote) &&
      (approvedOffers() || runtime.native);
    availability.hidden = occupied ? available && ads.status.rewardedLoaded !== false
      : $('#win-video-offers').hidden || ads.status.rewardedLoaded !== false;
    availability.textContent = ads.status.rewardedLoading ? 'Видео загружается' : 'Сейчас видео недоступно. Можно идти дальше.';
    const shopContext = integratedOffers && (casual ? unlockedLevel(save) >= COIN_WALLET_LEVEL :
      !save.attempt.daily && (deal.campaignLevel ?? 0) >= 16 && save.attempt.board.phase === 'playing');
    const shopAvailable = casual ? sdkAvailable && !save.attempt.daily : available;
    const contextNote = $('#shop-context-note');
    contextNote.hidden = shopContext;
    contextNote.textContent = `Монеты дают за победы и бонус дня. Пополнение в кошельке откроется на уровне ${COIN_WALLET_LEVEL}.`;
    const day = Math.floor(now / 86_400_000), shop = save.rewardOffers?.shop;
    const future = (shop?.freeDay ?? -1) > day;
    const free = $<HTMLButtonElement>('#shop-free-claim'), freeReady = canClaimShopCoins(save, deal, now, casual);
    free.hidden = !shopContext || casual && !freeReady;
    free.disabled = busy || !freeReady;
    free.textContent = freeReady ? casual?'Забрать бесплатно':`Забрать ${SHOP_FREE_COINS} монет` : future ? 'Бесплатные монеты пока недоступны' : 'Монеты получены';
    const freeStatus = $('#shop-claim-status');
    freeStatus.hidden = !shopContext || casual && freeReady;
    showCountdown(freeStatus, !shopContext || freeReady ? undefined : ((future ? shop!.freeDay : day) + 1) * 86_400_000,
      freeReady ? 'Бесплатные монеты на сегодня' : 'До бесплатных монет');
    const video = $<HTMLButtonElement>('#shop-video-claim');
    const videoQuote = offerQuote(save, deal, 'shop-free-coins', now, integratedOffers);
    video.hidden = casual ? !shopContext || !shopAvailable || !videoQuote :
      integratedOffers ? !shopContext : !available || !videoQuote;
    video.disabled = busy || !shopAvailable || !videoQuote;
    video.textContent = shop?.earnedDay === day ? 'Монеты за видео получены' : casual?'Смотреть видео':`${SHOP_VIDEO_COINS} монет за видео`;
    markVideoAction(video, shop?.earnedDay !== day);
    if(casual)syncCoinPanels(Boolean(shopContext),SHOP_FREE_COINS,SHOP_VIDEO_COINS);
    const videoStatus = $('#shop-video-status');
    videoStatus.hidden = !shopContext;
    const after = save.rewardOffers?.freeAfter ?? 0;
    videoStatus.textContent = store.needsRecovery ? 'Проверьте сохранение награды перед новым запросом.'
      : serviceBusy ? 'Запрос видео. Монеты начисляются после подтверждения просмотра.'
        : future ? 'Предложение сохранено для другой даты.'
          : shop?.earnedDay === day ? 'Награда за видео получена. Следующая — ' + resetText(Math.max(after, (day + 1) * 86_400_000)) + '.'
            : shop?.freeDay !== day ? `Сначала заберите бесплатные ${SHOP_FREE_COINS} монет.`
              : after > now ? 'Следующее видео — ' + resetText(after) + '.'
                : save.attempt.daily ? 'Видео доступно в кампании.'
                  : !shopAvailable ? 'Видео сейчас недоступно.' : `+${SHOP_VIDEO_COINS} монет за подтверждённый просмотр.`;
    if (shopContext && casual && !serviceBusy && !store.needsRecovery && (after > now || shop?.earnedDay === day) && !future)
      showCountdown(videoStatus, Math.max(after, (day + 1) * 86_400_000), 'До следующих монет за видео');
    else { delete videoStatus.dataset.countdownAt; delete videoStatus.dataset.countdownLabel; }
    const theme = $<HTMLButtonElement>('#theme-video-claim');
    theme.hidden = !available || !offerQuote(save, deal, 'rewarded-theme', now, integratedOffers);
    theme.disabled = busy;
    const expires = save.rewardOffers?.themeUntil ?? 0;
    $('#app').toggleAttribute('data-reward-theme', expires > now);
    clearTimeout(themeExpiry);
    if (expires > now) themeExpiry = setTimeout(renderRewardOffers, Math.min(expires - now, 86_400_000));
  }
  function restoreOfferDialog() {
    if (!rewardOfferReturn || runtime.activity.getBlockReasons().some(reason => reason !== 'screen')) return false;
    const { selector, attempt, back } = rewardOfferReturn;
    rewardOfferReturn = undefined;
    if (save.attempt.id !== attempt || screen !== 'game' && selector !== '#coins-dialog') return false;
    if (selector === '#result') {
      outcome();
      const willAdvance = videoWin?.until && save.rewardOffers?.settledWins.includes(videoWin.key);
      if (holdingResult() && !willAdvance) showHeldResultAgain();
    } else openDialog(selector, false, back);
    return true;
  }
  let videoWin: { id: string; attempt: string; key: string; until?: number } | undefined;
  function finishVideoWin() {
    const win = videoWin;
    if (!win || !win.until || !alive || serviceBusy || saving || runtime.activity.getBlockReasons().some(reason => reason !== 'modal') ||
        save.attempt.id !== win.attempt || !$<HTMLDialogElement>('#result').open) return;
    if (Date.now() > win.until) { videoWin = undefined; return; }
    if (!save.rewardOffers?.settledWins.includes(win.key)) return;
    videoWin = undefined;
    $('#result').append($('#coin-layer'));
    const next = () => { if (save.attempt.id === win.attempt && $<HTMLDialogElement>('#result').open) advanceResult(true); };
    if (!wallet?.pending || reducedMotion()) next();
    else {
      wallet.collect($('#result-total'), undefined, next);
      setTimeout(next, 950);
    }
  }
  function rewardedReady(placement: AdRequest['placement'], offer?: AdOfferObservation) {
    if (ads.status.rewarded && ads.status.rewardedLoaded !== false) return true;
    const reason = !ads.status.rewarded ? 'sdk_unavailable' : ads.status.rewardedLoading ? 'loading' : 'not_loaded';
    const denial = { kind: 'rewarded' as const, phase: 'show_denied', placement, reason, opportunity: offer?.id ?? crypto.randomUUID() };
    reportAd(denial); trackAdFunnel(denial);
    if (offer) reportOffer(offer, 'unavailable');
    void ads.prepareInterstitial();
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (!dialog) { message('Сейчас видео недоступно. Попробуйте позже.', true); return false; }
    let status = dialog.querySelector<HTMLElement>('[data-ad-readiness]');
    if (!status) {
      status = document.createElement('p');
      status.dataset.adReadiness = '';
      status.setAttribute('role', 'status');
      (dialog.querySelector('.sheet-body') ?? dialog).prepend(status);
    }
    status.hidden = false;
    status.textContent = reason === 'loading' ? 'Видео загружается. Попробуйте ещё раз чуть позже.' : 'Сейчас видео недоступно. Можно продолжить игру.';
    return false;
  }
  async function requestRewardOffer(kind: OfferPlacement, selector: '#result'|'#helpers'|'#appearance'|'#coins-dialog') {
    const fromWallet = casual && selector === '#coins-dialog' && kind === 'shop-free-coins';
    if (!rewardOffersEnabled || saving || serviceBusy || screen !== 'game' && !fromWallet || !approvedOffers() || !ads.status.rewarded) return;
    const click = offerClick(kind);
    if (!rewardedReady(kind, click)) return;
    const attempt = save.attempt.id, back = returnToDialog;
    serviceBusy = true;
    try {
      if (E4_M1 && !await ads.canAuthorizeOffer()) {
        message('Проверяем предыдущий запрос. Можно продолжить игру.', true);
        return;
      }
      const offer = await write(next => prepareRewardOffer(next, deal, kind, Date.now(), crypto.randomUUID(), integratedOffers, integratedOffers));
      if (!offer || !alive || save.attempt.id !== attempt) return;
      if (E4_M1 && selector === '#result') {
        videoWin = { id: offer.id, attempt, key: offer.key };
        $('#win-video-status').hidden = true;
      }
      if (E4_M1 && selector === '#result') holdResult();
      else closeDialogs();
      if (fromWallet && screen === 'home') runtime.activity.setBlocked('screen', false);
      const result = await showTrackedAd({ kind: 'rewarded', placement: kind, attempt: offer.id, dealId: offer.dealId, mode: 'campaign' }, click);
      if (!alive) return;
      rewardOfferReturn = { attempt, selector, back };
      if (E4_M1 && (result.terminalNoReward || !result.shown && result.outcome === 'unavailable')) {
        await write(next => retireUnrewardedOffer(next, offer.id));
      }
      if (videoWin && videoWin.id === offer.id) {
        if (result.shown) videoWin.until = Date.now() + 2000;
        else {
          videoWin = undefined;
          $('#win-video-status').hidden = false;
          $('#win-video-status').textContent = 'Видео недоступно. Можно перейти дальше.';
        }
      }
      if (!result.shown) message('Сейчас видео недоступно. Попробуйте позже.', true);
    } catch {
      if (selector === '#result' && holdingResult()) rewardOfferReturn = { attempt, selector, back };
      message('Не удалось сохранить предложение. Попробуйте ещё раз.', true);
    }
    finally {
      if (fromWallet && screen === 'home') runtime.activity.setBlocked('screen', true);
      serviceBusy = false;
      if (alive) { restoreOfferDialog(); renderHud(); finishVideoWin(); }
    }
  }
  async function rewarded(placement: RewardPlacement) {
    const click = offerClick(placement);
    if (serviceBusy || saving || !rewardedReady(placement, click)) return;
    const requestAttempt = save.attempt.id;
    const fromLoss = save.attempt.board.phase === 'exhausted';
    const request = { kind: 'rewarded' as const, placement, attempt: requestAttempt, dealId: deal.id,
      mode: save.attempt.daily ? 'daily' as const : 'campaign' as const };
    serviceBusy = true;
    try {
      if (placement === 'continue' && casual) {
        await ads.recover();
        if (!await write(next => next.attempt.id === requestAttempt && quoteContinueVideo(next))) return;
      }
    } catch { message('Не удалось сохранить запрос продолжения.', true); return; }
    finally { serviceBusy = false; }
    serviceBusy = true; closeDialogs(); renderHud();
    const result = await showTrackedAd(request, click);
    if (!alive) return;
    if (placement === 'continue' && casual && !result.shown && result.outcome !== 'error') {
      try { await write(next => cancelContinueVideo(next, request)); } catch { /* Preserve the journal for recovery. */ }
    }
    // Dismissal itself grants nothing; receipt recovery independently commits an earned reward.
    if (placement === 'continue') continueVideoFailed = result.shown ? undefined : requestAttempt;
    if (fromLoss) rewardedResultAttempt = requestAttempt;
    serviceBusy = false; renderHud();
    if (!result.shown && (!fromLoss || placement !== 'continue' || !requiresContinueProof(save.attempt)))
      message('Сейчас видео недоступно. Попробуйте позже.', true);
    restoreRewardedResult();
  }
  function targetTeaches(level: number) {
    const base = campaignDeals[level - 1];
    if (!base) return false;
    const target = selectCampaignDeal(save, base, campaignAttempt(save));
    return teachingProtected({ ...save, attempt: freshSave(target, 'teaching-preview').attempt }, target);
  }
  async function showTransitionAd(target?: number, placement: CampaignInterstitialPlacement = 'level-start') {
    const now = Date.now(), level = deal.campaignLevel;
    const opportunity = crypto.randomUUID();
    const reason = casual ?
      target === undefined ? 'target' : !campaignAdsApproved() ? 'policy' : pauseOpportunity ? 'coffee_reserved' :
      teachingProtected(save, deal) || placement === 'level-start' && target !== level && targetTeaches(target) ? 'teaching' :
      !releasePlacementEligible(save, target, placement, now, launchedAt) ? 'cadence_or_entitlement' : undefined :
      screen !== 'game' || save.attempt.board.phase !== 'won' || level === undefined ? 'phase' :
      adFree(save, now) || !interstitialEligible(save, level, 'campaign', now, launchedAt) ? 'cadence_or_entitlement' : undefined;
    const denial = reason ?? (!ads.status.interstitial ? 'sdk_unavailable' : store.needsRecovery ? 'save_recovery' :
      ads.status.interstitialLoaded === false ? 'not_loaded' : undefined);
    if (denial) {
      const event = { kind: 'interstitial' as const, phase: 'show_denied', placement, reason: denial, opportunity };
      reportAd(event); trackAdFunnel(event, undefined, target);
      if (denial === 'not_loaded') void ads.prepareInterstitial();
      return;
    }
    if (screen === 'home' && runtime.activity.getBlockReasons().every(reason => reason === 'screen')) {
      runtime.activity.setBlocked('screen', false);
    }
    try {
      if (target !== undefined) transitionAd = { level: target, placement };
      await showTrackedAd({ kind: 'interstitial', placement: casual ? placement : 'continue', attempt: save.attempt.id, dealId: deal.id, mode: 'campaign', opportunity });
    } finally {
      transitionAd = undefined;
      if (screen === 'home') runtime.activity.setBlocked('screen', true);
    }
  }
  async function replay(sameLayout = false) {
    if (serviceBusy || saving || store.needsRecovery) return;
    const expected = save.attempt.id;
    const quote = casual && !sameLayout ? quoteLayoutRetry(save) : undefined;
    const stuck = noOrdinaryMoves(save.attempt.board);
    serviceBusy = true; closeDialogs();
    if (!stuck) await showTransitionAd(deal.campaignLevel);
    serviceBusy = false;
    const restart = async () => {
      if (!alive || save.attempt.id !== expected) return;
      if (quote) await startLayoutRetry(quote, true);
      else await execute({ type: 'restart', attemptId: crypto.randomUUID() });
    };
    // Dismissal and foreground are independent. Never continue behind a displayed ad.
    if (runtime.activity.getBlockReasons().some(reason => reason !== 'recovery-time')) {
      const remove = runtime.activity.onBlockedChange(blocked => { if (!blocked) { remove(); void restart(); } });
    } else await restart();
  }
  function readyAwards() {
    const now = Date.now();
    const bonus = dailyBonusState(save, now).canClaim ? 1 : 0;
    const tasks = taskRewardState(save, now).readyCount;
    const cycle = streakStatus(save).ready;
    const legacy = legacyLiveOpsRewards(save).length;
    const collection = collectionHome ? collectionView(save).claim : undefined;
    const treasure = unlockedTreasureActions(now);
    return { bonus, tasks, cycle, legacy, collection, treasure, total: bonus + tasks + cycle + legacy + Number(Boolean(collection)) + treasure.length + Number(Boolean(notificationUi && save.notifications?.gift)) };
  }

  function postCampaignAction() {
    if (!collectionHome || !sequentialCampaign || import.meta.env.VITE_ASOC_ARCHIVE_230 === '1' ||
        completedLevels(save) < CAMPAIGN_LENGTH || campaignAttempt(save)?.board.phase === 'playing' ||
        (!save.attempt.daily && !outcomeViewed) || !dailyModeAvailable(save)) return;
    const daily = dailyAttempt(save);
    if (daily?.board.phase === 'playing' && daily.telemetry?.started) return 'resume-daily';
    return save.meta?.dailyDates.includes(localDay()) ? 'calendar' : 'play-daily';
  }

  let workshop: ReturnType<typeof createCozyWorkshop> | undefined;
  function renderHome() {
    renderLives();
    const monthly = freeCampaignBonusState(save, Date.now());
    const monthlyText = $('#campaign-monthly-bonus');
    const monthlyCoins = monthly.season === save.storeProgress?.season ? save.storeProgress?.freeCoins ?? 10 : E4_M1 ? M1.monthly : 10;
    monthlyText.hidden = !freeSeasonalTrack || !monthly.visible;
    monthlyText.textContent = monthly.phase === 'claimed' ? `Бонус месяца · +${monthlyCoins} монет получено`
      : monthly.phase === 'ready' ? `Бонус месяца · ${monthlyCoins} монет ожидают сохранения`
        : 'Бонус месяца · ' + Math.min(monthly.clears, monthly.goal) + '/' + monthly.goal + ' новых уровней · +' + monthlyCoins + ' монет';
    if (casual && !monthlyText.hidden) {
      const accessible = monthlyText.textContent ?? '';
      monthlyText.setAttribute('aria-label', accessible);
      const value = document.createElement('span');
      value.textContent = monthly.phase === 'claimed' ? 'Получено' : monthly.phase === 'ready' ? 'Готово' :
        Math.min(monthly.clears, monthly.goal) + '/' + monthly.goal;
      monthlyText.replaceChildren(casualIcon('gift'), Object.assign(document.createElement('strong'), { textContent: 'Бонус месяца' }), value, progressTrack(monthly.clears, monthly.goal),
        prizeToken({ kind: 'Coins', quantity: monthlyCoins }));
    }
    if (LIVEOPS_PREVIEW && unlockedLevel(save) >= 16) prewarmLiveOps();
    $('#app').dataset.palette = cosmeticUnlocked(save, 'palette') ? save.settings.palette ?? 'green' : 'green';
    $('#app').dataset.back = cosmeticUnlocked(save, 'cardBack') ? save.settings.cardBack ?? 'classic' : 'classic';
    const cozy = activeCozyCosmetic(save);
    if (cozy) $('#app').dataset.cozy = cozy;
    else delete $('#app').dataset.cozy;
    if (screen !== 'home' && !['#appearance','#calendar','#level-picker'].some(id => $<HTMLDialogElement>(id).open)) return;
    renderMeta(save, !ready || saving || serviceBusy);
    if ($<HTMLDialogElement>('#appearance').open) workshop?.render();
    const completed = completedLevels(save), unlocked = unlockedLevel(save), campaign = campaignAttempt(save), campaignDeal = campaign && findDeal(campaign.dealId), current = campaign?.board.phase === 'playing';
    $('#campaign-progress').textContent = `${completed} / ${CAMPAIGN_LENGTH}`;
    $('#home-progress').textContent = campaignPlaytest
      ? `${playtestLabel} · глава 81–101`
      : `Пройдено ${completed} из ${CAMPAIGN_LENGTH}`;
    $('#campaign-done').hidden = completed < CAMPAIGN_LENGTH;
    $('#campaign-done').textContent = `Все ${CAMPAIGN_LENGTH} уровней пройдены.`;
    const label = current ? (campaignDeal?.campaignLevel ? `${campaign?.telemetry?.started ? 'Продолжить' : 'Играть'} · уровень ${campaignDeal.campaignLevel}` : 'Продолжить пробную раздачу')
      : campaign && (!outcomeViewed || save.attempt.daily) ? (campaignDeal?.campaignLevel ? `Результат · уровень ${campaignDeal.campaignLevel}` : 'Результат пробной раздачи') : completed === CAMPAIGN_LENGTH ? 'Выбрать уровень' : `Играть · уровень ${unlocked}`;
    const parts = label.split(' · ');
    const homeDeal = current || campaign && (!outcomeViewed || save.attempt.daily)
      ? campaignDeal : completed === CAMPAIGN_LENGTH ? undefined : campaignDeals[unlocked - 1];
    const homeDifficulty = setDifficulty($('#home-play'), current ? homeDeal : campaignLevelPreview(homeDeal));
    const finished = casual && !current && completed === CAMPAIGN_LENGTH;
    const campaignClosed = sequentialCampaign && finished && (!campaign || outcomeViewed);
    const continuation = postCampaignAction();
    const detail = continuation === 'calendar' ? 'Следующая раздача завтра'
      : continuation || campaignClosed ? `Кампания пройдена · ${CAMPAIGN_LENGTH} уровней`
      : parts[1] ?? (completed === CAMPAIGN_LENGTH ? 'Кампания пройдена' : 'Кампания');
    const level = Object.assign(document.createElement('small'), { textContent: detail });
    if (homeDifficulty && !continuation) {
      if (casual) level.append(difficultyBadge(homeDeal));
      else level.textContent += ' · ' + homeDifficulty;
    }
    if (casual) renderUnlockTrack($('#home-unlock-track'));
    const primary = continuation === 'resume-daily' ? 'Продолжить ежедневную раздачу'
      : continuation === 'play-daily' ? 'Ежедневная раздача'
      : continuation === 'calendar' ? 'Календарь раздач'
      : campaignClosed ? 'Кампания пройдена' : finished && !outcomeViewed ? 'Итоги' : parts[0];
    $('#home-play').replaceChildren(document.createTextNode(primary), level);
    $<HTMLButtonElement>('#home-play').disabled = !ready || saving || serviceBusy || (campaignClosed && !continuation);
    if (collectionHome) {
      const day = localDay(), currentDaily = dailyAttempt(save);
      const unfinishedDaily = currentDaily?.board.phase === 'playing' && currentDaily.telemetry?.started;
      const daily = !dailyModeAvailable(save) ? undefined : unfinishedDaily ? 'resume' : !save.meta?.dailyDates.includes(day) ? 'play' : undefined;
      const bonusState = dailyBonusState(save, Date.now());
      const bonusAction = dailyBonusEnabled && bonusState.canOpen && !bonusState.canClaim;
      const view = collectionView(save);
      const period = treasurePreview(Date.now()).current;
      if (treasureReminder && treasureReminderInput) {
        treasureReminder.hidden = notificationExperience || !period || !engagement.available;
        treasureReminderInput.checked = Boolean(save.events?.treasure?.reminders);
      }
      collectionHome.treasure.hidden = !period;
      collectionHome.treasure.toggleAttribute('data-new', Boolean(period && !save.events?.treasure?.opened));
      const treasureAvailable = Boolean(period && (period.step < period.config.steps.length || period.gift < period.config.gifts.length));
      collectionHome.update(collectionShortcuts(save, readyAwards().total, daily, view, treasureAvailable, bonusAction), collectionVisible(save),
        view.readyToSpend || Boolean(view.claim), view.album?.title);
      renderTreasure();
    }
    if (sequentialCampaign) return;
    const focusId = campaign?.id ?? 'new';
    if (chapterAttemptId !== focusId) {
      chapterAttemptId = focusId;
      chapterPage = Math.min(Math.floor(((campaignDeal?.campaignLevel ?? unlocked) - 1) / 20), Math.ceil(CAMPAIGN_LENGTH / 20) - 1);
    }
    $('#chapter-label').textContent = `Уровни ${chapterPage * 20 + 1}–${Math.min(CAMPAIGN_LENGTH, chapterPage * 20 + 20)}`;
    $('#chapter-name').textContent = ['Первые связи', 'Правила и новые темы', 'По своим местам', 'Последние ключи', 'Новые мастерские'][chapterPage] ?? 'Продолжение кампании';
    $<HTMLButtonElement>('#chapter-prev').disabled = chapterPage === 0 || saving;
    $<HTMLButtonElement>('#chapter-next').disabled = chapterPage === Math.ceil(CAMPAIGN_LENGTH / 20) - 1 || saving;
    const grid = $('#level-grid');
    if (!grid.children.length) for (const level of campaignDeals) {
      const button = document.createElement('button'); button.className = 'level-button'; button.dataset.level = String(level.campaignLevel); button.id = `level-${level.campaignLevel}`; grid.append(button);
    }
    for (const button of grid.querySelectorAll<HTMLButtonElement>('button')) {
      const level = Number(button.dataset.level), item = campaignDeals[level - 1], done = save.platform?.completedCampaign.includes(campaignId(level)) ?? false;
      button.hidden = Math.floor((level - 1) / 20) !== chapterPage;
      const difficulty = setDifficulty(button, item);
      button.replaceChildren(document.createTextNode(String(level)));
      if (difficulty) button.append(casual ? difficultyBadge(item) :
        Object.assign(document.createElement('span'), { className: 'tier-dot', textContent: item.difficultyTier === 'superhard' ? '!!' : '!' }));
      button.disabled = level > unlocked || !ready || saving || serviceBusy;
      const activeLevel = campaign?.board.phase === 'playing' && isCurrentCampaignDeal(campaign.dealId, item);
      button.dataset.active = String(activeLevel);
      button.setAttribute('aria-current', activeLevel ? 'step' : 'false');
      button.dataset.completed = String(done); button.dataset.next = String(level === unlocked && !done);
      button.setAttribute('aria-label', `Уровень ${level}: ${item.title}${difficulty ? ', ' + difficulty : ''}${done ? ', пройден' : level > unlocked ? ', закрыт' : ''}`);
    }
    if (HITAPPS_FIXTURE_UI) {
      const container = $('#source-deal-list');
      const fixtures = [...hitappsR4Deals()].filter(row => row.record.use === 'feature-check' && row.penalty === 0 &&
        Math.floor((row.deal.campaignLevel! - 1) / 20) === chapterPage);
      container.hidden = !fixtures.length;
      container.replaceChildren(...fixtures.map(({ deal: fixture }) => {
        const card = Object.values(fixture.initial.hitapps!.cards);
        const name = fixture.hitapps?.gold ? 'Золотые карты' : fixture.hitapps?.assemblies.length ? 'Половинки'
          : card.some(item => item.bound) ? 'Связки и ножницы' : card.some(item => item.lock) ? 'Замок и ключи'
          : card.some(item => item.ice) ? 'Лёд' : card.some(item => item.kind === 5) ? 'Магнит'
          : card.some(item => item.kind === 6) ? 'Молоток' : 'Порядок';
        const button = document.createElement('button');
        button.className = 'secondary'; button.textContent = `${fixture.campaignLevel} · ${name}`;
        button.disabled = fixture.campaignLevel! > unlocked || !ready || saving || serviceBusy;
        button.addEventListener('click', () => { void openLevel(fixture.campaignLevel!, false, false, undefined, fixture.id); });
        return button;
      }));
    }
  }
  function maybeIntroduceRule(requested?: 'joker'): boolean {
    const intro = requested ?? ruleIntroduction(save, deal);
    if (!intro || dismissedRules.has(ruleIntroMarker(intro, deal)) || activeRule || !ready || saving || inspectMode || screen !== 'game' || runtime.activity.isBlocked()) return false;
    activeRule = intro;
    $('#learn-rule').dataset.rule = intro;
    const keyCount = deal.lock?.requiredKeys.length ?? 0;
    if (intro === 'keys') {
      $('#lesson-keys').replaceChildren(...Array.from({ length: keyCount }, () => {
        const key = new Image();
        key.src = 'art/generated/special-v1/key.webp';
        key.alt = '';
        return key;
      }));
    }
    $('#learn-title').textContent = {
      joker: 'Джокер', ordered: 'По порядку',
      keys: keyCount === 1 ? 'Один ключ' : keyCount === 3 ? 'Три ключа' : 'Замок с ключами',
    }[intro];
    $('#learn-copy').textContent = {
      joker: 'Временное место для одной группы. Один раз за раздачу. Можно пройти и без Джокера.',
      ordered: 'На столе собирайте 3 → 2 → 1. За видимую полоску берётся весь пакет; за переднюю карту — только она. В тему переносите по одной: 1 → 2 → 3.',
      keys: keyCount === 1 ? 'Откройте карту с ключом, чтобы снять замок со столбца.'
        : `Открывайте карты с ключами. Когда счётчик дойдёт до ${keyCount}, замок со столбца снимется.`,
    }[intro];
    openDialog('#learn-rule');
    scheduleObservedSurfaces();
    return true;
  }
  dismissRule = () => { void (async () => {
    const intro = activeRule; if (!intro) return;
    const marker = ruleIntroMarker(intro, deal);
    activeRule = undefined; dismissedRules.add(marker);
    try {
      await write(next => {
        markTutorial(next, marker);
        if (casual) recordTeachingAction(next, deal, true, false);
        productCommit(next, 'tutorial_step', tutorialParams('dismissed', marker, next), 'lesson-dismiss:' + next.attempt.id + ':' + marker);
      }, economy('tutorial_dismiss'));
    } catch { /* Presentation can be dismissed; SaveStore keeps recovery ownership. */ }
    closeDialogs(); showGuidance();
  })(); };
  document.querySelectorAll('[data-lesson-close]').forEach(button => button.addEventListener('click', () => dismissRule?.(), domOptions));
  function showGuidance(animate = true, idle = false) {
    clearTimeout(guideTimer); pendingGuide = undefined;
    updateBanner();
    if (!idle && maybeIntroduceRule()) { syncTapGuide(); return; }
    const instruction = currentLesson();
    const jokerChoice = instruction?.attention === 'joker' && $('#joker').getAttribute('aria-pressed') === 'true';
    const readerChoice = inspectMode && deal.campaignLevel === 7;
    if (animate && (instruction?.action && !inspectMode || jokerChoice || readerChoice)) {
      const attemptId = save.attempt.id, revision = save.revision;
      const retryUntil = performance.now() + 8000;
      const demonstrate = () => {
        pendingGuide = undefined;
        if (!alive || screen !== 'game' || runtime.activity.isBlocked() || save.attempt.id !== attemptId ||
            save.revision !== revision || inspectMode !== readerChoice || store.needsRecovery || activePointers.size) return;
        const priority = fieldPriority();
        if (!saving && priority !== 'error' && priority !== 'recovery' &&
            $('#app').dataset.presentedDeal === save.attempt.dealId &&
            (readerChoice ? scene?.teachReader() : jokerChoice ? scene?.teachJoker(instruction?.jokerColumn) : scene?.teach(instruction!.action!))) {
          repaintFrames = Math.max(repaintFrames, 2);
        } else if (performance.now() < retryUntil) scheduleGuide(160);
      };
      const scheduleGuide = (delay: number) => { guideTimer = setTimeout(() => {
        pendingGuide = demonstrate;
        game?.loop.wake();
      }, delay); };
      scheduleGuide(idle ? 900 : instruction?.delay ?? 450);
    }
    syncTapGuide();
  }
  let presentedAttempt: string | undefined;
  let resumeFromHome = false;
  function recordPresented() {
    if (screen !== 'game' || !ready || document.hidden || $('#app').dataset.presentedDeal !== save.attempt.dealId) return;
    if (presentedAttempt !== save.attempt.id) {
      presentedAttempt = save.attempt.id;
      trackProduct('level_presented');
      if (save.attempt.telemetry?.started && save.attempt.board.phase === 'playing') trackProduct('level_resume');
      scheduleObservedSurfaces();
    }
    if (resumeFromHome) { resumeFromHome = false; trackProduct('level_resume'); }
  }
  function showGame() {
    if (screen === 'home' && presentedAttempt === save.attempt.id && save.attempt.board.phase === 'playing') resumeFromHome = true;
    clearPraise(); message(''); screen = 'game'; $('#home').hidden = true; $('#play-screen').hidden = false;
    runtime.activity.setBlocked('screen', false); renderHud();
    repaintFrames = Math.max(repaintFrames, 2); resizeToRoot(); game?.loop.wake(); scene?.sync(); showGuidance(); scheduleAdBreak();
    if (save.attempt.board.phase !== 'playing') outcome();
  }
  function goHome() {
    if (screen === 'game' && save.attempt.board.phase === 'playing') trackProduct('level_exit',
      { ...attemptSummary(save.attempt, deal, Math.max(0, rejectedTotal - (save.attempt.telemetry?.counts?.rejected ?? 0))), reason: 'home' });
    clearPraise(); clearTimeout(outcomeTimer); clearTimeout(guideTimer); setInspect(false); closeDialogs();
    screen = 'home'; runtime.activity.setBlocked('screen', true); $('#play-screen').hidden = true; $('#home').hidden = false;
    renderHud(); renderHome(); updateBanner(); promptForReminder();
    void maybeTreasureIntro();
  }
  async function activateMode(mode: 'campaign' | 'daily', oldDaily = false, replaceConfirmed = false) {
    if (!ready || saving || serviceBusy || store.needsRecovery) return;
    const previousDaily = dailyAttempt(save);
    const today = localDay();
    const target = mode === 'daily'
      ? previousDaily && (oldDaily || (previousDaily.daily?.dayId ?? '') >= today) ? findDeal(previousDaily.dealId)! : dailyForCurriculum(today, completedLevels(save))
      : campaignAttempt(save) ? findDeal(campaignAttempt(save)!.dealId)! : campaignDeals[0];
    const previousTarget = mode === 'daily' ? previousDaily : campaignAttempt(save);
    if (mode === 'daily' && !oldDaily && !replaceConfirmed && previousDaily?.daily?.dayId !== target.daily?.dayId && previousDaily?.board.phase === 'playing' && previousDaily.telemetry?.started) { openDialog('#replace-daily'); return; }
    if (save.attempt.dealId === target.id) { closeDialogs(); showGame(); return; }
    closeDialogs(); serviceBusy = true; runtime.activity.setBlocked('level-transition', true);
    try {
      clearTimeout(workerDeadline); workerDeadline = undefined; worker?.terminate(); worker = undefined; activeHint = undefined;
      clearTimeout(outcomeTimer); clearTimeout(guideTimer); setInspect(false);
      transitionPresentation = { resumeId: previousTarget?.id };
      await write(next => switchMode(next, mode, target, crypto.randomUUID()), { source: 'mode_switch', method: 'earned' });
    } catch { message('Не удалось сохранить переход. Попробуйте ещё раз.', true); }
    finally {
      if (!store.needsRecovery) transitionPresentation = undefined;
      serviceBusy = false; if (ready) runtime.activity.setBlocked('level-transition', false); renderHud(); renderHome();
    }
  }
  dismissDifficulty = () => {
    const from = difficultyRequest?.returnTo;
    difficultyRequest = undefined;
    if (from === 'result') outcome();
    else if (from === 'picker') openDialog('#level-picker');
    else closeDialogs();
  };
  $('#difficulty-cancel').addEventListener('click', () => dismissDifficulty?.(), domOptions);
  $('#difficulty-play').addEventListener('click', () => {
    const level = difficultyRequest?.level;
    difficultyRequest = undefined;
    if (level) void openLevel(level, true, false);
  }, domOptions);
  function presentLevelStart(animate: boolean) {
    sceneGeneration++;
    outcomeViewed = false; ready = false; $('#app').dataset.ready = 'false';
    runtime.activity.setBlocked('level-transition', true);
    if (!holdingResult()) closeDialogs();
    screen = 'game'; $('#home').hidden = true; $('#play-screen').hidden = false; runtime.activity.setBlocked('screen', false);
    setInput(); scene?.setDeal(deal, animate);
  }
  async function openLevel(level: number, confirmed = false, announce = true, redeal?: { attemptId: string; dealId: string }, sourceDealId?: string, skipAd = false) {
    if (!alive || !ready || saving || serviceBusy || store.needsRecovery || level < 1 || level > unlockedLevel(save) ||
      (sequentialCampaign && (level !== unlockedLevel(save) || completedLevels(save) === CAMPAIGN_LENGTH))) return;
    const exact = sourceDealId && HITAPPS_FIXTURE_UI ? findDeal(sourceDealId) : undefined;
    if (sourceDealId && (!exact?.hitapps || exact.campaignLevel !== level)) return;
    if (redeal && (redeal.attemptId !== save.attempt.id || campaignRedeal(save.attempt)?.id !== redeal.dealId)) return;
    const target = campaignDeals[level - 1];
    const campaign = campaignAttempt(save);
    if (campaign?.board.phase === 'playing' && (exact ? campaign.dealId === exact.id : isCurrentCampaignDeal(campaign.dealId, target))) {
      if (save.attempt.daily) await activateMode('campaign');
      else { closeDialogs(); showGame(); }
      return;
    }
    if (!confirmed && campaign?.board.phase === 'playing' && (campaign.telemetry?.started || campaign.undo.length > 0)) {
      requestedLevel = level; requestedSourceDeal = exact?.id; $('#switch-title').textContent = `Начать уровень ${level}?`; openDialog('#switch-level'); return;
    }
    const tier = difficultyLabel(target);
    if (!casual && tier && announce) {
      difficultyRequest = { level, returnTo: $<HTMLDialogElement>('#result').open ? 'result' :
        $<HTMLDialogElement>('#level-picker').open ? 'picker' : undefined };
      $('#difficulty-level').textContent = `УРОВЕНЬ ${level}`;
      $('#difficulty-title').textContent = tier;
      setDifficulty($('#difficulty-entry'), target);
      openDialog('#difficulty-entry'); return;
    }
    const sourceAttempt = save.attempt.id, sourceScreen = screen;
    const fromResult = resultSheet.open && save.attempt.board.phase === 'won';
    serviceBusy = true;
    if (fromResult) {
      resultTransitionErrorAttempt = undefined;
      $('#result-continue-error').hidden = true;
      holdResult();
    } else closeDialogs();
    renderHome();
    if (!exact && !skipAd) await showTransitionAd(level);
    let consumed = false;
    const enter = async () => {
      if (consumed) return;
      consumed = true;
      removeForeground?.(); removeForeground = undefined;
      if (!alive || save.attempt.id !== sourceAttempt || screen !== sourceScreen) {
        serviceBusy = false;
        if (alive && fromResult && holdingResult()) showHeldResultAgain();
        return;
      }
      runtime.activity.setBlocked('level-transition', true);
      let started = false, failed = false, blockedLives = false;
      try {
        clearTimeout(workerDeadline); workerDeadline = undefined; worker?.terminate(); worker = undefined;
        clearTimeout(outcomeTimer); clearTimeout(guideTimer); activeHint = undefined; setInspect(false);
        transitionPresentation = {};
        started = await write(next => {
          if (next.attempt.id !== sourceAttempt) return false;
          const previous = campaignAttempt(next);
          const previousDeal = previous && findDeal(previous.dealId);
          const selected = exact ?? (redeal ? campaignRedeal(next.attempt) : selectCampaignDeal(next, target, previous));
          if (!selected || (redeal && (next.attempt.id !== redeal.attemptId || selected.id !== redeal.dealId))) return false;
          if (LIVES_PREVIEW && !mayStartCampaignAttempt(next, previous, Date.now())) {
            blockedLives = true; return false;
          }
          if (next.attempt.daily) switchMode(next, 'campaign', previousDeal ?? selected, crypto.randomUUID());
          const equalityBase = GENERATION_PREVIEW && selected.adaptive?.baseId === target.id ? target : selected;
          beginDeal(next, selected, crypto.randomUUID(), previousDeal, redeal ? undefined : equalityPreviewPolicy, equalityBase);
          const issuance = campaignIssuance(next, target, findDeal(next.attempt.dealId) ?? selected, previous);
          if (issuance) next.attempt.issuance = issuance;
          return true;
        }, { source: redeal ? 'redeal' : 'level_switch', method: 'earned' });
        if (started) {
          offerFact({ trigger: OfferTrigger.LevelStarted, key: 'start' });
        }
      } catch { failed = true; if (!redeal) message('Не удалось сохранить переход. Попробуйте ещё раз.', true); }
      finally {
        if (!store.needsRecovery) transitionPresentation = undefined;
        serviceBusy = false; if (ready) runtime.activity.setBlocked('level-transition', false); renderHud(); renderHome();
      }
      if (fromResult && !started) {
        showHeldResultAgain();
        if (failed) {
          resultTransitionErrorAttempt = sourceAttempt;
          const error = $('#result-continue-error');
          error.textContent = store.needsRecovery ? 'Проверьте, сохранился ли следующий уровень.' : 'Не удалось сохранить переход. Попробуйте ещё раз.';
          error.hidden = false;
        }
      }
      if (blockedLives) { blockedLifeLevel = level; retryLifeRestart = false; openLives(); return; }
      if (redeal && !started) {
        if (save.attempt.board.phase === 'playing') showGame();
        else {
          outcome();
          if (failed) {
            const error = $('#result-continue-error');
            error.textContent = store.needsRecovery ? 'Проверьте, сохранился ли новый расклад.' : 'Не удалось сохранить новый расклад. Попробуйте ещё раз.';
            error.hidden = false;
          }
        }
      }
    };
    if (runtime.activity.getBlockReasons().some(r => r !== 'screen')) {
      removeForeground?.(); removeForeground = runtime.activity.onBlockReasonsChange(() => {
        if (runtime.activity.getBlockReasons().every(r => r === 'screen')) void enter();
      });
    } else await enter();
  }
  const root = $('#game-root');
  function size() {
    const rect = { width: innerWidth, height: innerHeight }, ratio = getRenderPixelRatio(1.5);
    return { rect, backing: getBackingStoreSize(Math.max(1, rect.width), Math.max(1, rect.height), ratio) };
  }
  const initial = size();
  scene = new BoardScene({ jokerMode: active => $('#joker').setAttribute('aria-pressed', String(active)), deal, getSave: () => save, reducedMotion, command: execute, allows: allowsLesson, praise: showPraise, sound: name => { runtime.play(name); if(name==='lift')runtime.pulse('button'); },
    inputRoot: () => root, readerZone: () => $('#inspect').getBoundingClientRect(), peek: (id, preview) => peekCard(id, preview, save.attempt.board),
    boardBounds() { const rect = root.getBoundingClientRect(), zoom = game?.scale.zoom ?? initial.rect.width / initial.backing.width;
      return { x: (rect.width ? rect.x : 12) / zoom, y: (rect.height ? rect.y : 76) / zoom,
        width: (rect.width || innerWidth - 24) / zoom, height: (rect.height || Math.max(280, innerHeight - 260)) / zoom }; },
    inspect(id) {
      const card = deal.cards[id];
      definitionCardId = id;
      const definition = $<HTMLButtonElement>('#definition-use');
      definition.hidden = !rewardOffersEnabled && !(STOREFRONT_PREVIEW && definitionCount(save));
      definition.disabled = definitionCount(save) === 0;
      $('#definition-refill').hidden = !productOfferEnabled || !definition.disabled || Boolean(save.attempt.daily);
      definition.textContent = `Связанное слово · ${definitionCount(save)}`;
      $('#definition-related').hidden = true;
      setInspect(false);
      const image = $<HTMLImageElement>('#word-image'), artwork = cardArtwork(card, deal) ?? extensionReaderArtwork(card) ?? themedSubjectArt(card); image.hidden = !artwork;
      if (artwork) { image.src = artwork; image.alt = card.text; }
      else image.removeAttribute('src');
      const content = cardReader(card, deal, save.attempt.board);
      $('#word-description').hidden = content.description === undefined;
      const stack=condensedReaderCards(id,save.attempt.board),details=$<HTMLDetailsElement>('#word-stack');
      details.hidden=!stack.length;details.open=false;
      details.querySelector('summary')!.textContent=`Открытые карты столбца · ${stack.length} · бесплатно`;
      details.querySelector('ol')!.replaceChildren(...stack.map(card=>{const item=document.createElement('li');item.dataset.cardId=card.id;item.textContent=(card.leader?'Тема: ':card.order?`№${card.order} · `:'')+card.text;return item;}));
      $('#word-title').textContent = content.title; $('#word-description').textContent = content.description ?? '';
      openDialog('#inspect-dialog');
    },
    ready(active, newDeal, renderedDealId) {
      scene = active;
      const generation = sceneGeneration;
      active.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
        if (generation !== sceneGeneration || renderedDealId !== save.attempt.dealId) return;
        $('#app').dataset.presentedDeal = renderedDealId;
        if (holdingResult()) clearDialogs();
        startup.mark('renderer');
        requestAnimationFrame(() => {
          void openReminderEntry().then(maybeTreasureIntro);
          void collectNotificationEvents();
        });
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (!alive || startup.has('paint')) return;
          startup.mark('paint');
          for (const entry of performance.getEntriesByType('resource')) {
            const path = new URL(entry.name).pathname;
            if (path.startsWith('/art/') || path.startsWith('/audio/')) startupResources.record(path.split('/').at(-1)!, entry.name);
          }
          startupResources.finalize();
        }));
        ready = true; resizeToRoot(); runtime.activity.setBlocked('level-transition', false); telemetry.ready(); setInput(); updateBanner(); renderHud(); renderHome(); $('#loading').hidden = true; $('#app').dataset.ready = 'true'; finishStartup();
        const level = casual ? unlockedLevel(save) : deal.campaignLevel ?? 0;
      if (level >= (casual ? releaseAdCadence.interstitial.minimumLevel - 1 : BALANCE.ads.interstitialAfterLevel + 1)) void ads.prepareInterstitial();
        if (firstLaunch) { firstLaunch = false; showGame(); active.presentDeal(); announceDeal(); }
        else if (screen === 'game') { if (newDeal) announceDeal(); showGuidance(); }
        if (screen === 'game' && save.attempt.board.phase !== 'playing') outcome();
        if (!notificationUi) promptForReminder();
      });
    },
  });
  game = new Phaser.Game({ type: Phaser.AUTO, parent: $('#game-surface'), width: initial.backing.width, height: initial.backing.height,
    transparent: true, antialiasGL: false, banner: false, audio: { noAudio: true }, scene: [scene],
    scale: { mode: Phaser.Scale.NONE, zoom: initial.rect.width / initial.backing.width },
  });
  const renderer = game;
  let boardSize = '';
  function resizeToRoot() {
    if (!ready || screen !== 'game' || !game?.isBooted) return;
    const next = size(); positionBonusSlots(save);
    // ResizeObserver can report an unchanged rounded backing size. Emitting a
    // scene resize for that notification would cancel a perfectly valid drag.
    const rect = root.getBoundingClientRect(), key = [rect.x, rect.y, rect.width, rect.height].join(':');
    const resized = game.scale.width !== next.backing.width || game.scale.height !== next.backing.height || game.scale.zoom !== next.rect.width / next.backing.width;
    if (!resized && key === boardSize) return;
    if (pauseOpportunity?.stage !== 'request') cancelPause('resize');
    boardSize = key;
    repaintFrames = Math.max(repaintFrames, 2);
    if (resized) { game.scale.setZoom(next.rect.width / next.backing.width); game.scale.resize(next.backing.width, next.backing.height); }
    else scene?.settleMotion();
    game.loop.wake();
    if (ready && screen === 'game') showGuidance();
  }
  const resize = new ResizeObserver(resizeToRoot);
  resize.observe(root);
  // Text reflow can move the result inside the same viewport. Optional coins
  // must not keep travelling through the old title/amount coordinates.
  const resultResize = new ResizeObserver(() => {
    if ($('#result').contains($('#coin-layer')) && wallet?.active) cancelCoins();
  });
  for (const selector of ['#result', '#result-title', '#result-total']) resultResize.observe($(selector));
  window.addEventListener('resize', resizeToRoot, domOptions);
  const homeSurfaceResize=new ResizeObserver(syncHomePresentation);
  const homeTray=document.querySelector('.casual-tray');if(homeTray)homeSurfaceResize.observe(homeTray);
  homeSurfaceResize.observe($('#app'));abort.signal.addEventListener('abort',()=>homeSurfaceResize.disconnect(),{once:true});
  const taskLayout = new ResizeObserver(layoutTaskWeek);
  if (collectionHome) {
    taskLayout.observe($('#app'));
    taskLayout.observe($('#banner-slot'));
    abort.signal.addEventListener('abort', () => taskLayout.disconnect(), { once: true });
  }
  window.addEventListener('resize', () => {
    cancelCoins(); clearPraise(); $('#result').removeAttribute('data-chest-motion');
    if (!casual && $<HTMLDialogElement>('#result').open) pinLegacyResultWallet();
  }, domOptions);
  document.addEventListener('visibilitychange', () => { if (document.hidden) $('#result').removeAttribute('data-chest-motion'); }, domOptions);
  $('.chest-sparks').addEventListener('animationend', () => $('#result').removeAttribute('data-chest-motion'), domOptions);
  $('#streak').addEventListener('animationend', event => {
    if (event.animationName === 'combo-meter-complete') $('#streak').removeAttribute('data-combo-flash');
  }, domOptions);
  document.querySelectorAll('.sheet-body').forEach(body => body.addEventListener('scroll', () => cancelCoins(), domOptions));
  if (notificationUi)
    $('#treasure-intro').addEventListener('close', () => { void notificationUi.present(); }, domOptions);
  let wasBackground = runtime.activity.getBlockReasons().some(reason => reason === 'visibility' || reason === 'native-background');
  const unblock = runtime.activity.onBlockReasonsChange(() => {
    syncHomePresentation();
    const background = runtime.activity.getBlockReasons().some(reason => reason === 'visibility' || reason === 'native-background');
    const resumed = wasBackground && !background;
    if (background !== wasBackground) trackProduct(background ? 'session_background' : 'session_foreground');
    wasBackground = background;
    if (resumed) {
      committed.resume();
      void collectNotificationEvents();
      if (save.dailyReminder?.enabled || save.events?.treasure?.reminders) void engagement.syncNotificationPermission();
      if (notificationUi && save.notifications?.enabled) void notificationUi.refreshPermission();
      if (notificationUi) void notificationUi.present();
      else void openReminderEntry().then(promptForReminder);
      if (!saving && (dailyBonusEnabled || freeSeasonalTrack)) void write(next => syncRetention(next, Date.now())).catch(() => undefined);
      if (dailyBonusEnabled) renderDailyBonus();
      if (TASKS_PREVIEW) renderTasks();
      if (rewardOffersEnabled) renderRewardOffers();
      renderHome();
      void recoveryTime.refresh().then(syncRecoveryTime)
        .catch(() => message('Не удалось восстановить лимит ходов.', true));

    }
    const blocked = runtime.activity.isBlocked();
    if (pauseOpportunity?.stage !== 'request' && runtime.activity.getBlockReasons().some(reason => reason !== 'coffee-notice' && reason !== 'ad'))
      cancelPause('activity');
    if (blocked) {
      clearTimeout(adBreakTimer); adBreakTimer = undefined;
      activePointers.clear();
    } else scheduleAdBreak();
    if (runtime.activity.getBlockReasons().some(reason => reason !== 'shuffle')) cancelShuffle?.();
    setInput(); updateBanner(); renderDeadEnd();
    if (E4_M1) finishVideoWin();
    if (holdingResult() && !blocked && restoreOfferDialog()) return;
    if (!holdingResult() && screen === 'game' && runtime.activity.getBlockReasons().every(r => r === 'modal') && ready) {
      scene?.sync();
      if (save.attempt.board.phase === 'playing' && $<HTMLDialogElement>('#result').open) closeDialogs();
      if (!blocked) {
        void ads.refresh(); void ads.recover();
        if (restoreRewardedResult() || restoreOfferDialog()) return;
        playDealSound(); showGuidance();
      }
    }
    if (runtime.activity.getBlockReasons().some(reason => reason !== 'modal' && reason !== 'screen')) {
      wallet?.clearDebit(true);
      if (rewardClaim) { cancelCoins(); finishRewardClaim(); }
    }
    if (!$<HTMLDialogElement>('#result').open) finishRewardClaim();
    syncTapGuide();
    if (!renderer.isBooted) return;
    if (blocked) clearActionFeedback();
    if (blocked && ready) { scene?.clearFeedback(); renderer.loop.sleep(); if (runtime.activity.getBlockReasons().some(r => r !== 'modal' && r !== 'screen')) cancelCoins(); }
    else renderer.loop.wake();
  });
  renderer.events.on(Phaser.Core.Events.POST_RENDER, () => {
    recordPresented();
    if (lessonNote.action) syncLessonNote();
    pendingGuide?.();
    if (repaintFrames > 0) {
      repaintFrames--;
      if (!runtime.activity.isBlocked()) return;
    }
    if (ready && (runtime.activity.isBlocked() || !scene?.hasMotion())) renderer.loop.sleep();
  });
  // Input and explicit UI changes wake the sleeping renderer before visual work.
  const wake = () => { if (save.attempt.daily && $('#app').dataset.practice !== String(training())) renderHud(); if (!runtime.activity.isBlocked()) renderer.loop.wake(); };
  root.addEventListener('pointermove', wake, domOptions);
  document.addEventListener('pointerdown', event => {
    if (event.isPrimary) document.documentElement.dataset.inputModality = 'pointer';
    if (pauseOpportunity?.stage !== 'request') cancelPause('pointer-down');
    activePointers.add(event.pointerId);
    clearTimeout(guideTimer); pendingGuide = undefined;
    syncTapGuide();
    wake();
  }, { ...domOptions, capture: true });
  const releaseAdPointer = (event: PointerEvent) => {
    activePointers.delete(event.pointerId);
    if (screen === 'game' && !activePointers.size && !runtime.activity.isBlocked()) showGuidance(true, true);
    else syncTapGuide();
    adBreakHold = performance.now() + AD_BREAK_IDLE_MS;
    scheduleAdBreak(AD_BREAK_IDLE_MS);
  };
  document.addEventListener('pointerup', releaseAdPointer, { ...domOptions, capture: true });
  document.addEventListener('pointercancel', releaseAdPointer, { ...domOptions, capture: true });
  window.addEventListener('focus', () => scheduleAdBreak(), domOptions);
  window.addEventListener('pointercancel', () => scene?.cancel(), domOptions);
  window.addEventListener('blur', () => { if (pauseOpportunity?.stage !== 'request') cancelPause('blur'); activePointers.clear(); scene?.cancel(); }, domOptions);
  document.addEventListener('keydown', event => {
    if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', ' '].includes(event.key))
      document.documentElement.dataset.inputModality = 'keyboard';
    if (event.key === 'Escape') { scene?.cancel(); setInspect(false); }
  }, { ...domOptions, capture: true });
  dialogs.forEach(dialog => dialog.addEventListener('cancel', event => { event.preventDefault(); dismissDialog(dialog); }, domOptions));
  document.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(button => button.addEventListener('click', () => {
    const dialog = button.closest('dialog');
    if (dialog?.open) dismissDialog(dialog);
  }, domOptions));
  $('#home-play').addEventListener('click', () => {
    const continuation = postCampaignAction();
    if (continuation === 'calendar') { openDialog('#calendar'); renderMeta(save, saving); return; }
    if (continuation) { void activateMode('daily', continuation === 'resume-daily'); return; }
    if (save.attempt.daily) { void activateMode('campaign'); return; }
    if (save.attempt.board.phase === 'playing' || !outcomeViewed) showGame();
    else if (completedLevels(save) === CAMPAIGN_LENGTH) { if (!sequentialCampaign) openDialog('#level-picker'); }
    else void openLevel(unlockedLevel(save));
  }, domOptions);
  $('#daily-play').addEventListener('click', () => { if (dailyModeAvailable(save)) void activateMode('daily'); }, domOptions);
  $('#cozy-calendar-play').addEventListener('click', () => {
    if ($('#cozy-calendar-play').hasAttribute('data-parked-day')) $('#daily-resume-old').click();
    else $('#daily-play').click();
  }, domOptions);
  $('#daily-resume-old').addEventListener('click', () => { void activateMode('daily', true); }, domOptions);
  workshop = createCozyWorkshop($<HTMLDialogElement>('#appearance'), () => save, () => deal, async selection => {
    if (saving || serviceBusy || store.needsRecovery) throw Error('Appearance unavailable');
    await write(next => applyCozySelection(next, selection));
    scene?.refreshCozyBack();
    game?.loop.wake();
  });
  $('#cozy-result-try').addEventListener('click', () => {
    const item = cozyCosmetics.find(row => row.id === $('#cozy-result-try').dataset.cozy);
    if (!item) return;
    renderMeta(save, saving);
    workshop?.open(item.id);
    openChildDialog('#appearance', '#result', $('#cozy-result-try'));
  }, domOptions);
  for (const [button, dialog] of [['calendar-open', '#calendar'], ['appearance-open', '#appearance'], ['win-cycle-open', '#cycle-info'], ['level-picker-open', '#level-picker']])
    $(`#${button}`).addEventListener('click', () => {
      if (dialog === '#appearance') workshop?.open();
      openDialog(dialog);
      renderMeta(save, saving);
      if (dialog === '#appearance') { workshop?.render(); markWorkshopSeen(); }
    }, domOptions);
  function openWallet(back?: () => void) {
    if (!casual) { openHelpers(); return; }
    renderRewardOffers();
    openDialog('#coins-dialog', false, back);
  }
  $('#wallet-open').addEventListener('click', () => {
    if ($<HTMLDialogElement>('#coins-dialog').open) return;
    if ($<HTMLDialogElement>('#campaign-lives').open) openWallet(openLives);
    else if ($<HTMLDialogElement>('#result').open) openWallet(() => outcome());
    else openWallet();
  }, domOptions);
  $('#helpers-coins-open').addEventListener('click', () => {
    if (!casual) { openWallet(); return; }
    renderRewardOffers();
    // The helper sheet is already rendered. Preserve its ancestor, scroll and
    // opener rather than re-entering it as an unrelated top-level sheet.
    openChildDialog('#coins-dialog', '#helpers', $('#helpers-coins-open'));
  }, domOptions);
  $('#privacy-copy').innerHTML = privacyPolicy;
  $('#privacy-open').addEventListener('click', () => openChildDialog('#privacy-dialog', '#settings', $('#privacy-open')), domOptions);
  $('#appearance-settings').addEventListener('click', () => {
    renderMeta(save, saving);
    workshop?.open();
    openChildDialog('#appearance', '#settings', $('#appearance-settings'));
    markWorkshopSeen();
  }, domOptions);
  $('#apply-unlock').addEventListener('click', async () => {
    const choice = unlockChoice; if (!choice || saving || !cosmeticUnlocked(save, choice)) return;
    try { await write(next => { if (choice === 'palette') next.settings.palette = 'ink'; else next.settings.cardBack = 'diamonds'; }); scene?.sync(); game?.loop.wake(); }
    catch { message('Оформление не сохранилось. Попробуйте ещё раз.', true); }
  }, domOptions);
  document.addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button,summary');
    if (button && !button.disabled) runtime.play('ui');
  }, domOptions);
  $('#chapter-prev').addEventListener('click', () => { if (chapterPage > 0) { chapterPage--; renderHome(); } }, domOptions);
  $('#chapter-next').addEventListener('click', () => { if (chapterPage < Math.ceil(CAMPAIGN_LENGTH / 20) - 1) { chapterPage++; renderHome(); } }, domOptions);
  $('#level-grid').addEventListener('click', event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-level]');
    if (!sequentialCampaign && button && !button.disabled) void openLevel(Number(button.dataset.level));
  }, domOptions);
  function advanceResult(skipAd = false) {
    if (saving || serviceBusy || store.needsRecovery || save.attempt.board.phase !== 'won') return;
    const level = nextCampaignLevel();
    if (save.attempt.daily || level === undefined) goHome();
    else void openLevel(level, false, true, undefined, undefined, skipAd);
  }
  nextLevelButton.addEventListener('click', () => {
    if (!startRewardClaim()) advanceResult();
  }, domOptions);
  if (dailyBonusEnabled) {
    async function showDailyBonus(fromHelpers = false, back?: () => void) {
      if (saving || serviceBusy) return;
      try {
        const round = await write(next => {
          const now = Date.now();
          syncRetention(next, now);
          return openDailyBonusRound(next, now, crypto.randomUUID(), randomJokerColumn, dailyBonusCatalog);
        });
        if (round || save.dailyBonus) {
          if (fromHelpers) openChildDialog('#daily-bonus-dialog', '#helpers', $('#context-bonus-open'));
          else openDialog('#daily-bonus-dialog', false, back);
          renderDailyBonus();
        }
      } catch { message('Не удалось открыть ежедневный бонус.', true); }
    }
    openNotificationBonus = showDailyBonus;
    $('#collection-inbox-bonus').addEventListener('click', () => { void showDailyBonus(false, returnToInbox()); }, domOptions);
    $('#daily-bonus-open').addEventListener('click', () => { void showDailyBonus(); }, domOptions);
    $('#context-bonus-open').addEventListener('click', () => { void showDailyBonus(true); }, domOptions);
    $('#daily-bonus-new').addEventListener('click', async () => {
      if (saving || serviceBusy || !dailyBonusState(save, Date.now()).canStartRound) return;
      try {
        await write(next => openDailyBonusRound(next, Date.now(), crypto.randomUUID(), randomJokerColumn, dailyBonusCatalog));
      } catch { message('Не удалось открыть бонус дня.', true); }
    }, domOptions);
    $('#daily-bonus-claim').addEventListener('click', async () => {
      if (saving || !save.dailyBonus) return;
      const id = save.dailyBonus.roundId, origin = $('#daily-bonus-claim').getBoundingClientRect(), previousSave = save;
      try {
        const granted = await write(next => {
          const now = Date.now();
          syncRetention(next, now);
          const prize = claimDailyBonus(next, id, now);
          if (!prize) return;
          if (notificationExperience) qualifyNotificationGuide(next, now);
          recordTaskSignal(next, now, { id: `bonus:${id}`, kind: 'CollectDailyBonuses', channel: 'daily-bonus', amount: 1 });
          if (prize.kind === 'Coins') recordTaskSignal(next, now, { id: `bonus-coins:${id}`, kind: 'EarnCoins', channel: 'wallet', amount: prize.quantity });
          return prize;
        }, economy('daily_bonus', 'free'));
        if (granted) {
          $('#daily-bonus-status').textContent = casual ? 'Приз получен' : bonusClaimMessage(granted);
          if (casual) presentRewardDeltas('#daily-bonus-dialog', origin, previousSave);
          else message(bonusClaimMessage(granted));
        }
      } catch {
        const error = $('#daily-bonus-error');
        error.textContent = 'Не удалось сохранить награду.'; error.hidden = false;
      }
    }, domOptions);
  }
  if (CAMPAIGN_META) {
    $('#cycle-next-circle').addEventListener('click', () => {
      acknowledgeStreakCircle(save);
      renderMeta(save, saving || serviceBusy);
    }, domOptions);
    $('#cycle-claim').addEventListener('click', () => {
      if (saving || serviceBusy) return;
      const expected = save.meta?.winStreak?.claimed ?? 0;
      const origin = $('#cycle-claim').getBoundingClientRect(), earlier = save;
      void write(next => claimWinStreak(next, expected), economy('win_streak')).then(granted => {
        if (granted) { runtime.play('cozy-seal', 'ui'); presentRewardDeltas('#cycle-info', origin, earlier); }
      }).catch(() => message('Не удалось сохранить награду.', true));
    }, domOptions);
    const taskDialog = $<HTMLDialogElement>('#daily-tasks-dialog');
    const paintWeeklyChest = createLaretsChestPainter();
    $('#task-chest-open').addEventListener('click', () => {
      const key = Object.keys(save.dailyTasks?.inventory.weeklyChests ?? {})[0];
      if (!key || saving || serviceBusy) return;
      const origin = $('#task-chest-open').getBoundingClientRect(), earlier = save;
      void write(next => openWeeklyChest(next, key), economy('weekly_chest')).then(prize => {
        if (!prize) return;
        runtime.play('cozy-chest', 'ui');
        if (!taskDialog.open) return;
        const result = $('#task-chest-prize');
        result.hidden = false;
        const art = document.createElement('img'); art.alt = ''; art.src = laretsOpen;
        const label = document.createElement('strong'); label.textContent = 'В сундуке · ' + prizeLabel(prize);
        result.replaceChildren(art, label);
        if (collectionHome && !reducedMotion() && !document.hidden) {
          const film = document.createElement('canvas'); film.width = 240; film.height = 233;
          film.setAttribute('aria-hidden', 'true');
          result.prepend(film);
          const start = performance.now();
          const step = (now: number) => {
            const frame = Math.floor((now - start) / 28);
            if (frame >= 21 || !film.isConnected || !taskDialog.open || document.hidden || reducedMotion()) { film.remove(); return; }
            paintWeeklyChest(film, Math.max(0, frame));
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }
        presentRewardDeltas('#daily-tasks-dialog', origin, earlier);
      }).catch(() => message('Не удалось открыть сундук.', true));
    }, domOptions);
  }
  if (TASKS_PREVIEW) {
    async function openDailyTasks(back?: () => void) {
      if (saving || serviceBusy || !dailyTasksAvailable(save)) return;
      try {
        await write(next => {
          const now = Date.now();
          scheduleTaskDay(next, now);
          logTaskAction(next, 'DailyLogin', 'login');
          if (notificationExperience && taskRewardState(next, now).readyCount) qualifyNotificationGuide(next, now);
        });
        openDialog('#daily-tasks-dialog', false, back);
        tasksEntering = true;
        try { renderTasks(); } finally { tasksEntering = false; }
      } catch { message('Не удалось открыть задачи.', true); }
    }
    openNotificationTasks = openDailyTasks;
    $('#daily-tasks-open').addEventListener('click', () => { void openDailyTasks(); }, domOptions);
    $('#collection-inbox-tasks').addEventListener('click', () => { void openDailyTasks(returnToInbox()); }, domOptions);
    $('#daily-tasks-weekly').addEventListener('click', () => {
      const week = taskRewardState(save, Date.now()).week;
      if (week && !saving && !serviceBusy) {
        const origin = $('#daily-tasks-weekly').getBoundingClientRect(), previousSave = save;
        void write(next => claimTaskMilestone(next, week.startUtc, 'week'), economy('weekly_milestone')).then(granted => {
          if (granted) presentRewardDeltas('#daily-tasks-dialog', origin, previousSave);
        }).catch(() => message('Не удалось сохранить награду.', true));
      }
    }, domOptions);
  }
  if (showPicture()) {
    for (const [part] of PICTURE_PRICES.entries()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.part = String(part);
      $('#picture-grid').append(button);
      button.addEventListener('click', () => {
        if (saving || serviceBusy) return;
        void write(next => revealPicturePart(next, part), economy('picture_part', 'legacy')).then(opened => {
          if (!casual || !opened || reducedMotion() || !$<HTMLDialogElement>('#picture-dialog').open) return;
          animateActionFeedback(button, 'album-reveal', [
            { background: '#eecf83', opacity: 1 },
            { background: '#f5e3a6', opacity: .3, transform: 'scale(.9)', offset: .66 },
            { background: 'transparent', opacity: 1, transform: 'none' },
          ], 370);
        }).catch(() => message('Не удалось сохранить фрагмент.', true));
      }, domOptions);
    }
    for (const selector of ['#picture-home', '#picture-result']) $(selector).addEventListener('click', () => { void showPictureDialog(); }, domOptions);
    $('#picture-dialog').addEventListener('close', () => {
      if (!pictureReturnToResult) return;
      pictureReturnToResult = false;
      if (screen === 'game' && save.attempt.board.phase === 'won' && !dialogs.some(dialog => dialog.open)) outcome();
    }, domOptions);
    for (const selector of ['#picture-close', '#picture-done']) $(selector).addEventListener('click', () => closeDialogs(), domOptions);
    $('#picture-claim').addEventListener('click', () => {
      if (saving || serviceBusy) return;
      const origin = $('#picture-claim').getBoundingClientRect(), previousSave = save;
      void write(next => claimPicture(next, Date.now()), economy('picture', 'legacy'))
        .then(granted => { if (granted) presentRewardDeltas('#picture-dialog', origin, previousSave); })
        .catch(() => message('Не удалось сохранить награду.', true));
    }, domOptions);
  }
  if (rewardOffersEnabled) {
    const select = $<HTMLSelectElement>('#win-video-kind');
    for (const [kind, label] of Object.entries(offerLabels)) select.add(new Option(label, kind));
    select.addEventListener('change', renderRewardOffers, domOptions);
    $('#win-video-claim').addEventListener('click', () => {
      const kind = integratedOffers ? selectedWinMultiplier(save, deal) : select.value as WinOffer;
      if (kind) void requestRewardOffer(kind, '#result');
    }, domOptions);
    $('#shop-free-claim').addEventListener('click', async () => {
      if (!integratedOffers || saving || serviceBusy) return;
      const origin = $('#shop-free-claim').getBoundingClientRect();
      try {
        const claimed = await write(next => {
          const before = next.profile.coins;
          if (!claimShopCoins(next, deal, Date.now(), casual)) return false;
          logTaskAction(next, 'EarnCoins', 'wallet', next.profile.coins - before);
          return true;
        }, economy('wallet_free', 'free'));
        if (casual && claimed) playPrizeFlight(origin, $('#wallet-open'), prizeIcon('Coins'));
      }
      catch { message('Не удалось сохранить выдачу монет.', true); }
    }, domOptions);
    $('#shop-video-claim').addEventListener('click', () => { void requestRewardOffer('shop-free-coins', casual ? '#coins-dialog' : '#helpers'); }, domOptions);
    $('#theme-video-claim').addEventListener('click', () => { void requestRewardOffer('rewarded-theme', '#appearance'); }, domOptions);
    $('#definition-refill').addEventListener('click', () => {
      if (!productOfferEnabled || saving || serviceBusy || definitionCount(save) !== 0) return;
      offerFact({ trigger: OfferTrigger.OutOfBooster, booster: 'definition', resource: 'definition', key: 'definition-empty' });
      openHelpers(undefined, false, 'definition');
    }, domOptions);
    $('#definition-use').addEventListener('click', async () => {
      const id = definitionCardId;
      if (!id || saving || serviceBusy) return;
      try {
        const word = await write(next => {
          const related = revealRelatedWord(next, deal, id);
          if (related) {
            logTaskAction(next, 'UseDefinitions', 'helper');
            useHelper(next, 'definition', 'earned');
          }
          return related;
        }, economy('definition'));
        if (definitionCardId !== id || !$<HTMLDialogElement>('#inspect-dialog').open) return;
        const hint = $('#definition-related');
        hint.textContent = word ? `Связанное слово · ${word}` : 'Откройте ещё одну карту этой темы.';
        hint.hidden = false;
        if (word) {
          const button = $<HTMLButtonElement>('#definition-use');
          button.textContent = `Связанное слово · ${definitionCount(save)}`;
          button.disabled = definitionCount(save) === 0;
          $('#definition-refill').hidden = !productOfferEnabled || !button.disabled || Boolean(save.attempt.daily);
        }
      } catch { message('Не удалось сохранить расход заряда.', true); }
    }, domOptions);
  }
  $('#result-home').addEventListener('click', goHome, domOptions);
  $('#levels-open').addEventListener('click', async () => {
    if (!casual) { goHome(); return; }
    if (screen !== 'game' || saving || serviceBusy || store.needsRecovery) return;
    const level = deal.campaignLevel;
    serviceBusy = true;
    goHome();
    try { await showTransitionAd(level, 'menu'); }
    finally { serviceBusy = false; if (alive) renderHome(); }
  }, domOptions);
  $('#switch-confirm').addEventListener('click', () => {
    const level = requestedLevel, exact = requestedSourceDeal;
    requestedLevel = undefined; requestedSourceDeal = undefined;
    if (level) void openLevel(level, true, !exact, undefined, exact);
  }, domOptions);
  $('#menu').addEventListener('click', () => { $<HTMLDetailsElement>('#pause-options').open = screen === 'home'; openDialog('#settings'); }, domOptions);
  $('#pause-options').addEventListener('toggle', () => { const expanded = $<HTMLDetailsElement>('#pause-options').open;
    $('#pause-options summary').textContent = expanded && screen === 'game' ? 'Назад' : 'Настройки';
    $('#pause-title').textContent = expanded ? 'Настройки' : screen === 'home' ? 'Настройки' : 'Пауза';
  }, domOptions);
  $('#joker').addEventListener('click', () => {
    if (deal.training !== 'joker' && deal.campaignLevel !== undefined && !seenTutorial(save,'joker-used') && !seenTutorial(save,'intro:joker') && maybeIntroduceRule('joker')) return;
    if (!save.profile.jokers && !freeJokerPractice(save, deal)) { openHelpers('joker'); return; }
    const active = $('#joker').getAttribute('aria-pressed') !== 'true'; setInspect(false); scene?.setJoker(active, currentLesson()?.jokerColumn); renderHud(); showGuidance();
    message('');
  }, domOptions);
  $('#buy-joker').addEventListener('click', async () => {
    if (serviceBusy || saving || !helperUnlocked(save, 'joker', deal)) return;
    try {
      if (await write(next => buyTaskHelper(next, 'joker'), economy('joker', 'coins'))) {
        helperBought('joker');
      } else if (save.profile.coins < BALANCE.helperPrices.joker) {
        offerFact({ trigger: OfferTrigger.OutOfCoins, resource: 'joker', key: `short-joker-${save.profile.coins}` });
      }
    }
    catch { message('Не удалось сохранить покупку. Попробуйте ещё раз.', true); }
    renderHud();
  }, domOptions);
  $('#undo').addEventListener('click', () => { if (!save.profile.undos && !freeUndoPractice(save, deal)) openHelpers('undo'); else void execute({ type: 'undo' }); }, domOptions);
  $('#inspect').addEventListener('click', () => { setInspect(!inspectMode); showGuidance(); }, domOptions);
  function requestRestart(confirm = false) {
    localeRestartAttempt = undefined;
    const hasBonus = bonusKinds.some(kind => pilesFor(save.attempt.board, kind).length > pilesFor(deal.initial, kind).length);
    const changedLayout = quoteLayoutRetry(save);
    if (save.attempt.board.phase !== 'won' && (confirm || save.attempt.telemetry?.started || hasBonus || changedLayout)) {
      const start = changedLayout ? 'Начнётся новый расклад этого уровня.' : 'Карты вернутся на исходные места.';
      $('#restart-confirm-copy').textContent = `${start} Потраченные помощники не восстановятся.${hasBonus ? ' Дополнительные места закроются.' : ''}${save.attempt.daily ? '' : stagedStreak(save) ? save.attempt.board.phase === 'exhausted' && streakStatus(save).progress ? ' Текущая ступень серии обнулится. Готовые награды сохранятся.' : '' : ' Текущие отметки пяти побед сбросятся.'}${boardRules(save.attempt.board) < boardRules(deal.initial) ? ' В новой партии тему сначала нужно перенести в верхний слот.' : ''}`;
      openDialog('#restart-confirm');
    }
    else void replay();
  }
  $('#restart').addEventListener('click', () => requestRestart(), domOptions);
  $('#dead-end-restart').addEventListener('click', () => requestRestart(true), domOptions);
  for (const [action, button] of [['undo', 'undo'], ['joker', 'joker'], ['restore', 'stock-recovery-button'],
    ['shuffle', 'proof-shuffle'], ['foundation', 'bonus-foundation'], ['tableau', 'bonus-tableau']]) {
    $(`#dead-end-${action}`).addEventListener('click', () => {
      if (!$(`#dead-end-${action}`).hidden && !$('#dead-end').hidden) $<HTMLButtonElement>(`#${button}`).click();
    }, domOptions);
  }
  if (LOCALE_PREVIEW) {
    $('#card-language').addEventListener('change', event => {
      const language = (event.target as HTMLSelectElement).value;
      if (language !== 'ru' && language !== 'en' || saving || serviceBusy) return;
      void write(next => { next.settings.contentLanguage = language; }).catch(() => message('Не удалось сохранить язык.', true));
    }, domOptions);
    $('#locale-restart').addEventListener('click', () => {
      if (saving || serviceBusy || !canSwitchCardLanguage(deal)) return;
      localeRestartAttempt = save.attempt.id;
      $('#restart-confirm-copy').textContent = 'Начнётся новая раздача с выбранным языком. Поле и история ходов этой попытки будут заменены.';
      openDialog('#restart-confirm');
    }, domOptions);
    $('#restart-confirm').addEventListener('close', () => { localeRestartAttempt = undefined; }, domOptions);
  }
  $('#restart-confirm-yes').addEventListener('click', async () => {
    const expected = localeRestartAttempt;
    localeRestartAttempt = undefined;
    if (!expected) { void replay(); return; }
    if (!LOCALE_PREVIEW || saving || serviceBusy || expected !== save.attempt.id || !canSwitchCardLanguage(deal) || !campaignDeals[80]) return;
    const oldDeal = deal, target = campaignDeals[80];
    closeDialogs();
    serviceBusy = true;
    runtime.activity.setBlocked('level-transition', true);
    try {
      transitionPresentation = {};
      await write(next => {
        if (next.attempt.id !== expected || next.attempt.dealId !== oldDeal.id) return false;
        const selected = localizedCampaignDeal(next, target);
        if (selected.id === oldDeal.id) return false;
        beginDeal(next, selected, crypto.randomUUID(), oldDeal);
        return true;
      });
    } catch { message('Не удалось сохранить новую раздачу.', true); }
    finally {
      if (!store.needsRecovery) transitionPresentation = undefined;
      serviceBusy = false;
      if (ready) runtime.activity.setBlocked('level-transition', false);
    }
  }, domOptions);
  $('#replace-daily-yes').addEventListener('click', () => { void activateMode('daily', false, true); }, domOptions);
  $('#replay').addEventListener('click', () => { void replay(); }, domOptions);
  async function startLayoutRetry(quote: NonNullable<ReturnType<typeof quoteAdaptiveRetry>>, ordinary: boolean) {
    if (!alive || !ready || saving || serviceBusy || store.needsRecovery) return;
    serviceBusy = true; closeDialogs(); runtime.activity.setBlocked('level-transition', true);
    try {
      transitionPresentation = {};
      const status = await write(next => commitAdaptiveRetry(next, quote, crypto.randomUUID(), Date.now(), ordinary ? quoteLayoutRetry : quoteAdaptiveRetry), { source: 'retry', method: 'earned' });
      if (status === 'started') {
        clearTimeout(workerDeadline); workerDeadline = undefined; worker?.terminate(); worker = undefined;
        clearTimeout(outcomeTimer); clearTimeout(guideTimer); activeHint = undefined; setInspect(false);
        offerFact({ trigger: OfferTrigger.LevelStarted, key: 'start' });
      } else if (status === 'lives') {
        blockedLifeLevel = ordinary ? undefined : quote.level; retryLifeRestart = ordinary; openLives();
      } else if (save.attempt.board.phase === 'playing') showGame();
      else outcome();
    } catch {
      if (save.attempt.board.phase === 'playing') {
        showGame(); message('Не удалось сохранить новый расклад. Попробуйте ещё раз.', true); return;
      }
      outcome();
      $('#result-continue-error').textContent = store.needsRecovery ? 'Проверьте, сохранилась ли новая попытка.' : 'Не удалось сохранить новую попытку. Попробуйте ещё раз.';
      $('#result-continue-error').hidden = false;
    } finally {
      if (!store.needsRecovery) transitionPresentation = undefined;
      serviceBusy = false;
      if (ready) runtime.activity.setBlocked('level-transition', false);
      if (alive) { renderHud(); renderHome(); }
    }
  }
  $('#result-new-attempt').addEventListener('click', () => {
    const quote = quoteAdaptiveRetry(save);
    if (quote) void startLayoutRetry(quote, false);
  }, domOptions);
  $('#result-redeal').addEventListener('click', () => {
    if (casual) { void replay(true); return; }
    const alternate = campaignRedeal(save.attempt);
    if (alternate?.campaignLevel !== undefined && !store.needsRecovery)
      void openLevel(alternate.campaignLevel, true, false, { attemptId: save.attempt.id, dealId: alternate.id });
  }, domOptions);
  $('#result-undo').addEventListener('click', () => { if (!save.profile.undos) openHelpers('undo'); else { closeDialogs(); execute({ type: 'undo' }); } }, domOptions);
  for (const [id, key] of [['sfx', 'sfx'], ['haptics', 'haptics'], ['reduced', 'reducedMotion']] as const) {
    $<HTMLInputElement>(`#${id}`).addEventListener('change', async event => {
      const value = (event.target as HTMLInputElement).checked;
      try { await write(next => { next.settings[key] = value; }); runtime.setMute(!save.settings.sfx); runtime.setHaptics(save.settings.haptics); } catch { message('Настройки не сохранились', true); }
      renderHud();
    }, domOptions);
  }
  $('#hint').addEventListener('click', () => {
    if (workerDeadline || saving || runtime.activity.isBlocked()) return;
    if (inspectMode) setInspect(false);
    const repeat = repeatHint();
    if (availableHintCharges(save) === 0 && !freeHintDemo(save, deal) && !repeat) {
      offerFact({ trigger: OfferTrigger.OutOfBooster, booster: 'hint', resource: 'hint', key: 'hint-empty' });
      openHelpers('hint'); return;
    }
    if (repeat) {
      message('');
      if (deal.training === 'hint' && currentLesson()?.action) showGuidance();
      else { renderer.loop.wake(); scene?.hint(repeat); }
      return;
    }
    scene?.cancel(); message('');
    const hintWorker = worker ??= new Worker(new URL('./game/hint.worker.ts', import.meta.url), { type: 'module' });
    const requestId = ++hintSequence;
    hintWorker.onmessage = async (event: MessageEvent<HintResponse>) => {
      const hint = event.data;
      if (!alive || !pendingHint || hint.requestId !== pendingHint.requestId || hint.attemptId !== pendingHint.attemptId || hint.dealId !== pendingHint.dealId || hint.revision !== pendingHint.revision) return;
      clearTimeout(workerDeadline); workerDeadline = undefined; pendingHint = undefined;
      if (hint.revision !== save.revision || hint.attemptId !== save.attempt.id || hint.dealId !== deal.id || runtime.activity.isBlocked()) { renderHud(); return; }
      if (hint.status !== 'SOLVED') {
        const recovery = save.attempt.undo.length && save.profile.undos > 0 ? ' Можно отменить предыдущий ход.' : '';
        message(hint.status === 'UNSOLVABLE' ? 'Решения без помощников нет. Подсказка не потрачена.' + recovery
          : hint.status === 'UNKNOWN' ? 'Не удалось найти продолжение. Подсказка не потрачена.' : 'Сейчас подходящей подсказки нет');
        renderHud(); return;
      }
      if (!await execute({ type: 'hint', revision: hint.revision, action: hint.action })) return;
      activeHint = { key: boardKey(save.attempt.board), action: hint.action };
      renderHud();
      message('');
      if (deal.training === 'hint' && currentLesson()?.action) showGuidance();
      else { renderer.loop.wake(); scene?.hint(hint.action); }
    };
    hintWorker.onerror = () => { if (!alive || worker !== hintWorker) return; clearTimeout(workerDeadline); workerDeadline = undefined; pendingHint = undefined; hintWorker.terminate(); worker = undefined; message('Не удалось подготовить подсказку', true); renderHud(); };
    workerDeadline = setTimeout(() => { if (!alive || worker !== hintWorker || pendingHint?.requestId !== requestId) return; hintWorker.terminate(); worker = undefined; workerDeadline = undefined; pendingHint = undefined; message('Поиск занял слишком много времени. Подсказка не потрачена.', true); renderHud(); }, 5000);
    pendingHint = { requestId, revision: save.revision, attemptId: save.attempt.id, dealId: deal.id };
    const request: HintRequest = { ...pendingHint, board: save.attempt.board, deal };
    hintWorker.postMessage(request); renderHud();
  }, domOptions);
  for (const [helper, target] of [['hint','hint'], ['undo','undo'], ['joker','joker'], ['shuffle','proof-shuffle'], ['words','inspect'], ['foundation','bonus-foundation'], ['tableau','bonus-tableau']] as const) {
    $('#helper-use-' + helper).addEventListener('click', () => {
      renderHelperActions();
      if ($<HTMLButtonElement>('#helper-use-' + helper).disabled) return;
      closeDialogs();
      if (helper === 'words' && inspectMode) return;
      $<HTMLButtonElement>('#' + target).click();
    }, domOptions);
  }
  $('#helper-play').addEventListener('click', () => { closeDialogs(); $<HTMLButtonElement>('#home-play').click(); }, domOptions);
  $('#helpers-open').addEventListener('click', () => {
    runtime.pulse('button'); offerFact({ trigger: OfferTrigger.Manual, key: 'manual-wallet' }); openHelpers(undefined, true);
  }, domOptions);
  $('#proof-shuffle').addEventListener('click', () => {
    if (!canShuffle(save, deal) || saving || serviceBusy) return;
    if (deal.shufflePolicy) openDialog('#shuffle-warning');
    else void requestShuffle();
  }, domOptions);
  $('#shuffle-confirm').addEventListener('click', () => {
    if (!deal.shufflePolicy || !$<HTMLDialogElement>('#shuffle-warning').open) return;
    closeDialogs();
    void requestShuffle();
  }, domOptions);
  async function requestShuffle() {
    if (!ready || saving || serviceBusy || screen !== 'game' || runtime.activity.isBlocked() || !canShuffle(save, deal)) return;
    const preset = releaseProfile && !seenTutorial(save, lessonMarker('shuffle-used'))
      ? openingShuffleProof(save.attempt.board, deal) : undefined;
    const request: ShuffleRequest = {
      attemptId: save.attempt.id, dealId: deal.id, revision: save.revision, board: save.attempt.board, deal,
      seed: preset?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0],
    };
    runtime.activity.setBlocked('shuffle', true);
    renderHud();
    try {
      const proof = await new Promise<BoardCommand[] | null>(resolve => {
        const worker = new Worker(new URL('./game/shuffle.worker.ts', import.meta.url), { type: 'module' });
        const finish = (route: BoardCommand[] | null) => {
          clearTimeout(deadline); worker.terminate(); cancelShuffle = undefined; resolve(route);
        };
        const deadline = setTimeout(() => finish(null), 3500);
        cancelShuffle = () => finish(null);
        worker.onmessage = (event: MessageEvent<BoardCommand[] | null>) => finish(event.data);
        worker.onerror = () => finish(null);
        worker.postMessage(request);
      });
      if (!alive || screen !== 'game' || runtime.activity.getBlockReasons().some(reason => reason !== 'shuffle')) return;
      if (!proof) { message('Не удалось найти выигрышный порядок колоды.', true); return; }
      if (!await write(next => {
        const accepted = commitShuffle(next, deal, request, proof);
        if (accepted) {
          logTaskAction(next, 'UseShuffles', 'helper');
          useHelper(next, 'shuffle', deal.shuffleCost === 'charge' ? 'earned' : 'free');
          if (releaseProfile) {
            markTutorial(next, lessonMarker('shuffle-used'));
            if (preset) recordTeachingAction(next, deal, true, false);
          }
        }
        return accepted;
      }, economy('shuffle'))) return;
      scene?.sync();
      if (!runtime.activity.getBlockReasons().some(reason => reason !== 'shuffle')) {
        renderer.loop.wake();
        scene?.animateStockShuffle();
      }
    } catch { if (alive) message('Не удалось перемешать колоду.', true); }
    finally {
      cancelShuffle?.(); runtime.activity.setBlocked('shuffle', false);
      if (alive) renderHud();
    }
  }
  const bonusDialog = $<HTMLDialogElement>('#bonus-offer');
  let bonusPressedButton: HTMLButtonElement | null = null;
  const bonusControl = (event: Event) => (event.target as Element).closest<HTMLButtonElement>('button');
  bonusDialog.addEventListener('pointerdown', event => {
    if (event.isPrimary) bonusPressedButton = bonusControl(event);
  }, domOptions);
  bonusDialog.addEventListener('pointercancel', () => { bonusPressedButton = null; }, domOptions);
  bonusDialog.addEventListener('click', event => {
    const control = bonusControl(event);
    // The opener may be activated on pointerup for touch. Its compatibility
    // click can hit the newly opened modal without a press in that modal.
    if (event.detail > 0 && control && control !== bonusPressedButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    bonusPressedButton = null;
  }, { ...domOptions, capture: true });
  const helpersDialog=$<HTMLDialogElement>('#helpers');
  const helperControl=(event:Event)=>(event.target as Element).closest<HTMLButtonElement>('button');
  helpersDialog.addEventListener('pointerdown',event=>{if(event.isPrimary)helperPressedButton=helperControl(event);},domOptions);
  helpersDialog.addEventListener('pointercancel',()=>{helperPressedButton=null;},domOptions);
  helpersDialog.addEventListener('click',event=>{
    const control=helperControl(event);
    // A dock pointerup can open this sheet before the compatibility click.
    if(event.detail>0&&control&&control!==helperPressedButton){event.preventDefault();event.stopImmediatePropagation();}
    helperPressedButton=null;
  },{...domOptions,capture:true});
  for (const kind of bonusKinds) {
    $(`#bonus-${kind}`).addEventListener('click', () => {
      if (!ready || saving || serviceBusy || store.needsRecovery || runtime.activity.isBlocked()) return;
      bonusSelection = { kind, attemptId: save.attempt.id };
      if (!selectedBonus()) return;
      $('#bonus-title').textContent = kind === 'foundation' ? 'Слот для темы' : 'Дополнительный столбец';
      $('#bonus-copy').textContent = kind === 'foundation'
        ? 'Соберите ещё одну тему одновременно. Слот открыт до конца этой попытки.'
        : 'Перекладывайте сюда карты и группы. Столбец открыт до конца этой попытки.';
      $('#bonus-error').hidden = true;
      renderBonusSheet();
      bonusPressedButton = null;
      openDialog('#bonus-offer');
    }, domOptions);
  }
  $('#bonus-buy').addEventListener('click', async () => {
    const selection = bonusSelection, offer = selectedBonus();
    if (!selection || !offer || saving || serviceBusy) return;
    try {
      if (await write(next => {
        const purchased = purchaseBonusSlot(next, deal, selection.attemptId, selection.kind);
        if (purchased) useHelper(next, bonusPlacements[selection.kind], 'coins', offer.coins);
        return purchased;
      }, economy(bonusPlacements[selection.kind], 'coins'))) {
        closeDialogs(); scene?.sync(); game?.loop.wake(); showGuidance();
      }
    } catch {
      if (store.needsRecovery) { closeDialogs(); message('Проверяем сохранение покупки.', true); }
      else { $('#bonus-error').textContent = 'Покупка не сохранилась. Попробуйте ещё раз.'; $('#bonus-error').hidden = false; }
    }
  }, domOptions);
  $('#bonus-video').addEventListener('click', () => {
    if (bonusSelection && selectedBonus()) void rewarded(bonusPlacements[bonusSelection.kind]);
  }, domOptions);
  $('#bonus-credit').addEventListener('click', async () => {
    const selection = bonusSelection, source = deal;
    if (!selection || !selectedBonus() || saving || serviceBusy) return;
    try {
      if (await write(next => {
        const used = useBonusSlotCredit(next, source, selection.attemptId, selection.kind);
        if (used) useHelper(next, bonusPlacements[selection.kind], 'earned');
        return used;
      }, economy(bonusPlacements[selection.kind]))) {
        closeDialogs(); scene?.sync(); game?.loop.wake(); showGuidance();
      }
    } catch { $('#bonus-error').textContent = 'Не удалось сохранить слот. Он остался в запасе.'; $('#bonus-error').hidden = false; }
  }, domOptions);
  for (const helper of ['hint', 'undo'] as const) {
    $(`#buy-${helper}`).addEventListener('click', async () => {
      if (serviceBusy || saving) return;
      try {
        const bought = await write(next => buyTaskHelper(next, helper), economy(helper, 'coins'));
        if (!bought && save.profile.coins < BALANCE.helperPrices[helper])
          offerFact({ trigger: OfferTrigger.OutOfCoins, resource: helper, key: `short-${helper}-${save.profile.coins}` });
        if (bought) { runtime.pulse('button'); helperBought(helper); }
      } catch { message('Не удалось сохранить покупку. Попробуйте ещё раз.', true); }
      renderHud();
    }, domOptions);
    $(`#video-${helper}`).addEventListener('click', () => { void rewarded(helper); }, domOptions);
  }
  scheduleRecoveryClock();
  function renderLives() {
    const data = save.campaignLives;
    const count = data?.remaining ?? LIVES_RULES.max;
    const home = $('#campaign-lives-open');
    home.hidden = !LIVES_PREVIEW;
    const legacy = legacyLiveOpsRewards(save);
    $('#campaign-liveops-open').hidden = !LIVEOPS_PREVIEW && !legacy.length;
    const eventEntry = $('#campaign-liveops-open');
    eventEntry.textContent = LIVEOPS_PREVIEW ? 'События кампании' : 'Награды прошлых событий · ' + legacy.length;
    if (casual) {
      eventEntry.setAttribute('aria-label', eventEntry.textContent);
      eventEntry.replaceChildren(casualIcon('medal'), document.createTextNode('События · ' + legacy.length));
    }
    if (casual) {
      home.replaceChildren(casualIcon('heart'), Object.assign(document.createElement('strong'), { textContent: String(count) }),
        Object.assign(document.createElement('span'), { textContent: '+' }));
      home.setAttribute('aria-label', `Жизни: ${count} из ${LIVES_RULES.max}. Пополнить`);
    } else home.textContent = `Жизни · ${count} из ${LIVES_RULES.max}`;
    $('#campaign-lives-status').textContent = count ? `Жизни · ${count} из ${LIVES_RULES.max}` : 'Для новой партии нужна жизнь.';
    const seconds = data?.refillAt !== undefined ? Math.max(0, Math.ceil((data.refillAt - Date.now()) / 1000)) : undefined;
    showCountdown($('#campaign-lives-timer'), data?.refillAt, 'Следующая жизнь');
    if (casual) {
      const secondsText = seconds === undefined ? '' : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
      if (secondsText) home.append(Object.assign(document.createElement('small'), { textContent: secondsText }));
      $('#campaign-lives-timer').hidden = seconds === undefined;
      $('#campaign-lives-status').replaceChildren(...Array.from({ length: LIVES_RULES.max }, (_, index) =>
        casualIcon('heart', index < count ? 'life-pip' : 'life-pip spent')));
      $('#campaign-lives-status').setAttribute('aria-label', count ? `Жизни: ${count} из ${LIVES_RULES.max}` : 'Для новой партии нужна жизнь');
      $('#campaign-lives-title').textContent = 'Жизни';
      $('#campaign-life-coin').replaceChildren(document.createTextNode('+1 жизнь · '), casualIcon('coin'), document.createTextNode(String(LIVES_RULES.coinPrice)));
      $('#campaign-life-coin').setAttribute('aria-label', '+1 жизнь за ' + LIVES_RULES.coinPrice + ' монет');
      $('#campaign-life-video').textContent = '+1 жизнь';
      markVideoAction($('#campaign-life-video'));
      $('#campaign-life-video').setAttribute('aria-label', 'Реклама: +1 жизнь');
    }

    $<HTMLButtonElement>('#campaign-life-coin').disabled = saving || serviceBusy || count >= LIVES_RULES.max || save.profile.coins < LIVES_RULES.coinPrice;
    const credit = $<HTMLButtonElement>('#campaign-life-credit');
    credit.hidden = !data?.earnedCredits;
    credit.disabled = count >= LIVES_RULES.max || saving || serviceBusy;
    $<HTMLButtonElement>('#campaign-life-video').disabled = !livesVideoApproved() || !ads.status.rewarded || count >= LIVES_RULES.max ||
      Boolean(data?.pending) || saving || serviceBusy || Boolean(save.attempt.daily);
    $('#campaign-life-recovery').hidden = !data?.pending;
    $('#campaign-life-retry').hidden = !count || (!retryLifeRestart && blockedLifeLevel === undefined);
  }
  function openLives() {
    if (!LIVES_PREVIEW) return;
    renderLives(); openDialog('#campaign-lives');
    if (save.campaignLives?.pending && !lifeVideoInFlight) void ads.recover();
  }
  const recoveryHudTick = LIVES_PREVIEW || RECOVERY_GAMEPLAY ? setInterval(() => {
    if (!alive) return;
    if (screen === 'game' && save.attempt.unlimited && !save.attempt.unlimited.expired) renderUnlimitedTime();
    if (!LIVES_PREVIEW) return;
    const at = save.campaignLives?.refillAt;
    if (!saving && at !== undefined && Date.now() >= at) {
      void write(next => refreshCampaignLives(next, Date.now()), economy('life_timer', 'free')).catch(() => undefined);
    } else if (casual && screen === 'home' || $<HTMLDialogElement>('#campaign-lives').open) renderLives();
  }, 1000) : undefined;
  $('#campaign-lives-open').addEventListener('click', openLives, domOptions);
  for (const [selector, method] of [['#campaign-life-coin', 'coins'], ['#campaign-life-credit', 'credit']] as const) {
    $(selector).addEventListener('click', async () => {
      if (!LIVES_PREVIEW || saving || serviceBusy) return;
      const revision = save.revision, origin = $(selector).getBoundingClientRect();
      try {
        const refilled = await write(next => refillCampaignLife(next, { revision, method, now: Date.now() }), economy('life_refill', method === 'coins' ? 'coins' : 'earned'));
        renderLives();
        if (casual && refilled) {
          const heart = [...$('#campaign-lives-status').querySelectorAll<HTMLElement>('.life-pip:not(.spent)')].at(-1);
          if (heart) playPrizeFlight(origin, heart, casualIcon('heart'));
        }
      }
      catch { message('Не удалось сохранить жизнь.', true); }
    }, domOptions);
  }
  $('#campaign-life-retry').addEventListener('click', () => {
    if (!LIVES_PREVIEW || saving || serviceBusy) return;
    const level = blockedLifeLevel, restart = retryLifeRestart;
    blockedLifeLevel = undefined; retryLifeRestart = false;
    closeDialogs();
    if (restart) void replay(); else if (level !== undefined) void openLevel(level, true);
  }, domOptions);
  $('#campaign-life-video').addEventListener('click', async () => {
    if (!LIVES_PREVIEW || !livesVideoApproved() || saving || serviceBusy) return;
    const id = crypto.randomUUID(), source = deal.id, click = offerClick('life-refill');
    serviceBusy = true; lifeVideoInFlight = id;
    try {
      if (!await write(next => authorizeLifeVideo(next, Date.now(), id, livesVideoApproved()))) return;
      closeDialogs();
      await showTrackedAd({ kind: 'rewarded', mode: 'campaign', placement: 'life-refill', attempt: id, dealId: source }, click);
      await ads.recover();
    } catch { message('Не удалось подтвердить восстановление жизни.', true); }
    finally {
      lifeVideoInFlight = undefined;
      if (save.campaignLives?.pending?.id === id) await ads.recover();
      serviceBusy = false; if (alive) openLives();
    }
  }, domOptions);
  function eventRewardLabel(reward: EventReward) {
    return (['coins', 'hints', 'undos', 'jokers'] as const).filter(key => (reward[key] ?? 0) > 0)
      .map(key => '+' + reward[key] + ' ' + ({ coins: 'монет', hints: 'подсказок', undos: 'отмен', jokers: 'Джокеров' }[key])).join(' · ');
  }
  function paintLiveOps() {
    if (!LIVEOPS_PREVIEW) {
      const rewards = legacyLiveOpsRewards(save);
      $('#campaign-liveops-list').replaceChildren(...rewards.map(reward => {
        const row = document.createElement('section'), title = document.createElement('h3'), detail = document.createElement('p'), claim = document.createElement('button');
        row.className = 'helper-offer'; row.dataset.event = reward.source;
        title.textContent = reward.title;
        detail.textContent = 'Награда сохранена · ' + reward.progress + '/' + reward.threshold;
        claim.type = 'button'; claim.className = 'secondary'; claim.dataset.claim = reward.id; claim.dataset.eventKey = reward.eventKey;
        claim.textContent = 'Забрать ' + eventRewardLabel(reward.reward);
        claim.disabled = saving || serviceBusy || store.needsRecovery;
        row.append(title, detail, claim); return row;
      }));
      if (!rewards.length) $('#campaign-liveops-list').textContent = 'Все сохранённые награды получены.';
      return;
    }
    const progress = availableEvents(save), list = $('#campaign-liveops-list');
    list.replaceChildren();
    const definitions = new Map(liveOpsDefinitions(Date.now()).map(def => [eventKey(def), def]));
    for (const record of save.events?.events ?? []) {
      if (!Object.hasOwn(liveOpsTitles, record.definition.sourceFeatureId)) continue;
      const key = eventKey(record.definition);
      if (progress.some(item => item.key === key && item.ready.length)) definitions.set(key, record.definition);
    }
    for (const [key, def] of definitions) {
      const row = document.createElement('section'), title = document.createElement('h3'), detail = document.createElement('p');
      const state = progress.find(item => item.key === key);
      row.className = 'helper-offer'; row.dataset.event = def.sourceFeatureId;
      title.textContent = liveOpsTitles[def.sourceFeatureId as LiveOpsSource];
      detail.textContent = `${state?.progress ?? 0} / ${def.milestones.at(-1)!.threshold}`;
      row.append(title, detail);
      for (const target of state?.ready ?? []) {
        const claim = document.createElement('button'); claim.className = 'secondary';
        claim.dataset.claim = target.id; claim.dataset.eventKey = key;
        claim.textContent = 'Забрать ' + eventRewardLabel(target.reward); row.append(claim);
      }
      list.append(row);
    }
  }
  function prewarmLiveOps() {
    const now = Date.now();
    const occurrence = liveOpsDefinitions(now).find(def => def.schedule.start <= now && now < def.schedule.end)?.id;
    if (!occurrence || prewarmedLiveOps === occurrence) return;
    prewarmedLiveOps = occurrence;
    for (const path of ['art/generated/cycle.webp', 'art/generated/coin.webp']) {
      const image = new Image(); image.src = path;
    }
  }
  function openLiveOps(back?: () => void) {
    if (!LIVEOPS_PREVIEW && !legacyLiveOpsRewards(save).length) return;
    if (LIVEOPS_PREVIEW) prewarmLiveOps();
    paintLiveOps(); openDialog('#campaign-liveops', false, back);
  }
  $('#campaign-liveops-open').addEventListener('click', () => openLiveOps(), domOptions);
  $('#collection-inbox-liveops').addEventListener('click', () => openLiveOps(returnToInbox()), domOptions);
  $('#campaign-liveops-list').addEventListener('click', async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button?.dataset.claim || !button.dataset.eventKey || saving || serviceBusy) return;
    const { claim, eventKey: key } = button.dataset;
    const origin = button.getBoundingClientRect(), previousSave = save;
    try {
      const granted = await write(next => LIVEOPS_PREVIEW ? claimMilestone(next, key, claim) : claimLegacyLiveOpsReward(next, key, claim), economy('legacy_event', 'legacy'));
      paintLiveOps();
      if (granted) presentRewardDeltas('#campaign-liveops', origin, previousSave);
    }
    catch { message('Не удалось сохранить награду события.', true); }
  }, domOptions);
  function renderCampaignShop() {
    const layout = storefrontView(save, Date.now(), storefront.accountId, storefront.context);
    const list = $('#campaign-shop-catalog');
    list.replaceChildren();
    $('#campaign-shop-status').textContent = STOREFRONT_PREVIEW && !storefront.accountId ? 'Покупки пока недоступны.' : '';
    $('#campaign-shop-restore').hidden = !STOREFRONT_PREVIEW;
    $<HTMLButtonElement>('#campaign-shop-restore').disabled = !storefront.accountId;
    const addClaim = (parent: HTMLElement, track: 'free'|'premium'|'piggy', label: string, enabled: boolean) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'secondary'; button.textContent = label;
      button.disabled = !enabled; button.dataset.claim = track;
      parent.append(button);
    };
    for (const offer of layout.offers) {
      if (!STOREFRONT_PREVIEW && offer.sourceId !== 'azur-play-pass') continue;
      const group = document.createElement('details'), title = document.createElement('summary');
      group.dataset.family = offer.sourceId; group.className = 'helper-offer';
      title.textContent = productLabels[offer.sourceId]; group.append(title);
      if (offer.sourceId === 'hitapps-piggy-bank' || offer.sourceId === 'azur-play-pass') group.open = true;
      if (offer.sourceId === 'hitapps-piggy-bank') {
        const meter = document.createElement('p');
        meter.textContent = `${layout.data?.piggy ?? 0} / ${PIGGY_LIMIT} монет`;
        group.append(meter);
        addClaim(group, 'piggy', 'Забрать копилку', Boolean(layout.data?.piggy === PIGGY_LIMIT && !layout.data.piggyGrant && layout.active.some(x => x.good.type === 'piggy')));
      }
      if (offer.sourceId === 'azur-play-pass') {
        const progress = document.createElement('p');
        progress.textContent = `${layout.data?.clears ?? 0} / ${PASS_GOAL} первых побед`;
        group.append(progress);
        const ready = (layout.data?.clears ?? 0) >= PASS_GOAL;
        addClaim(group, 'free', 'Забрать бесплатную награду', ready && !layout.data?.freeClaimed);
        if (STOREFRONT_PREVIEW) addClaim(group, 'premium', 'Забрать премиальную награду', ready && !layout.data?.premiumClaimed && layout.active.some(x => x.good.type === 'pass'));
      }
      if (offer.sourceId === 'unico-vip' && layout.active.some(x => x.good.type === 'vip')) {
        const state = document.createElement('p');
        state.textContent = 'VIP активен'; group.append(state);
      }
      if (!STOREFRONT_PREVIEW) { list.append(group); continue; }
      const products = offer.sourceId === 'hitapps-piggy-bank' ? [CAMPAIGN_PRODUCTS[0]] :
        offer.sourceId === 'unico-vip' ? [CAMPAIGN_PRODUCTS[1]] : offer.products;
      for (const product of products) {
        const binding = storefront.bindingFor(product.sku), item = document.createElement('button');
        item.className = 'secondary'; item.type = 'button'; item.dataset.sku = product.sku;
        item.disabled = !binding || (!offer.eligible && offer.sourceId !== 'unico-vip' && offer.sourceId !== 'hitapps-piggy-bank') ||
          (product.benefits.some(good => good.type === 'unlimited') &&
            !(recoveryEnabled() && deal.recovery && save.attempt.board.phase === 'playing')) ||
          (offer.sourceId === 'hitapps-piggy-bank' && layout.data?.piggy !== PIGGY_LIMIT);
        item.textContent = showProductGoods(product.sku);
        if (binding) {
          const currency = new Intl.NumberFormat('ru', { style: 'currency', currency: binding.price.currency });
          const decimals = currency.resolvedOptions().maximumFractionDigits ?? 2;
          item.textContent += ' · ' + currency.format(binding.price.minorUnits / (10 ** decimals));
        }
        group.append(item);
      }
      list.append(group);
    }
  }
  if (OFFER_CAMPAIGNS_PREVIEW) mountOfferCampaignPreview(store, openDialog, () => deal.campaignLevel ?? 0, domOptions.signal);
  $('#campaign-store-open').addEventListener('click', async () => {
    if (!STOREFRONT_PREVIEW || saving || serviceBusy) return;
    openChildDialog('#campaign-store', '#helpers', $('#campaign-store-open'));
    renderCampaignShop();
    if (STOREFRONT_PREVIEW) await storefront.refresh().catch(() => undefined);
    if ($<HTMLDialogElement>('#campaign-store').open) renderCampaignShop();
  }, domOptions);
  $('#campaign-shop-catalog').addEventListener('click', async event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!button || button.disabled || saving || serviceBusy || !STOREFRONT_PREVIEW) return;
    serviceBusy = true;
    try {
      const { sku, claim } = button.dataset;
      if (sku) await storefront.checkout(sku);
      if (claim === 'free' || claim === 'premium' || claim === 'piggy') await write(next => claimShopProgress(next, Date.now(), claim, storefront.accountId), economy('legacy_store', 'legacy'));
      renderCampaignShop();
    } catch { $('#campaign-shop-status').textContent = 'Не удалось подтвердить операцию. Попробуйте ещё раз.'; }
    finally { serviceBusy = false; }
  }, domOptions);
  $('#campaign-shop-restore').addEventListener('click', async () => {
    if (!STOREFRONT_PREVIEW || !storefront.accountId || serviceBusy || saving) return;
    serviceBusy = true;
    try { await storefront.restore(); renderCampaignShop(); }
    catch { $('#campaign-shop-status').textContent = 'Не удалось восстановить покупки.'; }
    finally { serviceBusy = false; }
  }, domOptions);
  $('#coffee-open').addEventListener('click', () => {
    if (!coffeePreview() || saving || serviceBusy) return;
    $('#coffee-copy').textContent = campaignAdsApproved() ? 'Добровольное видео. После просмотра получите 10 монет.' : 'Показы для кофе-паузы ждут проверки рекламного SDK.';
    $<HTMLButtonElement>('#coffee-watch').disabled = !campaignAdsApproved() || !ads.status.rewarded || Boolean(save.attempt.coffeeRequested);
    openDialog('#coffee-break');
  }, domOptions);
  $('#coffee-watch').addEventListener('click', async () => {
    if (!coffeePreview() || !campaignAdsApproved() || !ads.status.rewarded || saving || serviceBusy) return;
    const source = deal, attempt = save.attempt.id, click = offerClick('coffee-break');
    serviceBusy = true;
    try {
      if (!await write(next => next.attempt.id === attempt && authorizeCoffee(next, source, campaignAdsApproved()))) return;
      closeDialogs();
      const result = await showTrackedAd({ kind: 'rewarded', placement: 'coffee-break', mode: 'campaign', attempt, dealId: source.id }, click);
      await ads.recover();
      await write(next => cancelCoffee(next, attempt, source.id));
      if (!result.shown) message('Сейчас видео недоступно.', true);
    } catch { message('Проверьте сохранение перед новым запросом.', true); }
    finally { serviceBusy = false; renderHud(); }
  }, domOptions);
  async function restoreStock() {
    if (!recoveryEnabled() || saving || serviceBusy || store.needsRecovery || recoveryClockBlocked()) return;
    const source = deal, cost = restoreQuote(save.attempt, source);
    if (cost === undefined) return;
    const quote = { attemptId: save.attempt.id, revision: save.revision, cost };
    try {
      if (await write(next => {
        const restored = restoreCampaignStock(next, source, quote);
        if (restored) useHelper(next, 'restore_stock', cost ? 'coins' : 'free', cost);
        return restored;
      }, economy('restore_stock', cost ? 'coins' : 'free'))) {
        closeDialogs(); scene?.sync();
        if (save.attempt.board.phase === 'exhausted') outcome();
      }
    } catch { message('Не удалось сохранить восстановление колоды.', true); }
  }
  for (const selector of ['#restore-stock', '#stock-recovery-button']) {
    $(selector).addEventListener('click', () => { void restoreStock(); }, domOptions);
  }
  $('#unlimited-preview').addEventListener('click', async () => {
    if (!recoveryEnabled() || !supportsUnlimited(deal) || saving || serviceBusy) return;
    const source = deal, attemptId = save.attempt.id, accountId = unlimitedAccount();
    unlimitedError = undefined; serviceBusy = true; renderHud();
    try {
      const reading = await recoveryTime.acquire();
      if (!reading) { unlimitedError = { attemptId, text: 'Не удалось проверить время. Монеты не списаны, заряд сохранён. Попробуйте ещё раз.' }; return; }
      const now = Date.now();
      if (!alive || save.attempt.id !== attemptId || deal.id !== source.id) return;
      const purchase = quotePurchasedUnlimited(save, source, accountId, now);
      const earned = quoteUnlimitedAccess(save, source, now, reading);
      const buy = canBuyUnlimitedAccess(save, source);
      if (!purchase && !earned && !buy && !RECOVERY_PREVIEW) return;
      const id = crypto.randomUUID();
      const applied = await write(next => {
        const at = Date.now(), currentClock = recoveryTime.read();
        if (next.attempt.id !== attemptId || next.attempt.dealId !== source.id) return false;
        expireRecovery(next);
        const applied = earned ? useUnlimitedAccess(next, source, earned.id, at, currentClock) : purchase
          ? usePurchasedUnlimited(next, source, { ...purchase, id }, accountId, at, currentClock)
          : buy ? buyUnlimitedAccess(next, source, id, at, currentClock)
            : beginUnlimited(next, source, { id, attemptId, until: at + 120_000 }, at, currentClock);
        if (applied) {
          expireRecovery(next);
          if (next.attempt.unlimited?.id !== store.state.attempt.unlimited?.id)
            useHelper(next, 'unlimited', earned || purchase ? 'earned' : buy ? 'coins' : 'free',
              store.state.profile.coins - next.profile.coins);
        }
        return applied;
      }, economy('unlimited', buy ? 'coins' : earned || purchase ? 'earned' : 'free'));
      if (applied) { closeDialogs(); scene?.sync(); }
    } catch { unlimitedError = { attemptId, text: 'Не удалось сохранить ходы без лимита. Проверьте сохранение перед повтором.' }; }
    finally { serviceBusy = false; if (alive) { scheduleRecoveryClock(); renderHud(); } }
  }, domOptions);
  function canRequestRandomJoker() {
    return !recoveryClockBlocked() && (RANDOM_JOKER_PREVIEW || deal.randomJokerPreview === 1) &&
      randomJokerReady(save, deal);
  }
  function recoveryEnabled() {
    return RECOVERY_GAMEPLAY || Boolean(deal.recovery);
  }
  function unlimitedAccount() {
    if (STOREFRONT_PREVIEW) return storefront.accountId;
    return (releaseProfile?.capabilities.earnedUnlimited === 'active' || deal.recovery) ? save.commerceAccount ?? '' : '';
  }
  let randomJokerIntent: { attemptId: string; dealId: string; buy: boolean; cost?: number } | undefined;
  $('#random-joker-open').addEventListener('click', () => {
    if (saving || serviceBusy || recoveryClockBlocked()) return;
    const buy = !canRequestRandomJoker(), cost = deal.extraHelpers?.randomJokerCoins;
    if (buy && (cost === undefined || randomJokerCount(save) > 0 || !allowsRandomJoker(save.attempt, deal))) return;
    randomJokerIntent = { attemptId: save.attempt.id, dealId: deal.id, buy, cost };
    $('#random-joker-copy').textContent = buy
      ? 'Отдельный заряд стоит ' + cost + ' монет ' + (CAMPAIGN_CORE_STAGE1 ? 'и доступен с уровня 2.' : 'и применяется на уровне 16.') + ' До применения он сохраняется после перезапуска и смены уровня. Ручные Джокеры остаются в отдельном запасе. Размещение — отдельное действие.'
      : 'Джокер попадёт в случайный подходящий столбец. Успешное размещение потратит заряд и очистит историю отмен. Если путь к победе не подтверждён, заряд сохранится.';
    $('#random-joker-confirm').textContent = buy ? 'Купить заряд · ' + cost + ' монет' : deal.randomJokerCost ? 'Потратить 1 Джокера' : 'Разместить';
    openDialog('#random-joker-warning');
  }, domOptions);
  $('#random-joker-confirm').addEventListener('click', async () => {
    const intent = randomJokerIntent;
    if (!intent || saving || serviceBusy || recoveryClockBlocked() || !$<HTMLDialogElement>('#random-joker-warning').open ||
        intent.attemptId !== save.attempt.id || intent.dealId !== deal.id) return;
    const source = deal, attemptId = save.attempt.id, revision = save.revision;
    if (intent.buy) {
      try {
        if (await write(next => {
          const purchased = next.attempt.id === attemptId && next.attempt.dealId === source.id &&
            source.extraHelpers?.randomJokerCoins === intent.cost && buyRandomJokerAccess(next, source, crypto.randomUUID(), Date.now());
          if (purchased && intent.cost) productCommit(next, 'helper_purchase', { helper: 'random_joker', cost: intent.cost },
            'purchase:' + next.attempt.id + ':' + store.state.revision);
          return purchased;
        }, economy('random_joker', 'coins'))) {
          randomJokerIntent = undefined; closeDialogs();
          message('Заряд сохранён в запасе. Разместите Джокера, когда понадобится.');
        }
      } catch { message('Не удалось сохранить заряд.', true); }
      return;
    }
    if (!canRequestRandomJoker()) return;
    const id = 'azj-' + crypto.randomUUID();
    serviceBusy = true; renderHud();
    try {
      const proof = await new Promise<{ column: number; id: string; path: BoardCommand[] } | null>(resolve => {
        const worker = new Worker(new URL('./game/random-joker.worker.ts', import.meta.url), { type: 'module' });
        const finish = (proof: { column: number; id: string; path: BoardCommand[] } | null) => {
          clearTimeout(timeout); worker.terminate(); cancelRandomJoker = undefined; resolve(proof);
        };
        const timeout = setTimeout(() => finish(null), 4500);
        cancelRandomJoker = () => finish(null);
        worker.onmessage = event => finish(event.data);
        worker.onerror = () => finish(null);
        worker.postMessage({ attempt: save.attempt, deal: source, id });
      });
      if (!alive || save.revision !== revision || save.attempt.id !== attemptId || deal.id !== source.id) return;
      if (!proof) {
        randomJokerIntent = undefined; closeDialogs();
        message('Не удалось подтвердить продолжение. Джокер сохранён.', true);
        return;
      }
      if (await write(next => {
        const applied = settleRandomJoker(next, source, { attemptId, revision, ...proof });
        if (applied) {
          logTaskAction(next, 'UseJokers', 'helper');
          useHelper(next, 'random_joker', 'earned');
        }
        return applied;
      }, economy('random_joker'))) {
        randomJokerIntent = undefined; closeDialogs(); scene?.sync();
      }
    } catch { message('Проверьте сохранение перед повторной попыткой.', true); }
    finally { serviceBusy = false; if (alive) renderHud(); }
  }, domOptions);
  $('#result-continue').addEventListener('click', async () => {
    const button = $<HTMLButtonElement>('#result-continue');
    if (button.hidden || button.disabled || serviceBusy || saving) return;
    const proof = continueCheck.proof;
    if (!casual && requiresContinueProof(save.attempt) && (!proof || !verifiesContinue(save.attempt, proof))) return;
    if (casual ? hasVideoContinueCredit(save) : (save.platform?.continueCredits ?? 0) > 0) {
      const source = deal;
      await continueFromResult(next => logTaskContinue(next, casual ? useVideoContinue(next, source) : useContinue(next, proof)));
    } else {
      try {
        if (SOURCE_DIFFICULTY_PREVIEW) await write(next => recordSourceContinue(next, deal));
        void rewarded('continue');
      } catch { message('Не удалось сохранить запрос продолжения.', true); }
    }
  }, domOptions);
  $('#result-continue-coins').addEventListener('click', async () => {
    const button = $<HTMLButtonElement>('#result-continue-coins'), proof = continueCheck.proof;
    if (button.hidden || button.disabled || saving || serviceBusy || !proof) return;
    await continueFromResult(next => logTaskContinue(next, buyContinue(next, proof)), BALANCE.continueCoinPrice);
  }, domOptions);
  async function continueFromResult(change: (next: Save) => boolean, cost = 0) {
    $('#result-continue-error').hidden = true;
    try {
      if (!await write(next => {
        recordSourceContinue(next, deal);
        const applied = change(next);
        if (applied) useHelper(next, 'continue', cost ? 'coins' : 'earned', cost);
        return applied;
      }, economy('continue', cost ? 'coins' : 'earned'))) return;
      closeDialogs(); scene?.sync(); telemetry.sync();
      runtime.play('cozy-rescue', 'ui');
      animateActionFeedback($('.level .moves'), 'rescue', [{ filter: 'brightness(1.48)' }, { filter: 'none' }], 350);
    } catch {
      const error = $('#result-continue-error');
      error.textContent = store.needsRecovery ? 'Проверьте, сохранилось ли продолжение.' : 'Продолжение не сохранилось. Попробуйте ещё раз.';
      error.hidden = false;
    }
  }
  $('#result-save-retry').addEventListener('click', async () => {
    if (saving || serviceBusy) return;
    const error = $('#result-continue-error');
    try {
      await write(() => undefined);
      if (ready && save.attempt.board.phase === 'playing') {
        closeDialogs(); scene?.sync(); telemetry.sync();
      }
      resultTransitionErrorAttempt = undefined;
      error.hidden = true;
    } catch { error.textContent = 'Пока не удалось проверить сохранение.'; error.hidden = false; }
  }, domOptions);
  $('#save-retry').addEventListener('click', async () => {
    try {
      await write(() => undefined);
      if (ready) { scene?.sync(); message('Сохранение проверено. Можно продолжать.'); }
    }
    catch { message('Пока не удалось проверить сохранение. Попробуйте ещё раз.', true); }
    renderHud();
  }, domOptions);
  function refreshTimedContent() {
    if (!alive || !ready) return;
    void openReminderEntry();
    const now = Date.now();
    const previousTreasure = save.events?.treasure;
    if (previousTreasure?.reminders && !saving && !serviceBusy && treasurePreview(now) !== previousTreasure)
      void write((next, _grants, at) => observeTreasureSave(next, at)).catch(() => undefined);
    if (dailyBonusEnabled && !saving && !serviceBusy && dailyTasksAvailable(save) && shouldScheduleTasks(save, now))
      void write(next => syncRetention(next, now)).catch(() => undefined);
    renderHome();
    if (dailyBonusEnabled) renderDailyBonus();
    if (TASKS_PREVIEW) renderTasks();
    if (rewardOffersEnabled) renderRewardOffers();
    if (productOfferEnabled) renderProductContext();
    if (screen === 'game' && save.attempt.daily) renderHud();
  }
  const dayRefresh = setInterval(refreshTimedContent, 30000);
  let mostRecentCountdown = 0;
  const countdownTick = setInterval(() => {
    if (!alive || document.hidden) return;
    const now = Date.now();
    for (const element of document.querySelectorAll<HTMLElement>('dialog[open] [data-countdown-at]:not([hidden])')) {
      renderCountdown(element, now);
      const end = Number(element.dataset.countdownAt);
      if (end <= now && end > mostRecentCountdown) {
        mostRecentCountdown = end;
        refreshTimedContent();
      }
    }
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    syncHomePresentation(); if (!document.hidden) refreshTimedContent();
  }, domOptions);
  const checkpoint = setInterval(() => {
    if (!alive || saving || pauseOpportunity || workerDeadline || store.needsRecovery || !save.attempt.telemetry?.started) return;
    const activeMs = telemetry.activeMs();
    if (activeMs - save.attempt.telemetry.activeMs < 1000) return;
    const expected = save.attempt.id;
    void store.mutate(next => {
      if (next.attempt.id !== expected || !next.attempt.telemetry) return;
      next.attempt.telemetry.activeMs = Math.max(next.attempt.telemetry.activeMs, activeMs);
      if (rejectedTotal > (next.attempt.telemetry.counts?.rejected ?? 0)) attemptCounts(next.attempt).rejected = rejectedTotal;
      stageExperience(next);
    }).catch(() => undefined);
  }, 5000);
  type AdOfferObservation = {
    id: string; attempt: string; placement: RewardPlacement; availability: 'ready' | 'loading' | 'unavailable';
    reward?: string; amount?: number;
  };
  const currentOffers = new Map<string, AdOfferObservation>();
  const clickedOffers = new Map<RewardPlacement, AdOfferObservation>();
  const panels = { 'daily-bonus-dialog': 'daily_bonus', 'daily-tasks-dialog': 'daily_tasks', 'cycle-info': 'win_streak',
    'picture-dialog': 'picture', appearance: 'cosmetics', calendar: 'daily_level' };
  const openPanels = new Set<string>();
  let lessonAttempt = '', surfaceFrame = 0;
  const shownTutorials = new Set<string>();
  const offerButtons = ['win-video-claim', 'shop-video-claim', 'theme-video-claim', 'video-hint', 'video-undo',
    'bonus-video', 'result-continue', 'campaign-life-video', 'coffee-watch'];
  function tutorialParams(phase: 'shown' | 'dismissed', lessonId: string, current: Save): ProductParams {
    const summary = attemptSummary(current.attempt, deal, Math.max(0, rejectedTotal - (current.attempt.telemetry?.counts?.rejected ?? 0)));
    return { phase, lessonId, accepted: Number(summary.transfers) + Number(summary.draws) + Number(summary.recycles), rejected: summary.rejected };
  }
  function observeTutorial(lessonId: string) {
    if (lessonAttempt !== save.attempt.id) { shownTutorials.clear(); lessonAttempt = save.attempt.id; }
    if (shownTutorials.has(lessonId)) return;
    shownTutorials.add(lessonId);
    trackProduct('tutorial_step', tutorialParams('shown', lessonId, save));
  }
  function actualVisible(element: HTMLElement, modal: Element | null) {
    if (document.hidden || !element.isConnected || element.closest('[hidden], [inert]') ||
      element.closest('dialog') !== modal || !element.getClientRects().length ||
      getComputedStyle(element).visibility !== 'visible') return false;
    const rect = element.getBoundingClientRect();
    const scroll = element.closest('.sheet-body')?.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth &&
      rect.bottom > Math.max(0, scroll?.top ?? 0) && rect.top < Math.min(innerHeight, scroll?.bottom ?? innerHeight);
  }
  function offerAt(button: HTMLButtonElement) {
    const id = button.id;
    let placement: RewardPlacement | undefined;
    let reward: string | undefined, amount: number | undefined;
    if (id === 'win-video-claim') placement = integratedOffers ? selectedWinMultiplier(save, deal) :
      $<HTMLSelectElement>('#win-video-kind').value as WinOffer;
    else if (id === 'shop-video-claim') placement = 'shop-free-coins';
    else if (id === 'theme-video-claim') placement = 'rewarded-theme';
    else if (id === 'campaign-life-video' && LIVES_PREVIEW && (save.campaignLives?.remaining ?? LIVES_RULES.max) < LIVES_RULES.max) {
      placement = 'life-refill'; reward = 'lives'; amount = 1;
    } else if (id === 'video-hint' || id === 'video-undo') {
      placement = id === 'video-hint' ? 'hint' : 'undo'; reward = placement; amount = BALANCE.rewardedCharges[placement];
    } else if (id === 'result-continue' && ads.status.rewarded &&
        !(casual ? hasVideoContinueCredit(save) : (save.platform?.continueCredits ?? 0) > 0)) {
      placement = 'continue'; reward = 'moves'; amount = BALANCE.continueMoves;
    } else if (id === 'bonus-video' && bonusSelection && selectedBonus()) {
      placement = bonusPlacements[bonusSelection.kind]; reward = bonusSelection.kind; amount = 1;
    } else if (id === 'coffee-watch' && coffeePreview()) { placement = 'coffee-break'; reward = 'coins'; amount = 10; }
    if (!placement) return;
    if (isOfferPlacement(placement)) {
      const quote = offerQuote(save, deal, placement, Date.now(), integratedOffers);
      if (!quote) return;
      reward = placement === 'rewarded-theme' ? 'theme' : 'coins';
      amount = quote.amount || undefined;
    }
    const availability = ads.status.rewardedLoading ? 'loading' :
      ads.status.rewarded && ads.status.rewardedLoaded !== false ? 'ready' : 'unavailable';
    return { placement, reward, amount, availability } as const;
  }
  function reportOffer(offer: AdOfferObservation, phase: 'shown' | 'clicked' | 'unavailable' | 'requested') {
    trackProduct('ad_offer', { placement: offer.placement, phase, opportunity: offer.id, availability: offer.availability,
      ...(offer.reward && { reward: offer.reward }), ...(offer.amount !== undefined && { amount: offer.amount }) });
  }
  function observeOffer(button: HTMLButtonElement, modal: Element | null) {
    const details = actualVisible(button, modal) ? offerAt(button) : undefined;
    if (!details) { currentOffers.delete(button.id); return; }
    const existing = currentOffers.get(button.id);
    if (existing?.placement === details.placement && existing.attempt === save.attempt.id && existing.amount === details.amount) {
      if (existing.availability !== details.availability && details.availability !== 'ready') {
        existing.availability = details.availability;
        reportOffer(existing, 'unavailable');
      }
      existing.availability = details.availability;
      return existing;
    }
    const offer = { ...details, id: crypto.randomUUID(), attempt: save.attempt.id };
    currentOffers.set(button.id, offer);
    reportOffer(offer, 'shown');
    return offer;
  }
  function offerClick(placement: RewardPlacement) {
    const clicked = clickedOffers.get(placement);
    clickedOffers.delete(placement);
    return clicked?.attempt === save.attempt.id ? clicked : undefined;
  }
  function scheduleObservedSurfaces() {
    if (surfaceFrame || !alive) return;
    surfaceFrame = requestAnimationFrame(() => {
      surfaceFrame = 0;
      if (!alive || document.hidden) return;
      const modal = document.querySelector('dialog[open]');
      for (const id of offerButtons) observeOffer($<HTMLButtonElement>('#' + id), modal);
      for (const [id, feature] of Object.entries(panels)) {
        if (modal?.id !== id) { openPanels.delete(id); continue; }
        if (!openPanels.has(id) && modal.getClientRects().length) {
          openPanels.add(id);
          trackProduct('meta_event', { feature, action: 'opened', itemId: feature === 'daily_bonus' ? save.dailyBonus?.roundId ?? 'panel' : 'panel' });
        }
      }
      if (activeRule && modal?.id === 'learn-rule' && modal.getClientRects().length) observeTutorial(ruleIntroMarker(activeRule, deal));
      if (ready && screen === 'game' && !modal && !runtime.activity.isBlocked()) {
        const instruction = currentLesson();
        const button = instruction?.attention && $('#' + instruction.attention);
        if (actualVisible($('#lesson-note'), null) || button && actualVisible(button, null)) {
          const marker = guidanceMarker(save, deal, instruction);
          if (marker) observeTutorial(marker);
        }
      }
    });
  }
  const observedSurfaces = new MutationObserver(scheduleObservedSurfaces);
  observedSurfaces.observe($('#app'), { subtree: true, attributes: true, attributeFilter: ['open', 'hidden', 'disabled', 'data-ready', 'inert'] });
  abort.signal.addEventListener('abort', () => { observedSurfaces.disconnect(); cancelAnimationFrame(surfaceFrame); }, { once: true });
  document.addEventListener('scroll', scheduleObservedSurfaces, { ...domOptions, capture: true, passive: true });
  document.addEventListener('visibilitychange', scheduleObservedSurfaces, domOptions);
  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button') : null;
    if (!button || button.disabled || !offerButtons.includes(button.id)) return;
    const offer = observeOffer(button, document.querySelector('dialog[open]'));
    if (!offer) return;
    clickedOffers.set(offer.placement, offer);
    reportOffer(offer, 'clicked');
    setTimeout(() => { if (clickedOffers.get(offer.placement) === offer) clickedOffers.delete(offer.placement); }, 0);
  }, { ...domOptions, capture: true });

  const removeTouch = installTouchActivation($('#dock'), { resolveButton: target => target instanceof Element ? target.closest('button') : null });
  const removeBonusTouch = installTouchActivation($('#game'), {
    resolveButton: target => target instanceof Element ? target.closest<HTMLButtonElement>('.board-bonus') : null,
  });
  renderHud(); renderHome();
  offerFact({ trigger: OfferTrigger.SessionStarted, key: 'session' });
  const cleanup = () => {
    if (!alive) return; clearPraise(); clearActionFeedback(); alive = false; clearTimeout(workerDeadline); clearTimeout(outcomeTimer); clearTimeout(messageTimer);
    cancelPause('dispose'); clearTimeout(overlayExit); clearTimeout(reminderSync);
    trackProduct('session_end'); cancelAnimationFrame(deadEndPaint); clearInterval(checkpoint); clearInterval(dayRefresh); clearInterval(countdownTick); clearInterval(recoveryHudTick); clearTimeout(guideTimer); clearTimeout(adBreakTimer); clearTimeout(recoveryClock); removeForeground?.(); banner?.destroy(); ads.destroy(); telemetry.destroy(); committed.destroy(); engagement.destroy(); removeExperience(); removeLifecycleObserver();
    finishRewardClaim();
    abort.abort(); removeTouch(); removeBonusTouch(); wallet?.dispose();
    clearTimeout(themeExpiry); worker?.terminate(); cancelShuffle?.(); cancelRandomJoker?.(); continueCheck.clear(); resize.disconnect(); resultResize.disconnect(); unblock(); runtime.destroy(); destroyRenderer(renderer);
  };
  window.addEventListener('pagehide', event => { if (!event.persisted) cleanup(); }, domOptions);
  window.addEventListener('pageshow', () => { if (alive) renderer.loop.wake(); }, domOptions);
  import.meta.hot?.dispose(cleanup);
} catch (error) {
  runtime.destroy(); game && destroyRenderer(game);
  showStartupFailure(error);
}

}
void start();
