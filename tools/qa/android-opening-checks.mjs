import { isDeepStrictEqual } from 'node:util';

export function solitairePage(pages) {
  return pages.find(page => !page.isClosed() && /^https?:\/\/localhost(?:[/:]|$)/.test(page.url()));
}

export async function enterOpening(page, tap) {
  if (await page.locator('#home-play').isVisible()) await tap(page, '#home-play');
  await page.locator('#play-screen').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForSelector('#game-root[data-dealing="0"]');
}

export function savedOpeningMove(before, after, expectedBoard) {
  return after.attempt.id === before.attempt.id &&
    after.attempt.dealId === before.attempt.dealId &&
    !isDeepStrictEqual(before.attempt.board, after.attempt.board) &&
    isDeepStrictEqual(after.attempt.board, expectedBoard);
}
