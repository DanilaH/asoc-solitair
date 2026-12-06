import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { applyBoard } from '../../src/domain/engine';
import { observeTreasureSave } from '../../src/domain/events/treasure-settlement';
import { boardFrame, CARD_H, CARD_W, layout } from '../../src/game/layout';
import { move, read } from './wallet-fixture';
import type { Deal, Save } from '../../src/domain/types';

const out = '.recording/issue260/browser';
test.skip(process.env.ASOC_Q260_UI !== '1', 'Dedicated exact RC visual and interaction checks');
const fixtures: {visual: Record<number, {deal: Deal; save: Save}>; victory: Save} | undefined =
  process.env.ASOC_Q260_UI === '1' ? JSON.parse(readFileSync('.recording/issue260/browser-fixtures.json', 'utf8')) : undefined;

function fixture(level: number) {
  return structuredClone(fixtures!.visual[level]);
}
async function open(page: Page, save: Save | undefined, banner = 0) {
  if (save) {
    const treasure = observeTreasureSave(save, Date.now());
    if (treasure) treasure.introSeen = true;
    await page.addInitScript(value => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(value)), save);
  }
  await page.goto('/');
  try { await expect(page.locator('#app')).toHaveAttribute('data-ready', 'true', { timeout: 12000 }); }
  catch (error) {
    const details = await page.locator('.fatal:not([hidden]) details').textContent({timeout:1000}).catch(()=>undefined);
    if (details) throw Error(details, { cause: error });
    throw error;
  }
  if (banner) await page.addStyleTag({ content:
    ':root{--panel-banner-space:' + banner + 'px!important} #banner-slot{display:block!important;min-height:' + banner + 'px!important;height:' + banner + 'px!important}' });
  if (await page.locator('#home-play').isVisible()) await page.locator('#home-play').tap();
  if (await page.locator('#learn-rule[open]').isVisible()) await page.locator('#learn-rule .primary[data-lesson-close]').tap();
  await expect(page.locator('#game-root')).toHaveAttribute('data-dealing', '0');
}

test('DPR-aware stock count follows the actual deck for all four preferences', async ({ browser }) => {
  test.setTimeout(120000);
  mkdirSync(out, { recursive: true });
  const rows = [];
  for (const [width, height, banner, dpr] of [[320,480,90,2.75],[393,851,60,2.75],[360,640,0,1]]) {
    for (const side of ['left','right'] as const) for (const position of ['top','bottom'] as const) {
      const { save, deal } = fixture(81);
      save.settings.deckSide = side;
      save.settings.deckPosition = position;
      const context = await browser.newContext({ viewport:{width,height}, deviceScaleFactor:dpr, isMobile:true, hasTouch:true });
      const page = await context.newPage();
      await open(page, save, banner);
      const stock = page.locator('#stock-count');
      await expect(stock).toHaveText(String(save.attempt.board.stock.length));
      await expect(stock).toHaveCSS('pointer-events', 'none');
      const root = (await page.locator('#game-root').boundingBox())!;
      const frame = boardFrame(root.width,root.height,position,deal);
      const board = layout(save.attempt.board,deal,frame,side,position);
      const box = (await stock.boundingBox())!;
      const expectedX = root.x+frame.offsetX+board.stock.x*frame.unit;
      expect(Math.abs(box.x+box.width/2-expectedX)).toBeLessThan(1.2);
      const expected = applyBoard(save.attempt.board,{type:'draw'},deal);
      if (typeof expected === 'string') throw Error(expected);
      await page.touchscreen.tap(expectedX, root.y+board.stock.y*frame.unit);
      await expect.poll(async () => (await read(page)).attempt.board).toEqual(expected.board);
      await expect(stock).toHaveText(String(expected.board.stock.length));
      await stock.screenshot({path: out + '/stock-' + width + '-' + side + '-' + position + '.png'});
      rows.push({width,height,banner,dpr,side,position,box,actual:expected.board.stock.length});
      await context.close();
    }
  }
  writeFileSync(out + '/stock.json', JSON.stringify(rows,null,2));
});

