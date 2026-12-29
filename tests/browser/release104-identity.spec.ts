import { expect, test } from '@playwright/test';

test.skip(process.env.ASOC_CODE104_IDENTITY !== '1', 'Exact Code104 title and home identity release check');
const title = 'Пасьянс: слова по смыслу';

for (const [width,height] of [[320,480],[360,640],[390,844]]) {
  test(`new title on real Home/settings at ${width}×${height}`, async ({page},info) => {
    await page.setViewportSize({width,height});
    await page.goto('/');
    await expect(page.locator('#app')).toHaveAttribute('data-ready','true',{timeout:30_000});
    // This RC intentionally opens the FTUE directly on a clean profile.
    // Reach Home through the real pause-menu action, not a fixture or DOM override.
    if (await page.locator('#app').getAttribute('data-screen') === 'game') {
      await expect(page.locator('#level-number')).toHaveText('Уровень 1');
      const lesson = page.locator('#learn-rule[open]');
      if (await lesson.isVisible()) await lesson.locator('.primary[data-lesson-close]').tap();
      await page.locator('#menu').tap();
      await expect(page.locator('#settings[open]')).toBeVisible();
      await expect(page.locator('#levels-open')).toHaveText('Главное меню');
      await page.locator('#levels-open').tap();
    }
    await expect(page.locator('#app')).toHaveAttribute('data-screen','home',{timeout:20_000});
    if (await page.locator('#treasure-intro[open]').count()) await page.locator('#treasure-intro .sheet-actions [data-close]').tap();
    await expect(page).toHaveTitle(title);
    const headline = page.locator('#home h1');
    await expect(headline).toBeVisible();
    await expect(headline).toHaveAttribute('aria-label',title);
    await expect(headline.locator('.heritage-wordmark')).toHaveText('Пасьянс');
    await expect(headline.locator('small')).toHaveText('слова по смыслу');
    await page.evaluate(() => document.fonts.ready);
    const boxes = await headline.evaluate(el => {
      const holder = el.closest('.brand-scene')!.getBoundingClientRect();
      const lines = Array.from(el.querySelectorAll('span,small')).flatMap(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return Array.from(range.getClientRects()).map(r => ({left:r.left,right:r.right,top:r.top,bottom:r.bottom}));
      });
      return {left:holder.left,right:holder.right,lines};
    });
    expect(boxes.lines.length).toBeGreaterThanOrEqual(2);
    for (const line of boxes.lines) {
      expect(line.left).toBeGreaterThanOrEqual(Math.max(0,boxes.left)-1);
      expect(line.right).toBeLessThanOrEqual(Math.min(width,boxes.right)+1);
      expect(line.bottom).toBeLessThanOrEqual(height+1);
    }
    const manifest = await (await page.request.get('/release-manifest.json')).json();
    expect(manifest).toMatchObject({gameVersion:'0.22.24',androidVersionCode:104,fixtureNavigation:false,gameplayPolicy:{campaign:1000,daily:400}});
    await page.screenshot({path:info.outputPath('home.png'),scale:'css'});
    await page.locator('#menu').tap();
    await expect(page.locator('#settings[open]')).toBeVisible();
    await expect(page.locator('#pause-level')).toHaveText('ПАСЬЯНС: СЛОВА ПО СМЫСЛУ');
    await page.screenshot({path:info.outputPath('settings.png'),scale:'css'});
  });
}
