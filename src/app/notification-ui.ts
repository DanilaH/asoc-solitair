import { prizeIcon } from './casual-ui';
import type { Save } from '../domain/types';
import { notificationFacts, resolveTreasureEntry, type NotificationFact } from '../domain/notifications/providers';
import { DAY, giftRewards, mayShowNotificationGuide, notificationCategories, notificationState, observeReturnGift,
  type ClockSample, type NotificationState } from '../domain/notifications/state';
import type { createEngagement, NotificationEntry } from '../platform/engagement';

type Engagement = ReturnType<typeof createEngagement>;

interface NotificationPresentation {
  state(): Save;
  update<T>(change: (save: Save) => T): Promise<T>;
  safe(): boolean;
  home(): boolean;
  clock(): ClockSample | undefined;
  refreshClock(): Promise<boolean>;
  open(selector: string, back?: () => void): void;
  settings(opener: HTMLElement): void;
  close(): void;
  resume(): void;
  route(fact: NotificationFact): Promise<boolean>;
  fallback(): void;
  claim(episode: number, at: DOMRect): Promise<boolean>;
  track(action: 'tap' | 'routed' | 'fallback', entry: NotificationEntry): void;
  observePermission(status: string): void;
}

export function createNotificationPresentation(engagement: Engagement, ui: NotificationPresentation, signal: AbortSignal) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.querySelector<T>(id)!;
  let working = false, choosing = false, giftPresented = 0;
  const on = (id: string, name: string, action: EventListener) => get(id).addEventListener(name, action, { signal });
  const state = () => ui.state().notifications;
  const edit = <T>(change: (value: NotificationState) => T) => ui.update(save => change(notificationState(save)));

  function renderSettings() {
    const current = state();
    if (!current) return;
    get<HTMLInputElement>('#notification-master').checked = current.enabled;
    get<HTMLFieldSetElement>('#notification-categories').disabled = !current.enabled;
    for (const category of notificationCategories) {
      get<HTMLInputElement>('[data-notification-category="' + category + '"]').checked = current.categories[category];
    }
    const daily = get<HTMLInputElement>('#notification-explicit-daily');
    daily.checked = current.explicitDaily; daily.disabled = !current.categories.daily;
    get<HTMLInputElement>('#notification-sound').checked = current.sound;
    const status = get('#notification-status');
    status.hidden = !current.enabled || !['denied', 'system-blocked', 'unavailable'].includes(current.permission);
    status.textContent = current.permission === 'unavailable' ? 'Уведомления доступны в Android-приложении.' :
      'Уведомления выключены в Android. Их можно разрешить в системных настройках.';
  }

  async function permission(request: boolean) {
    const granted = await (request ? engagement.askNotificationPermission() : engagement.syncNotificationPermission());
    if (granted === undefined) return;
    const status = granted ? 'granted' : request ? 'denied' : 'system-blocked';
    if (state()?.permission === status) return;
    await edit(current => { current.permission = status; });
    ui.observePermission(status);
  }

  function setEnabled(value: NotificationState, enabled: boolean) {
    value.enabled = enabled;
    value.guide.answer = enabled ? 'enabled' : 'disabled';
    if (enabled && !notificationCategories.some(category => value.categories[category]))
      for (const category of notificationCategories) value.categories[category] = true;
  }

  async function answer(enabled: boolean, later = false) {
    if (choosing) return;
    choosing = true;
    const error = get('#daily-reminder-error');
    error.hidden = true;
    try {
      await edit(value => {
        setEnabled(value, enabled);
        if (later) value.guide.answer = 'later';
      });
      if (enabled) await permission(true);
      if (get<HTMLDialogElement>('#daily-reminder-dialog').open) ui.close();
    } catch { error.hidden = false; }
    finally { choosing = false; }
  }

  function openGift(back?: () => void) {
    const gift = state()?.gift;
    if (!gift) return false;
    giftPresented = gift.episode;
    const reward = giftRewards[gift.tier], prize = get('#notification-return-prize');
    prize.setAttribute('aria-label', reward.label);
    prize.replaceChildren(...([['Coins', reward.coins], ['MoveHint', reward.hints], ['Undo', reward.undos]] as const)
      .filter(([, amount]) => amount > 0).map(([kind, amount]) => {
        const part = document.createElement('strong');
        const icon = prizeIcon(kind);
        icon.alt = '';
        part.setAttribute('aria-hidden', 'true');
        part.append(icon, String(amount));
        return part;
      }));
    get('#notification-return-status').hidden = true;
    const claim = get<HTMLButtonElement>('#notification-return-claim');
    claim.hidden = false;
    claim.disabled = false;
    get('#notification-return-copy').hidden = false;
    ui.open('#notification-return', back);
    return true;
  }

  async function present() {
    if (working || !ui.safe()) return;
    working = true;
    try {
      const entry = await engagement.takeNotificationEntry(ui.safe);
      if (entry) {
        ui.track('tap', entry);
        const current = state(), now = Date.now();
        const fact = current?.enabled && entry.expires > now && (resolveTreasureEntry(ui.state(), current, now, entry) ??
          notificationFacts(ui.state(), current, now).find(row => row.key === entry.key &&
            row.reason === entry.reason && row.route === entry.route && row.target === entry.target && row.available <= now));
        let routed = false;
        const returning = /^return\.d(?:7|14|30)$/.test(entry.reason) && entry.route === 'return';
        const matchingGift = () => state()?.gift?.episode === Number(entry.target);
        if (returning && current?.enabled && current.categories.return && entry.expires > now &&
            (fact || matchingGift() || current.pendingGift?.gift.episode === Number(entry.target))) {
          if (!matchingGift()) await materializeGift(now);
          if (matchingGift() && ui.safe()) {
            if (!ui.home()) ui.fallback();
            routed = openGift();
          }
        }
        if (!routed && fact) routed = await ui.route(fact);
        if (!routed) ui.fallback();
        ui.track(routed ? 'routed' : 'fallback', entry);
        return;
      }

      const now = Date.now();
      await materializeGift(now);
      const current = state();
      if (!current || !ui.safe() || !ui.home()) return;
      if (current.gift && current.gift.episode !== giftPresented) {
        openGift();
        return;
      }
      if (!current.gift && engagement.available && mayShowNotificationGuide(current, now)) {
        const show = await edit(value => {
          if (!mayShowNotificationGuide(value, now)) return false;
          value.guide.shown++;
          value.guide.lastAt = now;
          value.guide.answer = 'later';
          return true;
        });
        if (show && ui.safe()) ui.open('#daily-reminder-dialog', () => { void answer(false, true); });
      }
    } catch { /* Optional engagement must never block a session. */ }
    finally { working = false; }
  }

  async function materializeGift(now: number) {
    const before = state();
    if (!before || before.gift || !before.pendingGift && (!before.lastPlay || now - before.lastPlay < 7 * DAY)) return;
    const previous = before.pendingGift?.clock ?? before.playClock;
    const sampled = ui.clock();
    // The boot identity stays constant in a WebView process. A different boot
    // already establishes the wall-clock path, even if the bridge is busy.
    if ((!previous || sampled && sampled.boot !== previous.boot || await ui.refreshClock()) && ui.safe())
      await ui.update(save => observeReturnGift(save, Date.now(), ui.clock()));
  }

  get('#daily-reminder-dialog').dataset.notificationGuide = '';
  get('#daily-reminder-title').textContent = 'Не пропустите подарки';
  get('#daily-reminder-copy').textContent = 'Будем напоминать о том, что действительно ждёт вас в игре.';
  get('#daily-reminder-consent').textContent = 'Разрешить уведомления';
  get('#notification-guide-art').hidden = false;
  get('#notification-guide-benefits').hidden = false;
  get('#daily-reminder-later').hidden = false;
  on('#daily-reminder-consent', 'click', () => { void answer(true); });
  on('#daily-reminder-later', 'click', () => { void answer(false, true); });
  on('#daily-reminder-decline', 'click', () => { void answer(false); });
  const opener = get('#notification-settings-open');
  opener.hidden = !engagement.available;
  on('#notification-settings-open', 'click', () => {
    renderSettings();
    ui.settings(opener);
    void permission(false).catch(() => undefined).finally(renderSettings);
  });
  on('#notification-master', 'change', event => {
    const enabled = (event.currentTarget as HTMLInputElement).checked;
    void edit(value => setEnabled(value, enabled)).then(() => enabled ? permission(true) : undefined)
      .catch(() => undefined).finally(renderSettings);
  });
  for (const category of notificationCategories) {
    on('[data-notification-category="' + category + '"]', 'change', event => {
      const enabled = (event.currentTarget as HTMLInputElement).checked;
      void edit(value => { value.categories[category] = enabled; }).catch(() => undefined).finally(renderSettings);
    });
  }
  for (const [id, field] of [['#notification-explicit-daily', 'explicitDaily'], ['#notification-sound', 'sound']] as const)
    on(id, 'change', event => {
      const enabled = (event.currentTarget as HTMLInputElement).checked;
      void edit(value => { value[field] = enabled; }).catch(() => undefined).finally(renderSettings);
    });
  on('#notification-os-settings', 'click', () => { void engagement.openNotificationSettings().catch(() => undefined); });
  on('#notification-return-resume', 'click', () => { ui.close(); ui.resume(); });
  on('#notification-return-claim', 'click', async event => {
    const gift = state()?.gift;
    if (!gift) return;
    const button = event.currentTarget as HTMLButtonElement;
    const origin = button.getBoundingClientRect();
    button.disabled = true;
    const status = get('#notification-return-status');
    try {
      if (!await ui.claim(gift.episode, origin)) { button.disabled = false; return; }
      button.hidden = true;
      get('#notification-return-copy').hidden = true;
      status.textContent = 'Подарок получен';
    } catch {
      button.disabled = false;
      status.textContent = 'Не удалось сохранить подарок. Попробуйте ещё раз.';
    }
    status.hidden = false;
  });
  return { present, openGift, processing: () => working,
    refreshPermission: () => permission(false).catch(() => undefined).finally(renderSettings) };
}
