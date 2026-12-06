import type { EventReward } from '../domain/events/ledger';
import type { TreasureAction, TreasurePeriod } from '../domain/events/treasure';
import { createLaretsChestPainter, laretsClosed, laretsOpen } from './larets-victory';

const positions = [[18, 86], [50, 84], [82, 85], [82, 54], [50, 55], [18, 54], [18, 23], [50, 21], [82, 20]];
const segments = [
  'M64.8 516 Q118 513 180 504', 'M180 504 Q240 504 295.2 510',
  'M295.2 510 C344 488 344 350 295.2 324', 'M295.2 324 Q240 333 180 330',
  'M180 330 Q111 330 64.8 324', 'M64.8 324 C15 307 16 158 64.8 138',
  'M64.8 138 Q117 130 180 126', 'M180 126 Q235 120 295.2 120',
];
const labels = {
  coins: ['монета', 'монеты', 'монет'], hints: ['подсказка', 'подсказки', 'подсказок'],
  undos: ['отмена', 'отмены', 'отмен'], jokers: ['джокер', 'джокера', 'джокеров'],
};
const icons = { coins: 'coin', hints: 'hint', undos: 'undo', jokers: 'joker' };
const rules = new Intl.PluralRules('ru');
const artUrls: Record<string, string> = {
  coin: 'art/generated/coin.webp', 'coin-stack': 'art/rewards269/coin-stack.webp',
  'coin-hoard': 'art/rewards269/coin-hoard.webp', hint: 'art/generated/hint.webp',
  undo: 'art/generated/undo.webp', joker: 'art/generated/joker.webp',
  chest: laretsClosed, 'chest-open': laretsOpen,
};
const entries = (reward: Readonly<EventReward>) => Object.entries(reward) as [keyof EventReward, number][];
const tag = <K extends keyof HTMLElementTagNameMap>(name: K, className = '', text?: string) => {
  const node = document.createElement(name);
  node.className = className;
  if (text) node.textContent = text;
  return node;
};

export function treasureRewardText(reward: Readonly<EventReward>) {
  return entries(reward).map(([kind, amount]) => {
    const plural = rules.select(amount);
    return `${amount} ${labels[kind][plural === 'one' ? 0 : plural === 'few' ? 1 : 2]}`;
  }).join(' и ');
}

function art(icon: string) {
  const img = tag('img');
  img.alt = '';
  img.src = artUrls[icon];
  return img;
}

function values(reward: Readonly<EventReward>) {
  const result = tag('span', 'treasure-values');
  result.setAttribute('aria-label', treasureRewardText(reward));
  for (const [kind, amount] of entries(reward)) {
    const part = tag('span');
    part.append(art(icons[kind]), document.createTextNode(String(amount)));
    result.append(part);
  }
  return result;
}

interface RouteNode {
  id: string;
  reward: Readonly<EventReward>;
  kind: 'free' | 'rewarded' | 'gift';
  state: 'done' | 'ready' | 'locked';
  gift?: { final: boolean; target: number; progress: number };
}

function route(period: TreasurePeriod, available?: TreasureAction): RouteNode[] {
  const rows: RouteNode[] = [];
  const { steps, gifts } = period.config;
  let giftIndex = 0, progress = 0;
  const state = (id: string, claimed: boolean) => claimed ? 'done' : available?.origin.item === id ? 'ready' : 'locked';
  steps.forEach(({ id, kind, reward, gain }, index) => {
    rows.push({ id, kind, reward, state: state(id, index < period.step) });
    progress += gain;
    const gift = gifts[giftIndex];
    if (gift?.target !== progress) return;
    const done = giftIndex < period.gift;
    rows.push({ id: gift.id, kind: 'gift', reward: gift.reward, state: state(gift.id, done),
      gift: { final: giftIndex === gifts.length - 1, target: gift.target,
        progress: done ? gift.target : giftIndex === period.gift ? period.progress : 0 } });
    progress = 0;
    giftIndex++;
  });
  return rows;
}

