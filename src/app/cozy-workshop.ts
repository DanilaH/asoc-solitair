import { activeCozyCosmetic, cozyBack, cozyCosmetics, cozyCosmeticUnlocked, type CozyCosmeticId } from '../domain/cozy-cosmetics';
import { campaignCount, cosmeticUnlocked } from '../domain/meta';
import type { Deal, Save } from '../domain/types';
import { artUrl, cardArtwork } from '../game/art';
import { boardFrame, cardMetrics, layout } from '../game/layout';
import { categoryCaption } from '../game/captions';

type Selection = {
  cozyCosmetic?: CozyCosmeticId;
  palette: 'green' | 'ink';
  cardBack: 'classic' | 'diamonds';
  deckPosition: 'top' | 'bottom';
  deckSide: 'left' | 'right';
};
type LegacySelection = Exclude<keyof Selection, 'cozyCosmetic'>;
const keys = ['palette', 'cardBack', 'deckPosition', 'deckSide'] as const;
const values = (save: Save): Selection => ({
  cozyCosmetic: activeCozyCosmetic(save),
  palette: save.settings.palette ?? 'green',
  cardBack: save.settings.cardBack ?? 'classic',
  deckPosition: save.settings.deckPosition ?? 'top',
  deckSide: save.settings.deckSide ?? 'right',
});
const legacyAvailable = (save: Save, key: LegacySelection, value: string) =>
  key === 'palette' && value === 'ink' ? cosmeticUnlocked(save, 'palette')
    : key === 'cardBack' && value === 'diamonds' ? cosmeticUnlocked(save, 'cardBack') : true;

export function applyCozySelection(save: Save, selection: Selection) {
  const { cozyCosmetic } = selection;
  if (cozyCosmetic && !cozyCosmeticUnlocked(save, cozyCosmetic) ||
      keys.some(key => !legacyAvailable(save, key, selection[key]))) throw Error('Appearance locked');
  for (const key of keys) Object.assign(save.settings, { [key]: selection[key] });
  if (cozyCosmetic) save.settings.cozyCosmetic = cozyCosmetic;
  else delete save.settings.cozyCosmetic;
}

