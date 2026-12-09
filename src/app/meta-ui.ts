import { WIN_STREAK, stagedStreak, streakStatus } from '../domain/events/win-streak';
import { campaignCount, cosmeticUnlocked, currentDailyStreak, daysLabel, dayNumber, localDay } from '../domain/meta';
import { BALANCE } from '../domain/balance';
import { CAMPAIGN_LENGTH, dailyModeAvailable } from '../domain/progression';
import type { Save } from '../domain/types';
import { casualIcon, prizeToken, progressTrack, taskProgressBaseline } from './casual-ui';
const $ = <T extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
export const campaignAttempt = (save: Save) => save.attempt.daily ? save.parked?.campaign : save.attempt;
export const dailyAttempt = (save: Save) => save.attempt.daily ? save.attempt : save.parked?.daily;
const pips = (count: number, goal = 5) => Array.from({ length: goal }, (_, i) => `<i class="${i < count ? 'lit' : ''}">✦</i>`).join('');
let acknowledgedCircle = 0;
let pendingCircleCelebration = 0;
let selectedCalendarDate: string | undefined;
let viewedMonth: Date | undefined;
let lastCalendarToday: string | undefined;

export function acknowledgeStreakCircle(save: Save) {
  acknowledgedCircle = save.meta?.winStreak?.earned ?? 0;
}

export function markStreakFinale(earned: number) {
  pendingCircleCelebration = earned;
}

function streakBeads(goal: number, progress: number) {
  const beads = document.createElement('span'); beads.className = 'cozy-beads';
  beads.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < goal; i++) {
    const bead = document.createElement('i');
    bead.toggleAttribute('data-lit', i < progress);
    beads.append(bead);
  }
  return beads;
}

