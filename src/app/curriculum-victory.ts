import { campaignMilestones, nextCampaignMilestone, type CampaignFeature } from '../domain/campaign-curriculum';
import { casualIcon } from './casual-ui';

type Milestone = (typeof campaignMilestones)[number];
const icons: Partial<Record<CampaignFeature, Parameters<typeof casualIcon>[0]>> = {
  hint: 'hint', daily: 'dailyDeal', undo: 'undo', collection: 'album', joker: 'joker',
  treasure: 'gift', keys: 'key', shuffle: 'shuffle', ordered: 'link', puzzle: 'album', ice: 'lock',
  bound: 'link', magnet: 'link', hammer: 'draw',
};
const specific: Partial<Record<CampaignFeature, string>> = {
  puzzle: 'art/collection/puzzle.svg',
  ice: 'art/generated/special-v1/card-frozen.webp',
  bound: 'art/generated/special-v1/scissors.webp',
  magnet: 'art/generated/special-v1/magnet.webp',
  hammer: 'art/generated/special-v1/hammer-special.webp',
};

function pathPart(goal: Milestone, clears: number, before: number, earned: boolean) {
  const row = Object.assign(document.createElement('div'), { className: 'curriculum-path' });
  row.setAttribute('aria-hidden', 'true');
  const end = goal.level - 1;
  const previous = campaignMilestones[campaignMilestones.findIndex(item => item.feature === goal.feature) - 1];
  const start = previous ? previous.level - 1 : 0;
  const steps = end - start;
  const progress = Math.max(0, Math.min(steps, clears - start));
  const prior = Math.max(0, Math.min(steps, before - start));
  const remaining = steps - progress;
  row.toggleAttribute('data-earned', earned);
  row.toggleAttribute('data-near', remaining === 1);
  row.style.setProperty('--previous', String(prior / steps));
  row.style.setProperty('--progress', String(progress / steps));
  const title = Object.assign(document.createElement('strong'), { className: 'curriculum-title', textContent: goal.title });
  const track = Object.assign(document.createElement('span'), { className: 'curriculum-line' });
  for (let i = 0; i <= steps; i++) {
    const step = document.createElement('i');
    step.toggleAttribute('data-filled', i <= progress);
    step.toggleAttribute('data-destination', i === steps);
    step.toggleAttribute('data-fresh', progress > prior && i === progress);
    track.append(step);
  }
  const caption = Object.assign(document.createElement('span'), {
    className: 'curriculum-caption', textContent: earned ? 'Открыто' : 'Побед до открытия: ' + remaining,
  });
  const image = casualIcon(icons[goal.feature] ?? 'medal', 'curriculum-icon');
  if (specific[goal.feature]) image.src = specific[goal.feature]!;
  row.append(title, track, caption, image);
  return row;
}

export function createCurriculumVictory(root: HTMLElement) {
  let active: Animation | undefined;
  let prepareFinal: (() => void) | undefined;

  function finish() {
    prepareFinal?.();
    prepareFinal = undefined;
    active?.cancel();
    active = undefined;
  }

  function render(clears: number | undefined, previousClears: number | undefined, motion: boolean) {
    finish();
    root.replaceChildren();
    const next = clears === undefined ? undefined : nextCampaignMilestone(clears);
    const old = previousClears === undefined ? undefined : nextCampaignMilestone(previousClears);
    const earned = clears !== undefined && old !== undefined && clears >= old.firstClearsRequired;
    root.hidden = clears === undefined || !next && !earned;
    if (root.hidden || clears === undefined) {
      root.removeAttribute('aria-label');
      return;
    }
    const label = next ? `${next.title}. Побед до открытия: ${next.remaining}.` : '';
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
      const animation = root.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1230 });
      active = animation;
      void animation.finished.then(() => {
        if (active === animation) finish();
      }, () => {});
    } else if (next) {
      const final = pathPart(next, clears, previousClears ?? clears, false);
      if (motion && previousClears !== undefined && clears > previousClears) final.dataset.motion = 'step';
      root.append(final);
    } else if (earned) {
      root.append(pathPart(old, clears, previousClears!, true));
    }
  }
  return { render, finish };
}