export function createCozyWorkshop(dialog: HTMLDialogElement, save: () => Save, deal: () => Deal, apply: (selection: Selection) => Promise<void>) {
  const grid = dialog.querySelector<HTMLDivElement>('#cozy-workshop-grid')!;
  const preview = dialog.querySelector<HTMLDivElement>('#appearance-preview')!;
  const table = preview.querySelector<HTMLDivElement>('.workshop-board')!;
  const use = dialog.querySelector<HTMLButtonElement>('#cozy-workshop-apply')!;
  const message = dialog.querySelector<HTMLParagraphElement>('#cozy-workshop-status')!;
  let selected = values(save());
  let busy = false;
  const choices = [{ id: undefined, title: 'Классика', clears: 0 }, ...cozyCosmetics].map(item => {
    const button = document.createElement('button');
    button.type = 'button';
    if (item.id) button.dataset.cosmetic = item.id;
    const card = document.createElement('img');
    card.loading = 'lazy';
    card.alt = '';
    card.src = item.id ? cozyBack(item.id) : 'art/generated/card-back-classic-012.webp';
    const title = document.createElement('strong');
    title.textContent = item.title;
    const detail = document.createElement('small');
    button.append(card, title, detail);
    button.addEventListener('click', () => { if (busy) return; selected.cozyCosmetic = item.id; message.textContent = ''; render(); });
    grid.append(button);
    return { item, button, detail };
  });
  const legacy = [...dialog.querySelectorAll<HTMLButtonElement>('button[data-palette],button[data-card-back],button[data-deck-position],button[data-deck-side]')]
    .map(button => {
      const key = keys.find(name => button.dataset[name])!;
      const value = button.dataset[key]!;
      button.addEventListener('click', () => {
        if (busy || !legacyAvailable(save(), key, value)) return;
        Object.assign(selected, { [key]: value });
        if (key === 'cardBack' || key === 'palette') delete selected.cozyCosmetic;
        message.textContent = '';
        render();
      });
      return { button, key, value };
    });
  function render() {
    const state = save();
    const active = values(state);
    const id = selected.cozyCosmetic;
    const count = campaignCount(state);
    for (const { item, button, detail } of choices) {
      const owned = count >= item.clears;
      button.disabled = busy;
      button.setAttribute('aria-pressed', String(id === item.id));
      button.toggleAttribute('data-locked', !owned);
      detail.textContent = !owned ? `Закрыто · ${item.clears} побед`
        : item.id === active.cozyCosmetic ? 'Применено' : 'Доступно';
    }
    for (const { button, key, value } of legacy) {
      button.disabled = busy || !legacyAvailable(state, key, value);
      button.setAttribute('aria-pressed', String(selected[key] === value));
    }
    if (id) preview.dataset.cozy = id;
    else delete preview.dataset.cozy;
    preview.dataset.palette = selected.palette;
    preview.dataset.back = selected.cardBack;
    preview.dataset.deckPosition = selected.deckPosition;
    preview.dataset.deckSide = selected.deckSide;
    paintBoard();
    use.disabled = busy || Boolean(id && !cozyCosmeticUnlocked(state, id)) ||
      id === active.cozyCosmetic && keys.every(key => active[key] === selected[key]);
  }
  function paintBoard() {
    const width = table.clientWidth, height = table.clientHeight;
    if (!dialog.open || !width || !height) return;
    const definition = deal(), state = save().attempt.board;
    const frame = boardFrame(width, height, selected.deckPosition, definition);
    const field = layout(state, definition, frame, selected.deckSide, selected.deckPosition);
    const metrics = cardMetrics(definition);
    const { unit, offsetX } = frame;
    const back = selected.cozyCosmetic ? cozyBack(selected.cozyCosmetic) : artUrl('card-back-' + selected.cardBack);
    const parts: HTMLElement[] = [];
    function place(x: number, y: number, depth: number, texture: string) {
      const node = document.createElement('span'); node.className = 'workshop-card';
      Object.assign(node.style, { left: `${offsetX + x * unit}px`, top: `${y * unit}px`, zIndex: String(depth),
        width: `${metrics.width * unit}px`, height: `${metrics.height * unit}px`, backgroundImage: `url("${texture}")`, fontSize: `${26 * unit}px` });
      parts.push(node);
      return node;
    }
    for (const target of field.targets) {
      if (target.location.kind === 'foundation') place(target.x, target.y, 0, artUrl('slot-foundation'));
    }
    for (const target of field.offers) place(target.x, target.y, 0, artUrl('slot-' + target.kind));
    if (state.stock.length) place(field.stock.x, field.stock.y, 2, back);
    for (const pose of field.poses) {
      const card = definition.cards[pose.id];
      if (!card) continue;
      const view = place(pose.x, pose.y, pose.depth, pose.faceUp ? artUrl(card.leader ? 'card-category' : 'card-face') : back);
      if (!pose.faceUp) continue;
      const artwork = cardArtwork(card, definition);
      if (artwork) {
        const image = document.createElement('img'); image.alt = ''; image.src = artwork;
        view.append(image);
      } else view.textContent = card.leader ? categoryCaption(card.text, definition) : card.text;
    }
    if (field.joker) {
      const joker = place(field.joker.x, field.joker.y, field.joker.depth, artUrl('card-category'));
      const image = document.createElement('img'); image.alt = ''; image.src = artUrl('joker');
      joker.append(image);
    }
    table.replaceChildren(...parts);
  }
  new ResizeObserver(paintBoard).observe(table);
  function open(id?: CozyCosmeticId) {
    selected = values(save());
    if (id) selected.cozyCosmetic = id;
    message.textContent = '';
    render();
  }
  use.addEventListener('click', async () => {
    if (use.disabled) return;
    busy = true;
    render();
    try { await apply({ ...selected }); message.textContent = 'Оформление применено'; }
    catch { message.textContent = 'Не удалось сохранить оформление. Попробуйте ещё раз.'; }
    finally { busy = false; render(); }
  });
  dialog.addEventListener('close', () => { if (!dialog.open) open(); });
  open();
  return { open, render };
}