test('compact victory keeps the wallet in the sheet and preserves keyboard focus', async ({ browser }) => {
  mkdirSync(out, { recursive: true });
  const won = structuredClone(fixtures!.victory);
  expect(won.attempt.board.phase).toBe('won');
  const rows = [];
  for (const [width,height,banner] of [[320,480,90],[360,640,0],[393,851,60]]) {
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:2.75,isMobile:true,hasTouch:true});
    const page=await context.newPage();
    await open(page, won, banner);
    const result=page.locator('#result');
    await expect(result).toBeVisible();
    await expect(result).not.toHaveAttribute('data-chest-motion','');
    await expect(result.getByRole('heading',{name:'Всё сошлось!'})).toBeVisible();
    expect(await result.locator('.sheet-heading #wallet-open').count()).toBe(1);
    expect(await page.locator('#wallet-open').count()).toBe(1);
    const bounds=await result.locator(':is(#result-title,.result-star,#wallet-open,#result-earnings,#next-level):visible').evaluateAll(nodes =>
      nodes.map(node => ({id:node.id || node.className, box:node.getBoundingClientRect().toJSON()})));
    const overlap=(a:DOMRect,b:DOMRect)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5;
    for (const [i,a] of bounds.entries()) for (const b of bounds.slice(i+1)) expect(overlap(a.box,b.box),a.id+' and '+b.id).toBe(false);
    await page.locator('#wallet-open').tap();
    const walletDialog=page.locator('#coins-dialog[open]');
    await expect(walletDialog).toBeVisible();
    expect(await walletDialog.locator('#wallet-open').count()).toBe(1);
    await page.locator('#coins-return').tap();
    await expect(result).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-input-modality','pointer');
    await page.keyboard.press('Tab');
    await expect(page.locator('html')).toHaveAttribute('data-input-modality','keyboard');
    expect(await result.evaluate(dialog=>dialog.contains(document.activeElement) && document.activeElement?.matches(':focus-visible'))).toBeTruthy();
    await page.screenshot({path:out+'/victory-'+width+'.png'});
    rows.push({width,height,banner,bounds});
    await context.close();
  }
  writeFileSync(out+'/victory.json',JSON.stringify(rows,null,2));
});