function land(rows: RouteNode[]) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'treasure-land');
  svg.setAttribute('viewBox', '0 0 360 600');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  for (const [index, d] of segments.entries()) {
    const from = rows[index], toward = rows[index + 1];
    const complete = from?.state === 'done' && toward?.state === 'done';
    const active = from?.state === 'done' && toward?.state === 'ready';
    for (const [color, width] of [['#15392d', 21], [complete || active ? '#d4ab67' : '#9a7e51', 15],
      [complete || active ? '#ad743d' : '#654f35', 10]]) {
      const outline = document.createElementNS(ns, 'path');
      outline.setAttribute('d', d);
      outline.setAttribute('stroke', String(color));
      outline.setAttribute('stroke-width', String(width));
      svg.append(outline);
    }
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', complete ? '#f5dfa4' : active ? '#fff0ba' : '#d1b689');
    path.setAttribute('data-toward', toward?.id ?? '');
    path.setAttribute('stroke-width', complete || active ? '4' : '2');
    if (!complete && !active) path.setAttribute('stroke-dasharray', '3 6');
    svg.append(path);
  }
  return svg;
}

function prize(row: RouteNode, index: number) {
  const card = tag('div', 'treasure-stop');
  const [x, y] = positions[index];
  card.style.left = `${x}%`;
  card.style.top = `${y}%`;
  card.dataset.state = row.state;
  card.dataset.gift = String(row.kind === 'gift');
  card.dataset.item = row.id;
  const object = tag('div', 'treasure-object');
  if (row.gift) {
    object.toggleAttribute('data-final', row.gift.final);
    object.append(art(row.state === 'done' ? 'chest-open' : 'chest'));
  } else {
    for (const [kind, amount] of entries(row.reward)) {
      const coin = amount <= 50 ? 'coin' : amount >= 200 ? 'coin-hoard' : 'coin-stack';
      object.append(art(kind === 'coins' ? coin : icons[kind]));
    }
  }
  if (row.state !== 'ready') {
    const marker = tag('span', 'treasure-marker', row.state === 'done' ? '✓' : '·');
    marker.setAttribute('aria-hidden', 'true');
    object.append(marker);
  }
  const kind = tag('span', 'treasure-kind');
  if (row.gift) {
    kind.setAttribute('aria-label', `Сундук · ${row.gift.progress} из ${row.gift.target}`);
    for (let i = 0; i < row.gift.target; i++) {
      const bead = tag('i');
      bead.toggleAttribute('data-lit', i < row.gift.progress);
      kind.append(bead);
    }
  } else {
    kind.textContent = row.kind === 'rewarded' ? '▶ Видео' : 'Дар';
  }
  card.append(object, values(row.reward), kind);
  return card;
}

