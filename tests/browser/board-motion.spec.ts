import {campaignId} from '../../src/domain/progression';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { legacyCampaignDeals as campaignDeals } from '../../src/content/campaign';
import { dispatch, freshSave, sourceCards } from '../../src/domain/engine';
import { resolveHint } from '../../src/domain/hint';
import { boardFrame, cardMetrics, layout } from '../../src/game/layout';
import { recordedSamples } from './audio-fixture';
import type { Save } from '../../src/domain/types';

const deal = campaignDeals[5], first = deal.winningPath[0], cmd = deal.winningPath[1];
const read = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('asoc-solitaire.save.v1')!) as Save);
type Audio = { at: number; rate: number; hash: number };
async function seed(page: Page, reduced = false) {
  await page.addInitScript(() => {
    const w = window as typeof window & { __motionAudio: Audio[] }; w.__motionAudio = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const b = this.buffer, data = b?.getChannelData(0); let hash = 2166136261;
      if (data) for (let i = 0; i < Math.min(2048, data.length); i++) hash = Math.imul(hash ^ Math.round(data[i] * 1e6), 16777619);
      w.__motionAudio.push({ at: performance.now(), rate: b?.sampleRate ?? 0, hash: hash >>> 0 }); return start.apply(this, args);
    };
  });
  await page.goto('/'); await page.locator('#app[data-ready=true]').waitFor();
  const save = dispatch(freshSave(deal, 'board-motion'), first, deal).next;
  save.settings.sfx = true; save.settings.reducedMotion = reduced;
  save.platform = { receipts: [], continuedAttempts: [], continueCredits: 0, lastFullscreenAt: 0, winsSinceInterstitial: 0, completedCampaign: campaignDeals.slice(0, 79).map(d => campaignId(d.campaignLevel!)) };
  save.campaign = { version: 1, tutorials: ['intro:joker','intro:ordered','intro:keys','learn:category','learn:match','learn:stock','hint-demo','undo-used'] };
  await page.evaluate(s => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(s)), save);
  await page.reload(); await page.locator('#app[data-ready=true]').waitFor(); await page.locator('#home-play').tap(); await page.waitForTimeout(350);
  const r = (await page.locator('#game-root').boundingBox())!, f = boardFrame(r.width, r.height, save.settings.deckPosition, deal);
  const g = layout(save.attempt.board, deal, f, save.settings.deckSide, save.settings.deckPosition);
  const point = (p: { x: number; y: number }) => ({ x: r.x + f.offsetX + p.x * f.unit, y: r.y + p.y * f.unit });
  const hint = resolveHint(save.attempt.board, deal); if (hint.status !== 'SOLVED' || hint.action.type !== 'transfer') throw Error('Expected a verified transfer hint');
  const action = hint.action;
  const a = point(g.poses.find(p => p.id === sourceCards(save.attempt.board, action.from, deal).at(-1))!);
  const b = point(g.targets.find(t => t.location.kind === action.to.kind && t.location.index === action.to.index)!);
  return { before: await read(page), a, b, f, r, action };
}
async function changedStrip(image: Buffer, baseline: Buffer, p: { x: number; y: number }, unit: number) {
  const w = Math.round(cardMetrics(deal).width * unit * .55), h = Math.max(2, Math.round(6 * unit));
  const roi = { left: Math.round(p.x - w / 2), top: Math.round(p.y + cardMetrics(deal).height * unit / 2 - 8 * unit), width: w, height: h };
  const [current, old] = await Promise.all([sharp(image).extract(roi).removeAlpha().raw().toBuffer(), sharp(baseline).extract(roi).removeAlpha().raw().toBuffer()]);
  let sum = 0; for (let i = 0; i < old.length; i++) sum += Math.abs(current[i] - old[i]); return sum / old.length;
}

