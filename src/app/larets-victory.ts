export const laretsOpen = 'art/rewards269/larets-open.webp';
export const laretsClosed = 'art/rewards269/larets-closed.webp';
const coin = 'art/generated/coin.webp';
const puzzle = 'art/collection/puzzle.svg';
export const laretsDuration = 2100;

type Point = { x: number; y: number };
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function victoryFlight(from: Point, to: Point, time: number, bend: number): Point {
  const t = clamp(time);
  return { x: mix(from.x, to.x, t) + bend * 4 * t * (1 - t),
    y: mix(from.y, to.y, t) - 22 * 4 * t * (1 - t) };
}

export function createLaretsChestPainter() {
  const atlas = new Image();
  atlas.src = 'art/rewards269/larets-opening.webp';
  const closed = new Image();
  closed.src = laretsClosed;
  return (canvas: HTMLCanvasElement, frame: number) => {
    const context = canvas.getContext('2d');
    if (!context || !closed.complete || !closed.naturalWidth) return false;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (atlas.complete && atlas.naturalWidth)
      context.drawImage(atlas, frame % 7 * 240, Math.floor(frame / 7) * 233, 240, 233, 0, 0, canvas.width, canvas.height);
    else context.drawImage(closed, 0, 0, canvas.width, canvas.height);
    return true;
  };
}

function visibleRect(node: Element | null, dialog: HTMLDialogElement) {
  if (!node || !dialog.contains(node) || node.closest('[hidden]') || getComputedStyle(node).visibility !== 'visible') return;
  const rect = node.getBoundingClientRect();
  const bounds = dialog.getBoundingClientRect();
  if (rect.width < 1 || rect.height < 1 || rect.right <= bounds.left || rect.left >= bounds.right ||
      rect.bottom <= bounds.top || rect.top >= bounds.bottom) return;
  return rect;
}

type Sequence = {
  amount: number;
  puzzles: boolean;
  canRun: () => boolean;
  openSound: () => void;
  contactSound: () => void;
  walletArrival: (index: number) => void;
  finish: () => void;
};