for (const [width,height,banner] of [[360,640,0],[320,480,90]]) test(`real combo and fresh chest at ${width}×${height}`, async ({ page }) => {
  test.setTimeout(120000);
  mkdirSync(out,{recursive:true});
  const { save, deal }=fixture(5);
  save.settings.reducedMotion=false;
  await page.setViewportSize({width,height});
  await open(page,save,banner);
  expect((await read(page)).attempt.dealId).toBe(deal.id);
  await page.evaluate(() => {
    const result = document.querySelector<HTMLDialogElement>('#result')!;
    const streak = document.querySelector<HTMLElement>('#streak')!;
    const flashObserver = new MutationObserver(records => {
      const flashes = records.filter(record => record.oldValue === null).length;
      streak.dataset.observedFlashes = String(Number(streak.dataset.observedFlashes ?? 0) + flashes);
    });
    flashObserver.observe(streak, {attributes:true, attributeOldValue:true, attributeFilter:['data-combo-flash']});
    const obstacles = [...result.querySelectorAll('#result-title,#next-level')];
    const ledger = { seen: 0, overlaps: [] as string[] };
    const tick = () => {
      if (result.open) {
        for (const coin of result.querySelectorAll('.flying-coin')) {
          const style = getComputedStyle(coin);
          if (style.display === 'none' || Number(style.opacity) < .1) continue;
          ledger.seen++;
          const c = coin.getBoundingClientRect();
          for (const obstacle of obstacles) {
            const bounds = [obstacle.getBoundingClientRect()];
            if (result.hasAttribute('data-larets') && obstacle.id === 'result-title') {
              const lettering = new Range();
              lettering.selectNodeContents(obstacle);
              bounds.splice(0, 1, ...lettering.getClientRects());
            }
            if (bounds.some(r => r.width && r.height && c.left < r.right && c.right > r.left && c.top < r.bottom && c.bottom > r.top))
              ledger.overlaps.push(obstacle.id);
          }
        }
        result.dataset.coinAudit = JSON.stringify(ledger);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  let stages=0, paid=0;
  for (const [index, command] of deal.winningPath.entries()) {
    const before=await read(page);
    const expected=applyBoard(before.attempt.board,command,deal);
    if (typeof expected==='string') throw Error(expected);
    const root=page.locator('#game-root'), bounds=(await root.boundingBox())!;
    if (expected.board.phase === 'won') await page.evaluate(() => {
      const dialog = document.querySelector('#result')!;
      const emblem = dialog.querySelector('.result-star')!;
      const observer = new MutationObserver(() => {
        if (dialog.hasAttribute('data-victory')) {
          observer.disconnect();
          return;
        }
        if (dialog.hasAttribute('data-chest-motion')) {
          for (const animation of emblem.getAnimations({subtree:true})) animation.pause();
          observer.disconnect();
        }
      });
      observer.observe(dialog, {attributes:true, attributeFilter:['data-chest-motion','data-victory']});
    });
    await move(page,deal,command);
    await expect.poll(async()=>(await read(page)).attempt.board).toEqual(expected.board);
    const after=await read(page);
    if ((after.attempt.combo?.pending??0)>(before.attempt.combo?.pending??0)) {
      stages++;
      paid=after.attempt.combo?.pending??0;
      expect(after.profile.coins).toBe(before.profile.coins);
      if (after.attempt.board.phase === 'won') continue;
      const callout = page.locator('#praise[data-combo=true]');
      await expect(callout).toBeVisible();
      await expect(page.locator('#streak')).toHaveAttribute('data-observed-flashes', String(stages));
      expect(await root.boundingBox()).toEqual(bounds);
      const frame=boardFrame(bounds.width,bounds.height,after.settings.deckPosition,deal);
      const positions=layout(after.attempt.board,deal,frame,after.settings.deckSide,after.settings.deckPosition);
      const obstacles=[...positions.poses,...positions.targets].map(p => ({
        x: bounds.x+frame.offsetX+(p.x-CARD_W/2)*frame.unit,
        y: bounds.y+(p.y-CARD_H/2)*frame.unit,
        width:CARD_W*frame.unit, height:CARD_H*frame.unit,
      }));
      for (const selector of ['#bonus-foundation','#bonus-tableau','#stock-count']) {
        const box = await page.locator(selector).boundingBox(); if (box) obstacles.push(box);
      }
      const frames = await callout.evaluate(node => {
        const motion=node.getAnimations()[0];
        motion.pause();
        return [0,135,450,820].map(time => {
          motion.currentTime=time;
          return node.getBoundingClientRect().toJSON();
        });
      });
      const dock=(await page.locator('#dock').boundingBox())!;
      for (const praise of frames) {
        expect(dock.y-praise.bottom).toBeGreaterThanOrEqual(5.5);
        expect(obstacles.some(o=>praise.left<o.x+o.width-.5&&praise.right>o.x+.5&&praise.top<o.y+o.height-.5&&praise.bottom>o.y+.5)).toBe(false);
      }
      await callout.evaluate(node => { const motion=node.getAnimations()[0]; motion.currentTime=450; });
      await page.screenshot({path:`${out}/combo-${width}-${index}.png`});
      await callout.evaluate(node => node.getAnimations()[0]?.play());
    }
    await page.waitForTimeout(260);
  }
  expect(stages).toBeGreaterThan(1);
  await expect(page.locator('#result')).toBeVisible();
  const result = page.locator('#result');
  const larets = await result.evaluate(node => node.hasAttribute('data-larets'));
  if (larets) {
    await expect(result).toHaveAttribute('data-victory', 'running');
    await expect(result.locator('.victory-effects img[data-flight=reward]').first()).toBeAttached();
    await expect(result.locator('.victory-effects img[data-flight=wallet]').first()).toBeAttached();
    await expect(page.locator('#next-level')).toBeEnabled();
    await page.screenshot({path:`${out}/larets-actual-${width}.png`});
    await expect(result).not.toHaveAttribute('data-victory', 'running');
    await expect(result.locator('.victory-effects img')).toHaveCount(0);
    const won = await read(page);
    expect(won.attempt.payout?.filter(grant=>grant.reason==='campaign_combo')).toHaveLength(1);
    expect(won.attempt.payout?.find(grant=>grant.reason==='campaign_combo')?.coins).toBeGreaterThanOrEqual(paid);
    await expect(page.locator('#coins')).toHaveText(String(won.profile.coins));
    return;
  }
  await expect(result).toHaveAttribute('data-chest-motion', '');
  const phases = [['closed', 0], ['half', 260], ['open', 570]] as const;
  for (const [name, time] of phases) {
    await result.locator('.result-star').evaluate((node, { at, lidName }) => {
      const animations=node.getAnimations({subtree:true});
      if (!animations.some(animation => (animation as CSSAnimation).animationName === lidName)) throw Error('Lid animation absent');
      for (const animation of animations) animation.currentTime=at;
    }, { at: time, lidName: 'chest-lid' });
    await expect(page.locator('.flying-coin:visible')).toHaveCount(0);
    await expect(page.locator('#next-level')).toBeEnabled();
    await page.screenshot({path:`${out}/chest-${width}-${name}.png`});
  }
  await result.locator('.result-star').evaluate(node => node.getAnimations({subtree:true}).forEach(animation => animation.play()));
  const won=await read(page);
  expect(won.attempt.payout?.filter(grant=>grant.reason==='campaign_combo')).toHaveLength(1);
  expect(won.attempt.payout?.find(grant=>grant.reason==='campaign_combo')?.coins).toBeGreaterThanOrEqual(paid);
  await page.screenshot({path:`${out}/fresh-chest-${width}.png`});
  const next = page.locator('#next-level');
  if ((await next.textContent())?.trim() === 'Забрать') await next.tap();
  await expect.poll(() => page.locator('.flying-coin:visible').count()).toBeGreaterThan(0);
  await expect(page.locator('.flying-coin:visible')).toHaveCount(0);
  const audit = JSON.parse((await page.locator('#result').getAttribute('data-coin-audit'))!);
  expect(audit.seen).toBeGreaterThan(0);
  expect(audit.overlaps).toEqual([]);
});

test('real settings keep separate reachable appearance and privacy controls', async ({ browser }) => {
  mkdirSync(out,{recursive:true});
  for (const [width,height,minimum] of [[320,480,6],[360,640,8],[393,851,8]]) {
    const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
    const page=await context.newPage();
    await open(page, fixture(81).save, width===320 ? 90 : 60);
    await page.locator('#menu').tap();
    const summary=page.locator('#pause-options > summary');
    if (!await page.locator('#pause-options').evaluate(node=>(node as HTMLDetailsElement).open)) await summary.tap();
    const appearance=page.locator('#appearance-settings'), privacy=page.locator('#privacy-open');
    const first=(await appearance.boundingBox())!, second=(await privacy.boundingBox())!;
    expect(first.height).toBeGreaterThanOrEqual(44);
    expect(second.height).toBeGreaterThanOrEqual(44);
    expect(second.y-first.y-first.height).toBeGreaterThanOrEqual(minimum-.5);
    await appearance.tap();
    await expect(page.locator('#appearance[open]')).toBeVisible();
    await page.locator('#appearance-done').tap();
    await expect(page.locator('#settings[open]')).toBeVisible();
    const outline=await appearance.evaluate(node=>getComputedStyle(node).outlineColor);
    if (await appearance.evaluate(node=>node.matches(':focus-visible'))) expect(outline).toBe('rgba(0, 0, 0, 0)');
    await privacy.tap();
    await expect(page.locator('#privacy-dialog[open]')).toBeVisible();
    await page.screenshot({path:out+'/privacy-'+width+'.png'});
    await context.close();
  }
});
