import { COLLECTION_ALBUMS, COLLECTION_FINAL, COLLECTION_PRICES, collectionView, collectionVisible,
  type CollectionSelection } from '../domain/events/collection';
import type { Save } from '../domain/types';
import { casualIcon } from './casual-ui';

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id)! as T;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
  const item = document.createElement(tag);
  item.className = cls;
  if (text) item.textContent = text;
  return item;
};
const button = (id: string, cls: string, label: string) => {
  const control = make('button', cls, label);
  control.type = 'button';
  control.id = id;
  return control;
};
const icon = (key: string) => {
  const image = new Image();
  image.alt = '';
  image.src = `art/collection/${key}.svg`;
  return image;
};
const url = (key: string, thumb = false) => `art/collection/${key}${thumb ? '-thumb' : ''}.webp`;

type Tab = 'home' | 'events' | 'collection';
interface Shortcut { id: string; label: string; icon: 'daily' | 'gift' | 'album'; count?: number; resume?: boolean }
const firstShortcutKeys = ['rewards', 'picture', 'daily'] as const;

export function configureCollectionHome() {
  const root = element('home');
  root.dataset.collectionShell = '';
  const stage = make('section', 'home-v5-stage');
  const brand = root.querySelector<HTMLElement>('.brand-scene')!;
  const play = element('home-play');
  const shortcuts = make('div', 'home-v5-shortcuts');
  const slots = Array.from({ length: 4 }, () => make('div', 'home-v5-slot'));
  shortcuts.append(...slots);
  stage.append(brand, shortcuts, play);
  if (!element('level-picker-open').hidden) stage.append(element('level-picker-open'));
  const events = make('section', 'collection-destination events-v5');
  events.hidden = true;
  const daily = make('article', 'events-daily');
  daily.append(element('daily-play'), element('calendar-open'), element('daily-resume-old'));
  const list = make('div', 'events-details-list');
  list.id = 'collection-events-list';
  list.hidden = true;
  for (const id of ['daily-tasks-open', 'win-cycle-open', 'campaign-liveops-open', 'campaign-monthly-bonus'])
    list.append(element(id));
  const treasure = button('events-treasure', 'collection-panel-button', 'Путь сокровищ');
  treasure.hidden = true;
  list.append(treasure);
  const eventTitle = make('h2', '', 'События');
  const inbox = button('events-inbox', 'collection-panel-button', 'Центр наград');
  const listButton = button('events-view-all', 'collection-panel-button', 'Все события и задания');
  listButton.setAttribute('aria-controls', list.id);
  listButton.setAttribute('aria-expanded', 'false');
  events.append(eventTitle, daily, element('daily-bonus-open'), inbox, listButton, list, element('campaign-monthly-confirmation'));
  const collection = make('section', 'collection-destination collection-v5');
  collection.hidden = true;
  const heading = make('h2', '', 'Коллекция');
  const picture = button('collection-open', 'collection-panel-button collection-current', 'Текущий альбом');
  const gallery = button('collection-gallery-open', 'collection-panel-button', 'Галерея');
  const table = element('appearance-open');
  table.classList.add('collection-panel-button');
  const legacyAlbum = element('picture-home');
  legacyAlbum.classList.add('collection-panel-button');
  collection.append(heading, picture, gallery, table, legacyAlbum);
  const nav = make('nav', 'home-v5-nav');
  nav.setAttribute('aria-label', 'Разделы игры');
  const tabIds = ['home', 'events', 'collection'] as const;
  const navIcons = ['home', 'events', 'collection'];
  const panes = [stage, events, collection];
  const buttons = ['Главная', 'События', 'Коллекция'].map((label, i) => {
    const item = button('menu-' + tabIds[i], 'home-v5-tab', label);
    item.prepend(icon(navIcons[i]));
    return item;
  });
  nav.append(...buttons);
  // Keep existing presentation targets mounted when the old tray is removed.
  stage.append(element('home-unlock-track'));
  if (element('level-picker-open').parentElement !== stage) stage.append(element('level-picker-open'));
  const legacy = make('div', 'home-v5-legacy');
  legacy.hidden = true;
  legacy.append(...root.children);
  root.replaceChildren(stage, events, collection, nav, legacy);
  let tab: Tab = 'home';
  function select(next: Tab) {
    tab = next;
    for (let i = 0; i < tabIds.length; i++) {
      panes[i].hidden = tabIds[i] !== next;
      buttons[i].setAttribute('aria-current', tabIds[i] === next ? 'page' : 'false');
    }
    root.dataset.destination = next;
    list.hidden = true;
    listButton.setAttribute('aria-expanded', 'false');
    events.scrollTop = 0;
  }
  const assigned = new Map<string, HTMLButtonElement>();
  function update(items: Shortcut[], visible: boolean, collectionReady: boolean, artTitle?: string) {
    picture.hidden = gallery.hidden = !visible;
    buttons[1].toggleAttribute('data-ready', items.some(item => item.id === 'rewards' || item.id === 'daily'));
    buttons[2].toggleAttribute('data-ready', visible && collectionReady);
    const title = artTitle ? 'Альбом · ' + artTitle : 'Текущий альбом';
    if (picture.textContent !== title) picture.textContent = title;
    for (const [key, item] of assigned) if (!items.some(candidate => candidate.id === key)) {
      const slot = item.parentElement!;
      item.disabled = true;
      assigned.delete(key);
      slot.classList.remove('shortcut-active');
      item.classList.add('shortcut-ghost');
      item.addEventListener('animationend', () => item.remove(), { once: true });
      setTimeout(() => item.remove(), 180);
    }
    for (const data of items) {
      let item = assigned.get(data.id);
      if (!item) {
        const slot = slots.find(candidate => !candidate.classList.contains('shortcut-active'));
        if (!slot) continue;
        item = button('shortcut-' + data.id, 'home-v5-shortcut', '');
        const label = make('strong', '', data.label);
        const badge = make('b', 'home-v5-badge');
        item.append(casualIcon(data.icon), label, badge);
        slot.append(item);
        slot.classList.add('shortcut-active');
        assigned.set(data.id, item);
      }
      item.querySelector('strong')!.textContent = data.label;
      item.toggleAttribute('data-resume', Boolean(data.resume));
      const badge = item.querySelector('b')!;
      const count = data.count ? String(data.count) : '';
      if (badge.textContent !== count) {
        badge.textContent = count;
        if (count && document.documentElement.dataset.reduced !== 'true') badge.animate(
          [{ transform: 'scale(.8)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], 180);
      }
      badge.hidden = !count;
    }
  }
  select('home');
  return { select, update, get tab() { return tab; }, root, list, buttons, tabIds, treasure };
}

export function collectionShortcuts(save: Save, awards: number, daily: 'play' | 'resume' | undefined, view: ReturnType<typeof collectionView>,
    treasureAvailable = false, bonusAction = false): Shortcut[] {
  const visible = collectionVisible(save);
  const ready = view.readyToSpend || Boolean(view.claim);
  const candidates: Record<typeof firstShortcutKeys[number], Shortcut | undefined> = {
    rewards: awards ? { id: 'rewards', label: 'Награды', icon: 'gift', count: awards } : undefined,
    picture: visible && ready ? { id: 'picture', label: 'Альбом', icon: 'album',
      count: view.readyToSpend ? view.balance : undefined } : undefined,
    daily: daily ? { id: 'daily', label: daily === 'resume' ? 'Продолжить' : 'Раздача', icon: 'daily', resume: daily === 'resume' } : undefined,
  };
  const result = firstShortcutKeys.flatMap(key => candidates[key] ? [candidates[key]!] : []);
  if (visible && !ready && view.state?.pictures.length === 0 && view.mask === 0)
    result.push({ id: 'picture', label: 'Альбом', icon: 'album' });
  if (treasureAvailable) result.push({ id: 'treasure', label: 'Сокровища', icon: 'gift' });
  if (bonusAction && result.length < 4) result.push({ id: 'daily-bonus', label: 'Бонус дня', icon: 'gift' });
  return result;
}

export function createAlbumUi(options: {
  read: () => Save;
  write: (action: CollectionSelection) => Promise<boolean>;
  selection: (feature: string, id: string) => void;
  sound: (cue: 'fragment' | 'picture' | 'album' | 'final') => void;
  signal: AbortSignal;
}) {
  const dialog = element<HTMLDialogElement>('collection-album');
  const frame = element('collection-frame');
  const status = element('collection-status');
  const balance = element('collection-balance');
  const actionButton = element<HTMLButtonElement>('collection-action');
  const pic = (data: { id: string; title: string }, thumb = false) => {
    const image = new Image();
    image.decoding = 'async';
    image.loading = thumb ? 'lazy' : 'eager';
    image.src = url(data.id, thumb);
    image.alt = data.title;
    return image;
  };
  let action: CollectionSelection | undefined;
  let pending = false;
  let generation = 0;
  let page = 0;
  let showing: { id: string; title: string } | undefined;
  let kept: { id: string; title: string; grand: boolean } | undefined;
  let screen = '';
  let failure = '';
  function render() {
    if (!dialog.open) return;
    const view = collectionView(options.read());
    const { picture, album, mask } = view;
    const art = showing ?? kept ?? picture ?? album?.grand ?? (view.finalReady ? COLLECTION_FINAL : undefined);
    const display = showing ? 'image' : kept ? 'kept' : picture ? (view.complete ? 'complete' : 'parts')
      : album ? 'grand' : view.finalReady ? 'final' : view.state?.final ? 'finished' : 'waiting-final';
    const identity = `${display}:${art?.id}:${mask}`;
    const title = element('collection-work-title');
    const label = element('collection-label');
    title.textContent = showing ? showing.title : album?.title ?? 'Русские открытки';
    label.textContent = kept ? kept.title : art?.title ?? (view.state?.final ? 'Коллекция собрана' : 'Большое путешествие');
    balance.querySelector('b')!.textContent = String(view.balance);
    status.textContent = failure || (pending ? 'Сохраняем…' : display === 'parts' ?
      (view.readyToSpend ? 'Выберите фрагмент' : view.additionalWins ? `До фрагмента: новых побед — ${view.additionalWins}` : 'Все доступные пазлы собраны') :
      display === 'complete' ? 'Картина готова · 100 монет' : display === 'grand' ? 'Альбом собран · 200 монет и подсказка' :
      display === 'final' ? 'Все альбомы собраны' : display === 'waiting-final' ? 'Финальная открытка после победы на уровне 200' : '');
    action = showing || kept ? undefined : view.claim;
    const next = display === 'kept';
    actionButton.hidden = !action && !next;
    actionButton.disabled = pending;
    actionButton.textContent = next ? 'Дальше' : display === 'complete' ? 'Сохранить картину' :
      display === 'grand' ? 'Сохранить альбом' : 'Открыть суперфинал';
    if (identity !== screen) {
      screen = identity;
      frame.replaceChildren();
      frame.dataset.phase = display;
      if (art && display === 'parts') {
        frame.style.setProperty('--collection-image', `url("${new URL(url(art.id), document.baseURI).href}")`);
        for (let index = 0; index < COLLECTION_PRICES.length; index++) {
          const opened = Boolean(mask & 1 << index);
          const part = button(`collection-part-${index}`, 'collection-part', opened ? '' : String(COLLECTION_PRICES[index]));
          part.dataset.part = String(index);
          part.dataset.open = String(opened);
          part.style.setProperty('--piece-x', String((index % 3) * 50) + '%');
          part.style.setProperty('--piece-y', index >= 3 ? '100%' : '0%');
          part.setAttribute('aria-label', opened ? `Фрагмент ${index + 1} открыт` : `Открыть фрагмент ${index + 1} за ${COLLECTION_PRICES[index]} пазл.`);
          frame.append(part);
        }
      } else if (art) frame.append(pic(art));
      else if (display === 'finished') frame.append(pic(COLLECTION_FINAL));
      else frame.append(casualIcon('album'));
    }
    for (const tile of frame.querySelectorAll<HTMLButtonElement>('.collection-part'))
      tile.disabled = tile.dataset.open === 'true' || pending || COLLECTION_PRICES[Number(tile.dataset.part)] > view.balance;
  }
  async function commit(next: CollectionSelection) {
    if (pending || !dialog.open) return;
    const before = collectionView(options.read());
    const current = generation;
    failure = '';
    pending = true;
    render();
    try {
      const ok = await options.write(next);
      if (!dialog.open || current !== generation) return;
      if (!ok) return;
      if (next.kind === 'picture' && before.picture) kept = { ...before.picture, grand: false };
      else if (next.kind === 'album' && before.album) kept = { ...before.album.grand, grand: true };
      else if (next.kind === 'final') kept = { ...COLLECTION_FINAL, grand: true };
      const reduced = document.documentElement.dataset.reduced === 'true';
      if (!document.hidden) {
        options.sound(next.kind);
        if (!reduced) {
          pending = false;
          render();
          const duration = next.kind === 'fragment' ? 610 : next.kind === 'picture' ? 220 : 800;
          const target = next.kind === 'fragment' ? element(`collection-part-${next.part}`) ?? frame : frame;
          target.dataset.collectionMotion = next.kind;
          const timer = window.setTimeout(() => { delete target.dataset.collectionMotion; }, duration);
          options.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
          if (next.kind === 'fragment') animateFragment(balance, target, dialog, current);
        }
      }
    } catch {
      if (dialog.open && generation === current) failure = 'Проверьте сохранение и попробуйте снова.';
    } finally {
      pending = false;
      render();
    }
  }
  function animateFragment(source: HTMLElement, target: HTMLElement, parent: HTMLElement, current: number) {
    const from = source.getBoundingClientRect(), to = target.getBoundingClientRect(), box = parent.getBoundingClientRect();
    const fly = icon('puzzle');
    fly.className = 'collection-fly';
    Object.assign(fly.style, { top: `${from.top + from.height / 2 - box.top - 12}px`,
      left: `${from.left + from.width / 2 - box.left - 12}px` });
    parent.append(fly);
    void fly.animate([{ opacity: 1, transform: 'scale(1)' },
      { opacity: .75, transform: `translate(${to.x + to.width / 2 - from.x - from.width / 2}px,${to.y + to.height / 2 - from.y - from.height / 2}px) scale(.72)` }],
    { duration: 250, easing: 'cubic-bezier(.25,.8,.35,1)', fill: 'both' }).finished.catch(() => null).then(() => {
      fly.remove();
      if (generation === current && dialog.open) target.classList.add('collection-landed');
    });
  }
  frame.addEventListener('click', event => {
    const tile = (event.target as HTMLElement).closest<HTMLButtonElement>('.collection-part');
    const picture = collectionView(options.read()).picture;
    if (tile && !tile.disabled && picture) void commit({ kind: 'fragment', id: picture.id, part: Number(tile.dataset.part) });
  }, { signal: options.signal });
  actionButton.addEventListener('click', () => {
    if (action) void commit(action);
    else if (kept) { kept = undefined; render(); }
  }, { signal: options.signal });
  const gallery = element('collection-gallery-page');
  function renderGallery(onSelect: (item: { id: string; title: string }) => void) {
    const current = collectionView(options.read()).state;
    const album = COLLECTION_ALBUMS[page];
    const owned = (data: { id: string; title: string }, visible: boolean) => {
      const tile = button(`collection-gallery-${data.id}`, 'collection-gallery-tile', data.title);
      tile.disabled = !visible;
      tile.prepend(visible ? pic(data, true) : casualIcon('lock'));
      if (visible) tile.onclick = () => { options.selection('picture', data.id); onSelect(data); };
      return tile;
    };
    gallery.replaceChildren(make('h3', '', album?.title ?? COLLECTION_FINAL.title));
    if (album) gallery.append(...album.pictures.map(item => owned(item, current?.pictures.includes(item.id) ?? false)),
      owned(album.grand, current?.albums.includes(album.id) ?? false));
    else gallery.append(owned(COLLECTION_FINAL, Boolean(current?.final)));
    element('collection-page-status').textContent = `${page + 1} / ${COLLECTION_ALBUMS.length + 1}`;
    element<HTMLButtonElement>('collection-page-prev').disabled = page === 0;
    element<HTMLButtonElement>('collection-page-next').disabled = page === COLLECTION_ALBUMS.length;
  }
  return {
    open(art?: { id: string; title: string }) {
      generation++; showing = art; kept = undefined; failure = ''; screen = ''; render();
    },
    render,
    reset() {
      generation++; showing = undefined; kept = undefined;
      dialog.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
      dialog.querySelectorAll('.collection-fly').forEach(item => item.remove());
    },
    gallery(onSelect: (item: { id: string; title: string }) => void) {
      renderGallery(onSelect);
      element('collection-page-prev').onclick = () => { if (page > 0) page--; renderGallery(onSelect); };
      element('collection-page-next').onclick = () => { if (page < COLLECTION_ALBUMS.length) page++; renderGallery(onSelect); };
    },
  };
}
