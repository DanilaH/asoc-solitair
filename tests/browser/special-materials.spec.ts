import { test, expect, type Page } from '@playwright/test';
import { campaignDeals, findDeal } from '../../src/content/campaign';
import { extendedRecords } from '../../src/content/campaign-meta-bank';
import { applyBoard, sourceCards } from '../../src/domain/engine';
import { cardMaterialState } from '../../src/game/special-card-state';
import { specialCardCues } from '../../src/game/special-card-feedback';
import { boardFrame, layout } from '../../src/game/layout';
import { profileAt, play } from '../fixtures/functional-audit-225';
import { read } from './wallet-fixture';
import type { Deal, BoardCommand } from '../../src/domain/types';

test.skip(process.env.VITE_ASOC_PROFILE !== 'c8-release-v1' || process.env.VITE_HITAPPS_FIXTURES !== '1', 'Dedicated ordinary fixture evidence');
test.use({ video: 'on' });

function transition(kind: 'cut' | 'thaw' | 'join') {
  const bank = [...campaignDeals, ...Array.from({ length: 120 }, (_, i) => findDeal(extendedRecords(81 + i)[0].deal.id + '-core-stage1-v1-m1')!)];
  for (const deal of bank) {
    let before = deal.initial;
    for (const [index, action] of deal.winningPath.entries()) {
      const next = applyBoard(before, action, deal); if (typeof next === 'string') throw Error(next);
      if (specialCardCues(before, next.board, deal).some(c => c.kind === kind)) return { deal, index };
      before = next.board;
    }
  }
  throw Error('Missing real campaign transition: ' + kind);
}
async function touch(page: Page, deal: Deal, action: BoardCommand) {
  const { settings, attempt, revision } = await read(page), box = (await page.locator('#game-root').boundingBox())!;
  const frame = boardFrame(box.width, box.height, settings.deckPosition, deal);
  const geometry = layout(attempt.board, deal, frame, settings.deckSide, settings.deckPosition);
  const tap = (p: { x: number; y: number }) => page.touchscreen.tap(box.x + frame.offsetX + p.x * frame.unit, box.y + p.y * frame.unit);
  if (action.type !== 'transfer') await tap(geometry.stock);
  else {
    const ids = sourceCards(attempt.board, action.from, deal, action.root), first = geometry.poses.find(p => p.id === ids[0])!;
    const above = geometry.poses.find(p => p.id === ids[1]);
    await tap(above && above.y > first.y ? { x: first.x, y: first.y - 83 + (above.y - first.y) / 2 } : first);
    await tap(geometry.targets.find(t => t.location.kind === action.to.kind && t.location.index === action.to.index)!);
  }
  await expect.poll(async () => (await read(page)).revision).toBeGreaterThan(revision);
}

for (const [kind, reduced] of [['cut', false], ['cut', true], ['join', false]] as const) test(`native ${kind} survives Undo, reload and muted/reduced=${reduced}`, async ({ page }, info) => {
  test.setTimeout(45000);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as { materialAudio: number[] }; w.materialAudio = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) { if (this.buffer) w.materialAudio.push(this.buffer.length); return start.apply(this, args); };
  });
  const { deal, index } = transition(kind), save = play(profileAt(deal, 'material-interrupt'), deal, deal.winningPath.slice(0, index));
  save.settings.reducedMotion = reduced; save.settings.sfx = !reduced;
  save.profile.undos = 5;
  await page.addInitScript(s => { if (!localStorage.getItem('asoc-solitaire.save.v1')) localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(s)); }, save);
  await page.goto('/'); await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  await page.locator('#home-play').tap(); await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
  if (await page.locator('#learn-rule').isVisible()) await page.locator('#learn-rule [data-close]').tap();
  await page.waitForTimeout(350);
  const before = (await read(page)).attempt.board, action = deal.winningPath[index];
  const expected = applyBoard(before, action, deal); if (typeof expected === 'string') throw Error(expected);
  await touch(page, deal, action);
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(expected.board);
  await page.locator('#undo').tap();
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(before);
  await page.waitForTimeout(500); await expect(page.locator('#game-root')).toHaveAttribute('data-material-effects', '0');
  await page.reload(); await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true');
  expect((await read(page)).attempt.board).toEqual(before);
  await page.locator('#home-play').tap(); await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
  await touch(page, deal, action); await expect.poll(async () => (await read(page)).attempt.board).toEqual(expected.board);
  await page.waitForTimeout(600); await expect(page.locator('#game-root')).toHaveAttribute('data-material-effects', '0');
  await page.screenshot({ path: info.outputPath(`${kind}-reduced-${reduced}.png`), scale: 'css' });
  const audio = await page.evaluate(() => (window as unknown as { materialAudio: number[] }).materialAudio);
  if (reduced) expect(audio).toEqual([]); else expect(audio).toContain(kind === 'cut' ? 6174 : 4851); // actual recorded .28s cut / .22s join
  expect(errors).toEqual([]);
  expect(Object.keys(before.hitapps!.cards).some(id => kind === 'cut' ? cardMaterialState(before, deal, id).bound : cardMaterialState(before, deal, id).puzzle)).toBe(true);
});
