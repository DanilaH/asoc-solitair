import { campaignMilestones, type CampaignFeature } from '../domain/campaign-curriculum';
import { casualIcon } from './casual-ui';
import { laretsClosed } from './larets-victory';

import { cozyBack, cozyCosmetics } from '../domain/cozy-cosmetics';

type Milestone = (typeof campaignMilestones)[number];
type PathGoal = { end: number; feature?: Milestone['feature']; title: string; back?: string; legacyArt?: string };
const legacyGoals = [{ end: 10, title: 'Стол «Чернила»', art: 'art/generated/looks.webp' },
  { end: 20, title: 'Рубашка «Ромбы»', art: 'art/generated/card-back-diamonds-012.webp' }];
export const victoryGoals = [...new Set([...campaignMilestones.map(item => item.level - 1), ...cozyCosmetics.map(item => item.clears), ...legacyGoals.map(item => item.end)])]
  .sort((a, b) => a - b).map(end => {
    const mechanic = campaignMilestones.find(item => item.level - 1 === end);
    const cosmetic = cozyCosmetics.find(item => item.clears === end);
    const legacy = legacyGoals.find(item => item.end === end);
    const title = [mechanic?.title, cosmetic?.title, legacy?.title].filter(Boolean).join(' · ');
    return { end, feature: mechanic?.feature, title, back: cosmetic && cozyBack(cosmetic.id), legacyArt: legacy?.art };
  });
const icons: Partial<Record<CampaignFeature, Parameters<typeof casualIcon>[0]>> = {
  hint: 'hint', daily: 'dailyDeal', undo: 'undo', collection: 'album', joker: 'joker',
  treasure: 'gift', keys: 'key', shuffle: 'shuffle', ordered: 'link', puzzle: 'album', ice: 'lock',
  bound: 'link', magnet: 'link', hammer: 'draw',
};
const specific: Partial<Record<CampaignFeature, string>> = {
  keys: 'art/generated/special-v1/key.webp',
  treasure: laretsClosed,
  puzzle: 'art/rewards269/halves.webp',
  ordered: 'art/rewards269/ordered.webp',
  ice: 'art/generated/special-v1/card-frozen.webp',
  bound: 'art/generated/special-v1/scissors.webp',
  magnet: 'art/generated/special-v1/magnet.webp',
  hammer: 'art/generated/special-v1/hammer-special.webp',
};

function pathPart(goal: PathGoal, clears: number, before: number, earned: boolean) {
  const row = Object.assign(document.createElement('div'), { className: 'curriculum-path' });
  row.setAttribute('aria-hidden', 'true');
  const end = goal.end;
  const start = victoryGoals[victoryGoals.findIndex(item => item.end === end) - 1]?.end ?? 0;
  const steps = end - start;
  const progress = Math.max(0, Math.min(steps, clears - start));
  const prior = Math.max(0, Math.min(steps, before - start));
  const remaining = steps - progress;
  row.toggleAttribute('data-earned', earned);
  row.toggleAttribute('data-near', remaining === 1);
  row.toggleAttribute('data-dense', steps >= 10);
  row.style.setProperty('--previous', String(prior / steps));
  row.style.setProperty('--progress', String(progress / steps));
  const title = Object.assign(document.createElement('strong'), { className: 'curriculum-title', textContent: goal.title });
  const track = Object.assign(document.createElement('span'), { className: 'curriculum-line' });
  const visibleSteps = Math.min(steps, 9);
  if (visibleSteps < steps) row.setAttribute('data-condensed', '');
  for (let display = 0; display <= visibleSteps; display++) {
    const i = Math.round(display * steps / visibleSteps);
    const step = document.createElement('i');
    step.toggleAttribute('data-filled', i <= progress);
    step.toggleAttribute('data-destination', i === steps);
    step.toggleAttribute('data-fresh', progress > prior && i === progress);
    track.append(step);
  }
  const caption = Object.assign(document.createElement('span'), {
    className: 'curriculum-caption', textContent: earned ? 'Открыто' : 'Побед до открытия: ' + remaining,
  });
  const images = document.createElement('span'); images.className = 'curriculum-icon';
  if (goal.feature) {
    const mechanic = casualIcon(icons[goal.feature] ?? 'medal');
    if (specific[goal.feature]) mechanic.src = specific[goal.feature]!;
    images.append(mechanic);
  }
  for (const url of [goal.back, goal.legacyArt]) {
    if (!url) continue;
    const image = document.createElement('img'); image.alt = ''; image.src = url;
    images.append(image);
  }
  images.toggleAttribute('data-combined', images.children.length > 1);
  row.append(title, track, caption, images);
  return row;
}

export function createCurriculumVictory(root: HTMLElement) {
  let prepareFinal: (() => void) | undefined;

  function finish() {
    prepareFinal?.();
    prepareFinal = undefined;
    root.querySelector('.curriculum-path')?.removeAttribute('data-motion');
  }

  function render(clears: number | undefined, previousClears: number | undefined, motion: boolean) {
    finish();
    root.replaceChildren();
    const next = clears === undefined ? undefined : victoryGoals.find(goal => goal.end > clears);
    const old = previousClears === undefined ? undefined : victoryGoals.find(goal => goal.end > previousClears);
    const earned = clears !== undefined && old !== undefined && clears >= old.end;
    root.hidden = clears === undefined || !next && !earned;
    if (root.hidden || clears === undefined) {
      root.removeAttribute('aria-label');
      return;
    }
    const label = next ? `${next.title}. Побед до открытия: ${next.end - clears}.` : '';
    root.setAttribute('aria-label', earned ? `Открыто: ${old.title}. ${label}` : label);
    if (earned && motion) {
      const staged = pathPart(old, clears, previousClears!, true);
      staged.dataset.motion = 'earned';
      root.append(staged);
      const final = next && pathPart(next, clears, clears, false);
      prepareFinal = () => {
        staged.removeAttribute('data-motion');
        if (final) root.replaceChildren(final);
      };
    } else if (earned && (!motion || !next)) {
      const final = pathPart(old, clears, previousClears!, true);
      if (next) final.querySelector('.curriculum-caption')!.textContent = 'Открыто · далее ' + next.title;
      root.append(final);
    } else if (next) {
      const final = pathPart(next, clears, previousClears ?? clears, false);
      if (motion && previousClears !== undefined && clears > previousClears) final.dataset.motion = 'step';
      root.append(final);
    }
  }
  return { render, finish };
}
