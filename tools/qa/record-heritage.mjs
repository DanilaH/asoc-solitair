import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const dataDir = '.recording/issue257';
const baseline = process.argv[2];
assert(baseline, 'Provide a built dist from the exact #255 parent');
const { screenshots, victories } = JSON.parse(await readFile(dataDir + '/fixtures.json', 'utf8'));
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

async function serve(directory) {
  const root = resolve(directory);
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (!file.startsWith(root + sep)) return res.writeHead(403).end();
    try { await stat(file); } catch { return res.writeHead(404).end(); }
    res.setHeader('Content-Type', mime[extname(file)] ?? 'application/octet-stream');
    createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { url: 'http://127.0.0.1:' + server.address().port, close: () => server.close() };
}

const variants = [
  { width: 360, height: 640, banner: 0, dpr: 1, position: 'top', side: 'right' },
  { width: 393, height: 851, banner: 60, dpr: 2.75, position: 'top', side: 'left' },
  { width: 320, height: 480, banner: 90, dpr: 1, position: 'bottom', side: 'left' },
  { width: 393, height: 851, banner: 60, dpr: 1, position: 'bottom', side: 'right' },
];
const before = await serve(baseline), after = await serve('dist');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const rows = [];
try {
  for (const size of variants) {
    const { width, height, dpr, banner, position, side } = size;
    for (const phase of ['before', 'after']) {
      const folder = join(dataDir, phase);
      await mkdir(folder, { recursive: true });
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: true,
        isMobile: true, deviceScaleFactor: dpr, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const faults = [];
      page.on('pageerror', e => faults.push(e.message));
      page.on('response', response => { if (response.status() >= 400) faults.push(response.status() + ' ' + response.url()); });
      const open = async state => {
        const save = structuredClone(state);
        save.settings.deckPosition = position;
        save.settings.deckSide = side;
        await page.goto((phase === 'before' ? before : after).url);
        await page.evaluate(value => localStorage.setItem('asoc-solitaire.save.v1', JSON.stringify(value)), save);
        await page.reload();
        await page.locator('#app[data-ready="true"]').waitFor();
        if (banner) await page.addStyleTag({ content: `#banner-slot{display:block!important;height:${banner}px!important;min-height:${banner}px!important}` });
        await page.evaluate(() => document.fonts.ready);
      };
      const play = async () => {
        await page.locator('#home-play').tap();
        const lesson = page.locator('#learn-rule[open]');
        if (await lesson.isVisible()) await lesson.locator('.primary[data-lesson-close]').tap();
      };

      for (const { level, ...states } of screenshots) {
        const save = states[phase];
        await open(save);
        const key = `L${level}-${width}-${position}-${side}`;
        if (level === 85) {
          const title = await page.locator('#home h1').evaluate(el => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return { ink: Array.from(range.getClientRects(), rect => rect.toJSON()), box: el.closest('.brand-scene').getBoundingClientRect().toJSON() };
          });
          assert(title.ink.every(rect => rect.x >= title.box.x - 1 && rect.right <= title.box.right + 1), `${phase} ${key}: wordmark overflow`);
          await page.screenshot({ path: join(folder, `Home-${key}.png`), scale: 'css' });
        }
        const root = page.locator('#game-root[data-dealing="0"]');
        await play();
        await root.waitFor();
        assert.equal((await page.locator('#level-number').innerText()).trim(), `Уровень ${level}`);
        const board = await root.boundingBox();
        const layout = await page.evaluate(() => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
          const note = document.querySelector('#lesson-note');
          const feedback = document.querySelector('#feedback-row');
          const app = document.querySelector('#app');
          return { dock: rect('#dock'), feedback: rect('#feedback-row'),
            idleFeedbackLane: app.dataset.fieldNote === 'none' && app.dataset.recoveryClock !== 'true' &&
              feedback.dataset.notice === 'praise' && !feedback.querySelector('#stock-recovery:not([hidden]),#dead-end:not([hidden])'),
            remPx: parseFloat(getComputedStyle(document.documentElement).fontSize),
            note: note && !note.hidden ? note.getBoundingClientRect().toJSON() : null };
        });
        await page.screenshot({ path: join(folder, `Board-${key}.png`), scale: 'css' });
        rows.push({ phase, key, board, banner, dpr, dealId: save.attempt.dealId, layout });
        if (level === 85) {
          await page.locator('#wallet-open').tap();
          await page.locator('#coins-dialog[open]').waitFor();
          await page.screenshot({ path: join(folder, `Coins-${key}.png`), scale: 'css' });
          await page.locator('#coins-dialog .close').tap();
          await page.locator('#menu').tap();
          await page.locator('#helpers-open').tap();
          await page.locator('#helpers[open]').waitFor();
          await page.screenshot({ path: join(folder, `Helpers-${key}.png`), scale: 'css' });
        }
      }
      await open(victories[phase]);
      await play();
      await page.locator('#result[open]').waitFor();
      await page.screenshot({ path: join(folder, `Win-L6-${width}-${position}-${side}.png`), scale: 'css' });

      if (width === 360) {
        const existing = screenshots.find(row => row.level === 85)[phase];
        for (const palette of ['ink', 'amber']) {
          const save = structuredClone(existing);
          save.settings.cardBack = 'diamonds';
          save.settings.palette = palette === 'ink' ? 'ink' : 'green';
          if (palette === 'amber') save.rewardOffers = { version: 1, pending: [], settledWins: [], freeAfter: 0,
            themeUntil: Date.now() + 3600000, definitions: 1 };
          await open(save);
          await play();
          await page.locator('#game-root[data-dealing="0"]').waitFor();
          const app = page.locator('#app');
          assert.equal(await app.getAttribute('data-back'), 'diamonds');
          assert.equal(await app.evaluate(el => el.hasAttribute('data-reward-theme')), palette === 'amber');
          assert.equal(await app.getAttribute('data-palette'), save.settings.palette);
          const style = await app.evaluate(el => getComputedStyle(el).backgroundImage);
          assert(!style.includes('table-sprig'));
          await page.screenshot({ path: join(folder, `Appearance-${palette}.png`), scale: 'css' });
        }
      }
      await context.close();
      assert.deepEqual(faults, [], `${width} ${phase}: browser errors`);
    }
  }
  await writeFile(dataDir + '/geometry.json', JSON.stringify(rows, null, 2) + '\n');
  for (const row of rows.filter(row => row.phase === 'after')) {
    const prior = rows.find(old => old.phase === 'before' && old.key === row.key);
    assert.equal(row.board.x, prior.board.x, row.key + ': board lateral position');
    assert.equal(row.board.width, prior.board.width, row.key + ': board width');
    if (row.layout.note) {
      assert(row.layout.note.y + row.layout.note.height <= row.layout.dock.y - 5.5,
        row.key + ': visible lesson must end above the dock');
    } else if (row.layout.idleFeedbackLane && prior.layout.feedback.height === 0) {
      // R257 compares an older build without the dedicated message lane to a build
      // with the lane already present in signed code86. Assert the reserved height
      // and the unchanged complete playing envelope, not a free viewport tolerance.
      const reserved = Math.max(22, 1.4 * row.layout.remPx);
      assert(Math.abs(row.layout.feedback.height - reserved) < 1 / 32, `${row.key}: unexpected feedback lane height`);
      assert.equal(row.layout.feedback.y, row.board.y + row.board.height, `${row.key}: gap before the feedback lane`);
      assert.equal(row.layout.feedback.y + row.layout.feedback.height, prior.board.y + prior.board.height, `${row.key}: playing envelope changed`);
      assert.equal(row.board.y, prior.board.y, `${row.key}: board top changed with no lesson`);
    } else {
      assert.deepEqual(row.board, prior.board, row.key + ': board bounds without a lesson changed');
    }
  }
  for (const { width, height, position, side } of variants) {
    const names = [`Home-L85`, `Board-L6`, `Board-L10`, `Board-L85`, `Coins-L85`, `Helpers-L85`, `Win-L6`];
    const gap = 8, images = [];
    for (const [row, name] of names.entries()) for (const [column, phase] of ['before', 'after'].entries()) {
      const path = join(dataDir, phase, `${name}-${width}-${position}-${side}.png`);
      images.push({ input: path, left: column * (width + gap), top: row * (height + gap) });
    }
    await sharp({ create: { width: 2 * width + gap, height: names.length * (height + gap) - gap, channels: 3,
      background: '#d8d1c3' } }).composite(images).webp({ quality: 89 }).toFile(join(dataDir, `comparison-${width}-${position}-${side}.webp`));
  }
  for (const width of [48, 72, 96, 512]) {
    await sharp('docs/art/issue257/launcher.svg').resize(width, width).png().toFile(join(dataDir, `launcher-${width}.png`));
  }
  const baselineManifest = JSON.parse(await readFile(join(baseline, 'release-manifest.json'), 'utf8'));
  const candidateManifest = JSON.parse(await readFile('dist/release-manifest.json', 'utf8'));
  const paths = new Set([...Object.keys(baselineManifest.webPayload.files), ...Object.keys(candidateManifest.webPayload.files)]);
  const changes = [];
  for (const path of paths) {
    const oldHash = baselineManifest.webPayload.files[path], newHash = candidateManifest.webPayload.files[path];
    if (oldHash === newHash || !path.startsWith('art/')) continue;
    changes.push({ path, before: oldHash ?? null, after: newHash ?? null,
      byteDelta: (newHash ? (await stat(join('dist', path))).size : 0) - (oldHash ? (await stat(join(baseline, path))).size : 0) });
  }
  const launcher = await readFile('docs/art/issue257/launcher.svg');
  await writeFile(dataDir + '/assets.json', JSON.stringify({ changes, launcherSha256: createHash('sha256').update(launcher).digest('hex') }, null, 2) + '\n');
  console.log(`Heritage: ${rows.length} captures across four viewport/deck combinations with bounded teaching rows.`);
} finally {
  await browser.close();
  before.close();
  after.close();
}