/** A presentation of one already committed result. No writes or grants. */
export function createLaretsVictory(dialog: HTMLDialogElement) {
  const layer = dialog.querySelector<HTMLElement>('.victory-effects')!;
  const canvas = dialog.querySelector<HTMLCanvasElement>('.victory-chest-film')!;
  const chest = dialog.querySelector<HTMLImageElement>('.result-star > img')!;
  const reward = dialog.querySelector<HTMLElement>('#result-earnings')!;
  const title = dialog.querySelector<HTMLElement>('#result-title')!;
  const paintChest = createLaretsChestPainter();
  let stopCurrent: (() => void) | undefined;
  const finish = () => stopCurrent?.();

  function play(sequence: Sequence) {
    finish();
    const sparks = document.createElement('span');
    sparks.className = 'victory-sparks';
    for (const [index, x] of [-59, -42, -25, -11, 12, 25, 43, 60].entries()) {
      const glint = document.createElement('i');
      const y = -35 - (index % 3) * 18;
      glint.style.setProperty('--glint-x', x + 'px');
      glint.style.setProperty('--glint-y', y + 'px');
      glint.style.setProperty('--glint-delay', (520 + index % 4 * 24) + 'ms');
      sparks.append(glint);
    }
    chest.parentElement!.append(sparks);
    const tokens = [
      ...(sequence.amount > 0 ? [
        { kind: 'reward', start: 700, end: 1080, bend: -21 },
        { kind: 'reward', start: 760, end: 1140, bend: 10 },
        { kind: 'reward', start: 820, end: 1200, bend: 35 },
        { kind: 'wallet', start: 1230, end: 1665, bend: 83 },
        { kind: 'wallet', start: 1325, end: 1760, bend: 103 },
      ] : []),
      ...(sequence.puzzles ? [{ kind: 'puzzles', start: 870, end: 1280, bend: -30 },
        { kind: 'puzzles', start: 960, end: 1370, bend: 14 }] : []),
    ].map(timing => {
      const node = new Image();
      node.src = timing.kind === 'puzzles' ? puzzle : coin;
      node.alt = '';
      node.dataset.flight = timing.kind;
      node.hidden = true;
      layer.append(node);
      return { ...timing, node, finished: false, painted: false };
    });
    const animations = new Set<Animation>();
    const bounce = (node: Element, scale: number, duration: number) => {
      const animation = node.animate([{ scale: 1 }, { scale, offset: .34 }, { scale: 1 }], { duration, easing: 'ease-out' });
      animations.add(animation);
    };
    let contact = false, opened = false, frame = -1, walletArrivals = 0, raf = 0;
    let started: number | undefined;
    let longestFrame = 0;
    let previousTick: number | undefined;
    const rects = new ResizeObserver(() => {
      if (!dialog.open || dialog.inert) finish();
    });
    rects.observe(dialog);
    dialog.dataset.victory = 'running';
    stopCurrent = () => {
      stopCurrent = undefined;
      cancelAnimationFrame(raf);
      rects.disconnect();
      tokens.forEach(({ node }) => node.remove());
      sparks.remove();
      animations.forEach(animation => animation.cancel());
      delete dialog.dataset.victory;
      delete dialog.dataset.chestFilm;
      dialog.dataset.victoryMaxFrameMs = longestFrame.toFixed(1);
      sequence.finish();
    };

    const tick = (now: number) => {
      if (!dialog.open || dialog.inert || document.hidden || !sequence.canRun()) { finish(); return; }
      started ??= now;
      if (previousTick !== undefined) longestFrame = Math.max(longestFrame, now - previousTick);
      previousTick = now;
      const t = now - started;
      if (t >= laretsDuration) { finish(); return; }
      if (t < 535) {
        const next = t < 280 ? Math.floor(clamp((t - 100) / 180) * 9) : 10 + Math.floor(clamp((t - 280) / 245) * 10);
        if (frame !== next && paintChest(canvas, next)) {
          frame = next;
          dialog.dataset.chestFilm = '';
        }
      } else delete dialog.dataset.chestFilm;
      if (t >= 520 && !opened) {
        opened = true;
        sequence.openSound();
        bounce(title, 1.045, 390);
      }
      const bounds = layer.getBoundingClientRect();
      const chestRect = visibleRect(chest, dialog);
      if (bounds.width && bounds.height) {
        const project = (point: Point) => ({ x: (point.x - bounds.left) * layer.clientWidth / bounds.width,
          y: (point.y - bounds.top) * layer.clientHeight / bounds.height });
        const center = (rect: DOMRect) => project({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
        const chestScale = chestRect && chest.naturalWidth > 0 && chest.naturalHeight > 0
          ? Math.min(chestRect.width / chest.naturalWidth, chestRect.height / chest.naturalHeight) : 0;
        const mouth = chestRect && chestScale > 0 && project({
          x: chestRect.left + chestRect.width / 2 + chest.naturalWidth * chestScale * .05,
          y: chestRect.top + chestRect.height / 2 + chest.naturalHeight * chestScale * .05,
        });
        const rewardRect = visibleRect(reward.querySelector('.casual-icon'), dialog);
        const walletIcon = dialog.querySelector('#wallet-open .coin-icon');
        const walletRect = visibleRect(walletIcon, dialog);
        const puzzleIcon = dialog.querySelector('#larets-puzzles img');
        const puzzleRect = visibleRect(puzzleIcon, dialog);
        for (const token of tokens) {
          if (token.finished || t < token.start) continue;
          const from = token.kind === 'wallet' ? rewardRect && center(rewardRect) : mouth;
          const target = token.kind === 'wallet' ? walletRect : token.kind === 'reward' ? rewardRect : puzzleRect;
          if (!from || !target) { token.finished = token.node.hidden = true; continue; }
          const phase = clamp((t - token.start) / (token.end - token.start));
          const position = victoryFlight(from, center(target), phase, token.bend * Math.min(1, bounds.width / 390));
          token.node.style.transform = `translate(${position.x}px, ${position.y}px) translate(-50%, -50%) scale(${mix(1, .66, phase)})`;
          token.node.style.opacity = String(Math.min(1, phase * 10));
          if (phase < 1) { token.node.hidden = false; token.painted = true; continue; }
          token.finished = true;
          // Paint the terminal sample at the actual icon before retiring the token.
          token.node.hidden = !token.painted;
          if (!token.painted) continue;
          requestAnimationFrame(() => { token.node.hidden = true; });
          if (token.kind === 'reward' && !contact) {
            contact = true;
            bounce(reward, 1.09, 280);
          } else if (token.kind === 'wallet') {
            sequence.walletArrival(++walletArrivals);
            if (walletIcon && walletArrivals === 2) {
              bounce(walletIcon, 1.14, 230);
              sequence.contactSound();
            }
          } else if (token.kind === 'puzzles' && puzzleIcon) bounce(puzzleIcon, 1.12, 190);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  return { play, finish };
}
