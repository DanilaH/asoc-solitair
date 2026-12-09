import type { Page } from '@playwright/test';

const eventControls = new Set(['#daily-play', '#daily-resume-old', '#calendar-open', '#daily-bonus-open', '#daily-tasks-open',
  '#win-cycle-open', '#campaign-liveops-open']);
const collectionControls = new Set(['#appearance-open', '#picture-home', '#collection-open', '#collection-gallery-open']);

/** Route public controls through the new Home shell when the current fixture has it. */
export async function visitHomeControl(page: Page, selector: string) {
  const nav = page.locator('#home[data-collection-shell]:visible');
  if (!await nav.count()) return;
  const tab = eventControls.has(selector) ? '#menu-events' :
    collectionControls.has(selector) ? '#menu-collection' : selector === '#home-play' ? '#menu-home' : undefined;
  if (!tab) return;
  const destination = nav.locator(tab);
  if (await destination.getAttribute('aria-current') !== 'page') await destination.tap();
  const list = nav.locator('#collection-events-list');
  if (tab === '#menu-events' && ['#daily-bonus-open','#daily-tasks-open','#win-cycle-open','#campaign-liveops-open'].includes(selector)
    && !await list.isVisible()) await nav.locator('#events-view-all').tap();
}