test('a paid hint stages the source before the destination, repeats for free and yields to a real move', async ({ page }) => {
  const { before, a, b, f, action } = await seed(page);
  await page.clock.install(); await page.clock.pauseAt(new Date());
  const baseline = await page.screenshot({ scale: 'css' });
  await page.touchscreen.tap(a.x, a.y); await page.locator('#hint').tap();
  await expect.poll(async () => (await read(page)).profile.hints).toBe(before.profile.hints - 1);
  let peakSource = 0, earlyDestination = 0;
  let origin = baseline;
  // The source glow and the ghost fade at different rates. Sample the
  // source-only phase, before the gesture starts travelling at 220 ms.
  for (const elapsed of [48, 16, 16, 16, 16, 16, 16, 16]) {
    await page.clock.runFor(elapsed);
    const frame = await page.screenshot({ scale: 'css' });
    const source = await changedStrip(frame, baseline, a, f.unit);
    if (source > peakSource) { peakSource = source; origin = frame; }
    earlyDestination = Math.max(earlyDestination, await changedStrip(frame, baseline, b, f.unit));
  }
  await test.info().attach('hint-source', { body: origin, contentType: 'image/png' });
  expect(peakSource).toBeGreaterThan(12);
  expect(earlyDestination).toBeLessThan(3);
  await page.clock.runFor(610);
  const destination = await page.screenshot({ scale: 'css', path: test.info().outputPath('hint-destination.png') });
  expect(await changedStrip(destination, baseline, b, f.unit)).toBeGreaterThan(10);
  expect((await read(page)).attempt.board).toEqual(before.attempt.board);
  await page.locator('#hint').tap(); await page.clock.runFor(120);
  expect((await read(page)).profile.hints).toBe(before.profile.hints - 1);
  await page.touchscreen.tap(a.x, a.y); await page.touchscreen.tap(b.x, b.y);
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(dispatch(before, action, deal).next.attempt.board);
  await page.clock.runFor(2500);
  expect((await read(page)).profile.hints).toBe(before.profile.hints - 1);
  await page.locator('#undo').tap(); await page.clock.runFor(300);
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(before.attempt.board);
});

test('reduced-motion hint stays still and pause removes its presentation without changing the board', async ({ page }) => {
  const { before } = await seed(page, true);
  await page.clock.install(); await page.clock.pauseAt(new Date()); await page.locator('#hint').tap();
  await expect.poll(async () => (await read(page)).profile.hints).toBe(before.profile.hints - 1);
  await page.clock.runFor(300);
  const a = await page.screenshot({ scale: 'css' }); await page.clock.runFor(2500);
  expect(await page.screenshot({ scale: 'css' })).toEqual(a);
  await page.locator('#menu').tap(); await page.locator('#settings-done').tap(); await page.clock.runFor(300);
  expect((await read(page)).attempt.board).toEqual(before.attempt.board);
  await page.screenshot({ path: test.info().outputPath('reduced-after-pause.png') });
});

function isTransfer(call: Audio) {
  return [0, 1, 2].some(v => { const data = recordedSamples('transfer', v); let hash = 2166136261; for (let i = 0; i < Math.min(2048, data.length); i++) hash = Math.imul(hash ^ Math.round(data[i] * 1e6), 16777619); return (hash >>> 0) === call.hash; });
}
test('a drop already over its slot contacts sooner than a long tap transfer, preserving exact Undo', async ({ page, context }) => {
  const { before, a, b, action } = await seed(page);
  expect(cmd).toEqual(action);
  await page.clock.install(); await page.clock.pauseAt(new Date());
  const contact = async (start: number) => {
    const calls = await page.evaluate(() => (window as typeof window & { __motionAudio: Audio[] }).__motionAudio);
    const last = calls.filter(c => c.at >= start && isTransfer(c)).at(-1); expect(last).toBeDefined(); return last!.at - start;
  };
  await page.touchscreen.tap(a.x, a.y); const tapAt = await page.evaluate(() => performance.now()); await page.touchscreen.tap(b.x, b.y);
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(dispatch(before, cmd, deal).next.attempt.board); await page.clock.runFor(250);
  const far = await contact(tapAt);
  await page.locator('#undo').tap(); await expect.poll(async () => (await read(page)).attempt.board).toEqual(before.attempt.board); await page.clock.runFor(300);
  const c = await context.newCDPSession(page), finger = { x: b.x, y: b.y + 68 };
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
  for (let i = 1; i <= 10; i++) { await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (finger.x - a.x) * i / 10, y: a.y + (finger.y - a.y) * i / 10 }] }); await page.clock.runFor(16); }
  await page.clock.runFor(100); const dropAt = await page.evaluate(() => performance.now()); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await c.detach();
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(dispatch(before, cmd, deal).next.attempt.board); await page.clock.runFor(250);
  const near = await contact(dropAt); expect(near + 25).toBeLessThan(far);
  await test.info().attach('contact-timings', { body: JSON.stringify({ near, far }), contentType: 'application/json' });
  await page.locator('#undo').tap(); await expect.poll(async () => (await read(page)).attempt.board).toEqual(before.attempt.board);
});

