import assert from 'node:assert/strict';

/** Observe browser paints without replacing the save, navigation or renderer. */
export async function observeLevelTransition(page, action) {
  await page.evaluate(action => {
    const app = document.querySelector('#app');
    const before = app.dataset.presentedDeal;
    const sample = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
    const state = { before, frames: [], ended: false };
    window.__levelTransitionFrames = state;
    document.querySelector(action).addEventListener('click', () => {
      const start = performance.now();
      function frame(now) {
        const deal = app.dataset.presentedDeal;
        const canvas = document.querySelector('#game-surface canvas');
        const result = document.querySelector('#result');
        const next = { ms: Math.round(now - start), screen: app.dataset.screen, deal,
          home: sample(document.querySelector('#home')), result: result.open && sample(result),
          board: Boolean(canvas && sample(canvas) && sample(document.querySelector('#play-screen'))),
          dealing: document.querySelector('#game-root').dataset.dealing };
        state.frames.push(next);
        state.ended = !!(deal && deal !== before && !next.result && next.board && next.dealing === '0');
        if (!state.ended && state.frames.length < 7200) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }, { once: true, capture: true });
  }, action);
}

export const readLevelTransition = page => page.evaluate(() => window.__levelTransitionFrames);

export function assertContinuousLevelTransition({ before, frames, ended }, animated = true) {
  assert(ended && frames.length > 1, 'The newly dealt board was never painted');
  assert(frames.every(frame => !frame.home && frame.screen === 'game'), 'A Home frame interrupted the transition');
  assert(frames.every(frame => frame.result || frame.board && frame.deal && frame.deal !== before),
    'The result uncovered a blank or old board before the new deal painted');
  if (animated) assert(frames.some(frame => !frame.result && frame.board && Number(frame.dealing) > 0), 'The normal deal animation was not visible');
}