export function renderMeta(save: Save, busy: boolean) {
  const meta = save.meta!, today = localDay(), done = meta.dailyDates.includes(today), daily = dailyAttempt(save), n = Math.min(CAMPAIGN_LENGTH, campaignCount(save)), target = (Math.floor(n / 10) + 1) * 10;
  $('#app').dataset.palette = cosmeticUnlocked(save, 'palette') ? save.settings.palette ?? 'green' : 'green';
  $('#app').dataset.back = cosmeticUnlocked(save, 'cardBack') ? save.settings.cardBack ?? 'classic' : 'classic';
  const noDaily = !dailyModeAvailable(save);
  $('.daily-card').hidden = noDaily;
  if ($('#app').hasAttribute('data-casual')) {
    $('#daily-play').hidden = noDaily;
    $('#calendar-open').hidden = noDaily;
  }
  const staged = stagedStreak(save);
  const streak = streakStatus(save);
  const collection = document.documentElement.hasAttribute('data-collection');
  const earned = meta.winStreak?.earned ?? 0;
  const circleComplete = collection && staged && earned > acknowledgedCircle && earned % WIN_STREAK.length === 0 && streak.progress === 0;
  const circle = Math.floor(earned / WIN_STREAK.length) + (circleComplete ? 0 : 1);
  $('#win-cycle-open').hidden = n === 0 || n >= CAMPAIGN_LENGTH && !streak.ready;
  $('#appearance-open').hidden = n === 0;
  $('#win-cycle-open strong').textContent = staged ? 'Серия побед' : 'Пять побед';
  $('#win-cycle-pips').innerHTML = staged ? pips(streak.progress, streak.goal) : pips(meta.winCycle);
  $('#cycle-reward').textContent = staged ? `+${streak.reward.coins} монет` : `+${BALANCE.meta.cycleCoins} монет и подсказка`;
  $('#calendar-reward-copy').textContent = `За раздачу · ${BALANCE.meta.dailyCoins} монет. Пропуск прерывает серию.`;
  $('#win-cycle-count').textContent = staged
    ? streak.ready ? `Готово наград · ${streak.ready}` : `Ступень ${streak.index + 1} · ${streak.progress}/${streak.goal}`
    : `${meta.winCycle} из 5 побед`;
  $('#cycle-title').textContent = staged ? 'Серия побед' : 'Пять побед';
  $('#cycle-copy').textContent = staged ? (circleComplete ? `Круг ${circle} завершён` : `Круг ${circle} · ступень ${streak.index + 1} из ${WIN_STREAK.length}`)
    : `За пять впервые пройденных уровней начисляются ${BALANCE.meta.cycleCoins} монет и подсказка.`;
  $('#cycle-rule').textContent = staged ? 'Считаются первые победы в кампании. Поражение сбрасывает прогресс текущей ступени, готовые награды сохраняются.'
    : 'Перезапуск и смена незавершённого уровня сбрасывают отметки. Отмена хода, продолжение, пауза и ежедневный уровень их сохраняют.';
  const stages = $('#cycle-stages');
  $('#cycle-map').hidden = !staged;
  $('#cycle-next-circle').hidden = !circleComplete;
  const wins = WIN_STREAK.reduce((total, stage) => total + stage.wins, 0);
  const progress = circleComplete ? wins : WIN_STREAK.slice(0, streak.index).reduce((total, stage) => total + stage.wins, streak.progress);
  const prominent = $('#cycle-progress');
  prominent.hidden = !staged || !collection;
  prominent.textContent = `${progress} из ${wins} побед`;
  const map = $('#cycle-map');
  map.toggleAttribute('data-finale', circleComplete);
  const animateFinale = circleComplete && pendingCircleCelebration === earned && $<HTMLDialogElement>('#cycle-info').open;
  map.toggleAttribute('data-celebrate', animateFinale);
  if (animateFinale) pendingCircleCelebration = 0;
  const route = 'M22 50 C54 74 20 115 44 150 S55 220 26 250';
  for (const id of ['cycle-route-edge', 'cycle-route-base', 'cycle-route-progress'])
    document.getElementById(id)!.setAttribute('d', route);
  const fraction = circleComplete ? 1 : [0, .5, .89][streak.index] + [.5, .39, .11][streak.index] * streak.progress / streak.goal;
  document.getElementById('cycle-route-progress')!.setAttribute('stroke-dasharray', `${fraction} 1`);
  stages.hidden = !staged;
  if (staged) stages.replaceChildren(...WIN_STREAK.map(({ wins, coins, hints }, index) => {
    const row = document.createElement('li');
    const complete = circleComplete || index < streak.index;
    const progress = complete ? wins : index === streak.index ? streak.progress : 0;
    row.dataset.stage = complete ? 'complete' : index === streak.index ? 'current' : 'locked';
    row.toggleAttribute('data-ready', complete && (circle - 1) * WIN_STREAK.length + index >= (meta.winStreak?.claimed ?? 0));
    const amount = document.createElement('strong');
    amount.textContent = `${progress}/${wins} побед`;
    const copy = document.createElement('span'); copy.className = 'streak-stage-copy';
    copy.append(amount, collection ? streakBeads(wins, progress) : progressTrack(progress, wins));
    const rewards = document.createElement('span'); rewards.className = 'series-prizes';
    rewards.append(prizeToken({ kind: 'Coins', quantity: coins }));
    if (hints) rewards.append(prizeToken({ kind: 'MoveHint', quantity: hints }));
    rewards.setAttribute('aria-label', `${coins} монет${hints ? ' и подсказка' : ''}`);
    const art = casualIcon('medal');
    art.src = 'art/cozy271/events/' + (index === WIN_STREAK.length - 1 ? 'trophy' : 'token') + '.webp';
    if (collection) {
      const medal = document.createElement('span'); medal.className = 'streak-medallion';
      medal.append(art, Object.assign(document.createElement('b'), { textContent: String(wins) }));
      copy.append(rewards);
      row.append(medal, copy);
    } else row.append(art, copy, rewards);
    return row;
  }));
  const claim = $<HTMLButtonElement>('#cycle-claim');
  $('#cycle-claim-slot').hidden = !staged;
  claim.hidden = !staged || !streak.ready;
  claim.disabled = busy || !streak.ready;
  if (staged && streak.ready) claim.textContent = `Забрать ${streak.ready === 1 ? 'награду' : 'награды'} серии`;
  const claimStatus = $('#cycle-claim-empty');
  claimStatus.hidden = !staged || Boolean(streak.ready);
  claimStatus.textContent = meta.winStreak?.claimed ? 'Готовые награды получены' : 'Награда после завершения ступени';
  $('#milestone-title').textContent = n >= CAMPAIGN_LENGTH ? 'Кампания пройдена' : target > CAMPAIGN_LENGTH ? 'Последняя глава' : `Награда за ${target} уровней`;
  $('#milestone-copy').textContent = n >= CAMPAIGN_LENGTH ? 'Оформление и положение колоды' : target > CAMPAIGN_LENGTH ? `До конца осталось ${CAMPAIGN_LENGTH - n}` : target === 10 ? `Стол «Чернила» и ${BALANCE.meta.milestoneCoins} монет` : target === 20 ? `Рубашка «Ромбы» и ${BALANCE.meta.milestoneCoins} монет` : `${BALANCE.meta.milestoneCoins} монет`;
  $('#milestone-fill').style.width = `${n >= CAMPAIGN_LENGTH ? 100 : n % 10 * 10}%`; $('#milestone-progress').textContent = n >= CAMPAIGN_LENGTH ? `${n} / ${CAMPAIGN_LENGTH}` : target > CAMPAIGN_LENGTH ? `${n} / ${CAMPAIGN_LENGTH}` : `${n % 10} / 10`;
  $('#daily-date').textContent = new Date(`${today}T12:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  $('#daily-status').textContent = done ? 'Готово' : daily?.daily?.dayId === today && daily.board.phase === 'playing' ? 'Начата' : '';
  const dailyStarted = daily?.daily?.dayId === today && daily.board.phase === 'playing';
  $('#daily-play').dataset.dailyState = done ? 'complete' : dailyStarted ? 'started' : 'ready';
  $('#daily-play').setAttribute('aria-label', done ? 'Повторить ежедневный уровень без награды' :
    dailyStarted ? 'Продолжить ежедневный уровень' : 'Играть в ежедневный уровень');
  $<HTMLButtonElement>('#daily-play').disabled = busy;
  $('#daily-resume-old').hidden = !daily || daily.daily?.dayId === today || daily.board.phase === 'won';
  $('#daily-resume-old').textContent = daily?.daily ? `Доиграть ${new Date(daily.daily.dayId + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })} · тренировка` : '';
  $('#calendar-summary').textContent = `${daysLabel(currentDailyStreak(save, today))} подряд`;
  const date = new Date();
  const calendar = $<HTMLDialogElement>('#calendar');
  if (!calendar.open) { selectedCalendarDate = undefined; viewedMonth = undefined; }
  if (selectedCalendarDate === lastCalendarToday && lastCalendarToday !== today) {
    selectedCalendarDate = today;
    viewedMonth = undefined;
  }
  lastCalendarToday = today;
  const consecutive = currentDailyStreak(save, today);
  const segment = consecutive === 0 ? 0 : (consecutive - 1) % 7 + 1;
  const chain = $('#cozy-daily-chain');
  chain.replaceChildren(...Array.from({ length: 7 }, (_, index) => {
    const step = index + 1;
    const mark = document.createElement('li');
    mark.toggleAttribute('data-complete', segment >= step);
    mark.toggleAttribute('data-next', segment + 1 === step);
    mark.toggleAttribute('data-prize', step === 7 || step === 3 && consecutive <= 7);
    mark.setAttribute('aria-label', `День ${step}${segment >= step ? ', завершён' : ''}`);
    if (step === 3 && consecutive <= 7 || step === 7) {
      const art = casualIcon(step === 7 ? 'gift' : 'coin');
      art.src = step === 7 ? 'art/rewards269/larets-closed.webp' : 'art/rewards269/coin-hoard.webp';
      const amount = document.createElement('span'); amount.textContent = `+${step === 7 ? BALANCE.meta.day7Coins : BALANCE.meta.day3Coins}`;
      mark.append(art, Object.assign(document.createElement('b'), { textContent: String(step) }), amount);
    } else mark.textContent = segment >= step ? '✓' : String(step);
    return mark;
  }));
  const nextDay = consecutive < 3 ? 3 : (Math.floor(consecutive / 7) + 1) * 7;
  const remaining = nextDay - consecutive;
  $('#cozy-daily-prize').textContent = `Ещё ${daysLabel(remaining)} · +${nextDay === 3 ? BALANCE.meta.day3Coins : BALANCE.meta.day7Coins} монет${nextDay === 3 ? '' : ' и отмена'}`;
  const play = $<HTMLButtonElement>('#cozy-calendar-play');
  play.disabled = busy || noDaily;
  const playLabel = done ? 'Играть без награды' : dailyStarted ? 'Продолжить раздачу' : 'Играть';
  const grid = $('#calendar-grid');
  const previousMonth = $<HTMLButtonElement>('#calendar-prev-month');
  const nextMonth = $<HTMLButtonElement>('#calendar-next-month');
  previousMonth.hidden = nextMonth.hidden = !collection;
  function chooseDate(id: string) {
    selectedCalendarDate = id;
    const complete = meta.dailyDates.includes(id);
    const parked = id !== today && daily?.daily?.dayId === id && daily.board.phase === 'playing';
    const label = new Date(id + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    $('#calendar-date-state').textContent = `${label} · ${complete ? 'Завершена' : id === today ? 'Сегодня' : parked ? 'Начата' : 'Пропущена'}`;
    play.toggleAttribute('data-parked-day', parked);
    play.textContent = id === today ? playLabel : parked ? 'Доиграть как тренировку' : 'К сегодняшней раздаче';
  }
  function renderMonth() {
    const monthDate = viewedMonth ?? date;
    const year = monthDate.getFullYear(), month = monthDate.getMonth();
    $('#calendar-month').textContent = `${monthDate.toLocaleDateString('ru-RU', { month: 'long' })} ${year}`;
    calendar.dataset.season = month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn';
    nextMonth.disabled = year === date.getFullYear() && month === date.getMonth();
    grid.replaceChildren();
    const weekday = (new Date(year, month, 1).getDay() + 6) % 7;
    function appendBlank() {
      const blank = document.createElement('span');
      blank.setAttribute('aria-hidden', 'true');
      grid.append(blank);
    }
    for (let i = 0; i < weekday; i++) appendBlank();
    for (let day = 1; day <= new Date(year, month + 1, 0).getDate(); day++) {
      const id = localDay(new Date(year, month, day)), cell = document.createElement(collection ? 'button' : 'span');
      const complete = meta.dailyDates.includes(id), future = dayNumber(id) > dayNumber(today);
      cell.textContent = String(day);
      cell.className = `calendar-day${complete ? ' complete' : ''}${id === today ? ' today' : ''}${future ? ' future' : ''}`;
      if (complete && id === today && calendar.open && taskProgressBaseline(`calendar:${id}`, 1) === 0) cell.classList.add('stamp-new');
      if (cell instanceof HTMLButtonElement) {
        cell.type = 'button';
        cell.disabled = future;
        cell.setAttribute('aria-pressed', String((selectedCalendarDate ?? today) === id));
        cell.onclick = () => {
          grid.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
          cell.setAttribute('aria-pressed', 'true');
          chooseDate(id);
        };
      }
      cell.setAttribute('aria-label', `${id}${complete ? ', выполнено' : id === today ? ', сегодня' : future ? ', будущая раздача' : ''}`);
      grid.append(cell);
    }
    while (grid.childElementCount < 42) appendBlank();
  }
  const turnMonth = (delta: number) => {
    const from = viewedMonth ?? date;
    const next = new Date(from.getFullYear(), from.getMonth() + delta, 1);
    if (next > date) return;
    viewedMonth = next;
    chooseDate(next.getMonth() === date.getMonth() && next.getFullYear() === date.getFullYear() ? today : localDay(next));
    renderMonth();
  };
  previousMonth.onclick = () => turnMonth(-1);
  nextMonth.onclick = () => turnMonth(1);
  chooseDate(selectedCalendarDate ?? today);
  renderMonth();
  const preview = $('#appearance-preview');
  preview.dataset.palette = save.settings.palette ?? 'green';
  preview.dataset.back = save.settings.cardBack ?? 'classic';
  preview.dataset.deckSide = save.settings.deckSide ?? 'right';
  preview.dataset.deckPosition = save.settings.deckPosition ?? 'top';
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-palette], button[data-card-back]')) {
    const kind = button.dataset.palette ? 'palette' : 'cardBack', value = button.dataset.palette ?? button.dataset.cardBack!;
    const unlocked = value === 'green' || value === 'classic' || cosmeticUnlocked(save, kind);
    button.disabled = busy || !unlocked; button.setAttribute('aria-pressed', String((save.settings[kind] ?? (kind === 'palette' ? 'green' : 'classic')) === value));
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-deck-side]')) { button.disabled = busy; button.setAttribute('aria-pressed', String((save.settings.deckSide ?? 'right') === button.dataset.deckSide)); }
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-deck-position]')) { button.disabled = busy; button.setAttribute('aria-pressed', String((save.settings.deckPosition ?? 'top') === button.dataset.deckPosition)); }
}