test('requesting Hint from Aa exits reading, shows the cue and lets its move execute', async ({ page }) => {
  const { before, a, b, f, action } = await seed(page);
  await page.clock.install(); await page.clock.pauseAt(new Date());
  const baseline = await page.screenshot({ scale: 'css' });
  await page.locator('#inspect').tap(); await expect(page.locator('#inspect')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#hint').tap();
  await expect.poll(async () => (await read(page)).profile.hints).toBe(before.profile.hints - 1);
  await expect(page.locator('#inspect')).toHaveAttribute('aria-pressed', 'false');
  await page.clock.runFor(120);
  expect(await changedStrip(await page.screenshot({ scale: 'css' }), baseline, a, f.unit)).toBeGreaterThan(12);
  await page.touchscreen.tap(a.x, a.y); await page.touchscreen.tap(b.x, b.y);
  await expect.poll(async () => (await read(page)).attempt.board).toEqual(dispatch(before, action, deal).next.attempt.board);
  expect((await read(page)).profile.hints).toBe(before.profile.hints - 1);
});

test('the move counter and helpers respond only to saved changes and respect system motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { before, a, b, action } = await seed(page);
  await page.evaluate(() => {
    const entries: { id: string; helper: string | undefined; label: string | null; save: Save }[] = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      queueMicrotask(() => {
        if (!['move-count', 'helper-spend'].includes(animation.id)) return;
        entries.push({
          id: animation.id,
          helper: this.closest('button')?.id,
          label: document.querySelector('#moves')!.textContent,
          save: JSON.parse(localStorage.getItem('asoc-solitaire.save.v1')!),
        });
      });
      return animation;
    };
    Object.assign(window, { feedbackLog: entries });
  });
  type Entry = { id: string; helper?: string; label: string; save: Save };
  const log = () => page.evaluate(() => (window as typeof window & { feedbackLog: Entry[] }).feedbackLog);
  const counter = page.locator('#moves');
  const width = await counter.evaluate(el => el.getBoundingClientRect().width);
  const transfer = async () => { await page.touchscreen.tap(a.x, a.y); await page.touchscreen.tap(b.x, b.y); };

  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'asoc-solitaire.save.v1') {
        Storage.prototype.setItem = write;
        throw new Error('Test write failure');
      }
      write.call(this, key, value);
    };
  });
  await transfer();
  await expect(page.getByText('Не удалось сохранить ход. Попробуйте ещё раз.')).toBeVisible();
  expect((await read(page)).attempt.board).toEqual(before.attempt.board);
  expect(await log()).toEqual([]);

  await page.locator('#hint').tap();
  await expect.poll(async () => (await log()).length).toBe(1);
  const [hint] = await log();
  expect(hint).toMatchObject({ id: 'helper-spend', helper: 'hint', save: { profile: { hints: before.profile.hints - 1 } } });
  await page.locator('#hint').tap();
  expect(await log()).toHaveLength(1);

  await transfer();
  const after = dispatch(before, action, deal).next.attempt.board;
  await expect(counter).toHaveText(String(after.movesLeft));
  await expect.poll(async () => (await log()).length).toBe(2);
  expect((await log())[1]).toMatchObject({ id: 'move-count', label: String(after.movesLeft), save: { attempt: { board: after } } });
  expect(await counter.evaluate(el => el.getBoundingClientRect().width)).toBe(width);

  await page.locator('#undo').tap();
  await expect.poll(async () => (await log()).length).toBe(4);
  const entries = await log();
  expect(entries[2]).toMatchObject({ id: 'move-count', label: String(before.attempt.board.movesLeft) });
  expect(entries[3]).toMatchObject({ id: 'helper-spend', helper: 'undo', save: { profile: { undos: before.profile.undos - 1 } } });
  expect((await read(page)).attempt.board).toEqual(before.attempt.board);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveAttribute('data-reduced', 'true');
  expect(await page.locator('#moves, #undo .helper-icon').evaluateAll(elements => elements.flatMap(el => el.getAnimations().map(animation => animation.id)))).toEqual([]);
  await transfer();
  await expect(counter).toHaveText(String(after.movesLeft));
  expect((await read(page)).settings.reducedMotion).toBe(false);
  expect(await log()).toHaveLength(4);
});