export function createTreasureUi() {
  const dialog = document.querySelector<HTMLDialogElement>('#treasure-path')!;
  const board = dialog.querySelector<HTMLElement>('#treasure-board')!;
  const title = dialog.querySelector<HTMLElement>('#treasure-week')!;
  const time = dialog.querySelector<HTMLTimeElement>('#treasure-timer')!;
  const status = dialog.querySelector<HTMLElement>('#treasure-status')!;
  const button = dialog.querySelector<HTMLButtonElement>('#treasure-claim')!;
  let paintChest: ReturnType<typeof createLaretsChestPainter> | undefined;
  let stopOpening: (() => void) | undefined;
  dialog.addEventListener('close', () => stopOpening?.());
  const setText = (el: HTMLElement, text: string) => { if (el.textContent !== text) el.textContent = text; };
  function countdown(end: number, now: number) {
    const hours = Math.max(0, Math.ceil((end - now) / 3_600_000));
    const days = Math.floor(hours / 24);
    setText(time, days ? `${days} д ${hours % 24} ч` : hours === 1 ? 'Меньше часа' : `${hours} ч`);
    time.dateTime = new Date(end).toISOString();
  }
  return {
    dialog, button, countdown,
    render(period: TreasurePeriod | undefined, action: TreasureAction | undefined, archived: boolean,
        { now, pending, playable, message }: { now: number; pending: boolean; playable: boolean; message: string }) {
      if (!period && !action) return;
      dialog.toggleAttribute('data-archived', archived);
      time.hidden = archived;
      setText(title, archived ? 'Сундук прошлой недели' : period!.config.name);
      if (!archived) countdown(period!.end, now);
      if (archived && action) {
        const focus = tag('div', 'treasure-archived');
        focus.append(art('chest'), values(action.reward));
        board.replaceChildren(focus);
      } else if (period) {
        const rows = route(period, action);
        board.replaceChildren(land(rows), ...rows.map(prize));
      }
      setText(status, message || (pending ? 'Ожидаем завершения показа' : ''));
      button.dataset.kind = action?.kind ?? 'finished';
      button.disabled = pending || (action?.kind === 'rewarded' && !playable);
      if (pending) setText(button, 'Ожидаем видео…');
      else if (!action) setText(button, 'Неделя завершена');
      else if (action.kind === 'gift') setText(button, 'Открыть сундук');
      else if (action.kind === 'free') setText(button, `Забрать · ${treasureRewardText(action.reward)}`);
      else {
        const label = tag('span', '', playable ? `▶ Видео · ${treasureRewardText(action.reward)}` : 'Видео недоступно');
        const next = period?.config.steps[(period?.step ?? 0) + 1];
        if (playable && next?.kind === 'free') label.append(tag('small', '', `Следом дар: ${treasureRewardText(next.reward)}`));
        button.replaceChildren(label);
      }
    },
    celebrate(item: string, gift: boolean) {
      if (!dialog.open || document.hidden || document.documentElement.dataset.reduced === 'true') return;
      const node = [...board.querySelectorAll<HTMLElement>('.treasure-stop')].find(el => el.dataset.item === item);
      const object = node?.querySelector<HTMLElement>('.treasure-object');
      if (!object) return;
      object.animate([
        { transform: 'scale(.94)', opacity: .85 }, { transform: 'scale(1.09)', offset: .35 }, { transform: 'scale(1)', opacity: 1 },
      ], { duration: gift ? 520 : 210, easing: 'ease-out' });
      const next = board.querySelector<HTMLElement>('.treasure-stop[data-state=ready]');
      const path = [...board.querySelectorAll<SVGPathElement>('[data-toward]')].find(el => el.dataset.toward === next?.dataset.item);
      if (path) {
        const pulse = path.cloneNode() as SVGPathElement;
        pulse.removeAttribute('data-toward');
        pulse.setAttribute('data-aura', '');
        pulse.setAttribute('pathLength', '1');
        pulse.setAttribute('stroke-dasharray', '.34 1');
        pulse.setAttribute('stroke-width', '6');
        path.after(pulse);
        const running = pulse.getAnimations();
        void Promise.allSettled(running.map(animation => animation.finished)).then(() => pulse.remove());
      }
      if (!gift) return;
      stopOpening?.();
      paintChest ??= createLaretsChestPainter();
      const film = tag('canvas', 'treasure-chest-film');
      film.width = 240;
      film.height = 233;
      film.setAttribute('aria-hidden', 'true');
      object.append(film);
      let raf = 0;
      let previous = -1;
      const began = performance.now();
      stopOpening = () => {
        cancelAnimationFrame(raf);
        object.removeAttribute('data-opening');
        film.remove();
        stopOpening = undefined;
      };
      const paint = (now: number) => {
        const t = (now - began) / 440;
        if (t >= 1 || !object.isConnected || !dialog.open || document.hidden ||
            document.documentElement.dataset.reduced === 'true') { stopOpening?.(); return; }
        const frame = Math.floor(Math.max(0, t) * 21);
        if (frame !== previous && paintChest?.(film, frame)) {
          previous = frame;
          object.setAttribute('data-opening', '');
        }
        raf = requestAnimationFrame(paint);
      };
      raf = requestAnimationFrame(paint);
    },
  };
}
