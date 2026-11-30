import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { findDeal } from '../../src/content/campaign';
import { applyBoard } from '../../src/domain/engine';
import { campaignId } from '../../src/domain/progression';
import { heritageThemes, isHeritageDealId } from '../../src/content/heritage';
import { read, move } from './wallet-fixture';

test.skip(process.env.ASOC_R257_UI !== '1', 'Dedicated heritage RC with actual clean-start progression');

test('clean profile completes the first thirteen levels with the versioned themes', async ({ page }) => {
  // This end-to-end check drives hundreds of real gestures. The runner can
  // take longer than the six minutes used for the first hosted execution.
  test.setTimeout(660_000);
  const out = '.recording/issue257/progression';
  mkdirSync(out, { recursive: true });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();

  const results = [];
  for (let level = 1; level <= 13; level++) {
    await expect(page.locator('#level-number')).toHaveText(`Уровень ${level}`);
    const initial = await read(page);
    const deal = findDeal(initial.attempt.dealId)!;
    expect(deal.campaignLevel).toBe(level);
    const theme = heritageThemes[level];
    expect(isHeritageDealId(deal.id)).toBe(Boolean(theme));
    if (theme) expect(deal.cards[theme.category].text).toBe(theme.leader[0]);
    for (const [index, action] of deal.winningPath.entries()) {
      const dialog = page.locator('#learn-rule[open]');
      if (await dialog.isVisible()) await dialog.locator('.primary[data-lesson-close]').tap();
      await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
      const before = await read(page);
      const expected = applyBoard(before.attempt.board, action, deal);
      if (typeof expected === 'string') throw Error(`${deal.id} move ${index}: ${expected}`);
      await move(page, deal, action);
      await expect.poll(async () => (await read(page)).attempt.board).toEqual(expected.board);
      if (theme && index === 0) {
        await page.screenshot({ path: `${out}/L${level}-player-start.png` });
      }
      // The real board intentionally locks input during a draw or collection animation.
      if (action.type !== 'transfer') await page.waitForTimeout(175);
    }

    await expect(page.locator('#result[open]')).toBeVisible();
    const won = await read(page);
    expect(won.platform?.completedCampaign.filter(id => id === campaignId(level))).toHaveLength(1);
    expect(won.attempt.payout?.filter(grant => grant.reason === 'win')).toHaveLength(1);
    results.push({ level, dealId: deal.id, actions: deal.winningPath.length, theme: theme?.category, payout: won.attempt.payout });
    writeFileSync(out + '/progress.json', JSON.stringify(results, null, 2));
    console.log(`Heritage progression: L${level}, ${deal.winningPath.length} player actions`);
    if (theme) {
      await page.screenshot({ path: `${out}/L${level}-win.png` });
    }
    if (level < 13) await page.locator('#next-level').tap();
  }
});
