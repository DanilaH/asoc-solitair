import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { boardFrame, layout } from '../../src/game/layout';
import type { Deal, Save } from '../../src/domain/types';

const enabled = process.env.ASOC_ISSUE271 === '1';
test.skip(!enabled, 'Target the production issue271 candidate');
const key = 'asoc-solitaire.save.v1';
const fixtures: Array<{ level: number; deal: Deal; save: Save; id: string; artwork: string;
  assets: Array<{ path: string }> }> = enabled
  ? JSON.parse(readFileSync('.recording/issue273/card-fixtures.json', 'utf8'))
  : [];

for (const { level, deal, save, id, artwork, assets } of fixtures) {
  test(`C10 keeps the original L${level} deal and loads the themed card in the real reader`, async ({ page }, info) => {
    const compact = info.project.name === 'compact';
    await page.setViewportSize(compact ? { width: 320, height: 480 } : { width: 390, height: 844 });
    await page.addInitScript(({ key, save }) => localStorage.setItem(key, JSON.stringify(save)), { key, save });
    await page.goto('/');
    const app = page.locator('#app');
    await expect(app).toHaveAttribute('data-ready', 'true');
    await expect(app).toHaveAttribute('data-cozy', save.settings.cozyCosmetic!);
    if (await page.locator('#treasure-intro[open]').count()) await page.locator('#treasure-intro [data-close]').last().tap();
    await page.locator('#home-play').tap();
    await expect(app).toHaveAttribute('data-screen', 'game');
    const root = page.locator('#game-root[data-dealing="0"]');
    await expect(root).toBeVisible();
    const rect = (await root.boundingBox())!;
    const { deckSide, deckPosition } = save.settings;
    const frame = boardFrame(rect.width, rect.height, deckPosition, deal);
    const poses = layout(save.attempt.board, deal, frame, deckSide, deckPosition).poses;
    const pose = poses.find(item => item.id === id)!;
    const boardLog = await page.evaluate(key => (JSON.parse(localStorage.getItem(key)!) as Save).attempt, key);
    expect(boardLog.dealId).toBe(deal.id);
    expect(boardLog.board).toEqual(save.attempt.board);
    await page.screenshot({ path: info.outputPath('board.png'), scale: 'css' });

    await page.locator('#inspect').tap();
    await page.touchscreen.tap(rect.x + frame.offsetX + pose.x * frame.unit, rect.y + pose.y * frame.unit);
    await expect(page.locator('#inspect-dialog')).toBeVisible();
    await expect(page.locator('#word-title')).toHaveText(deal.cards[id].text);
    const img = page.locator('#word-image');
    await expect(img).toHaveAttribute('src', artwork);
    await expect.poll(() => img.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await page.screenshot({ path: info.outputPath('reader.png'), scale: 'css' });
    for (const image of assets) expect((await page.request.get('/' + image.path)).ok()).toBe(true);
    await page.locator('#inspect-dialog button.primary').tap();
    const after = await page.evaluate(key => (JSON.parse(localStorage.getItem(key)!) as Save).attempt, key);
    expect(after).toEqual(boardLog);
  });
}
