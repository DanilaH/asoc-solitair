import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const root = 'dist';
const manifest = JSON.parse(await readFile(join(root, 'release-manifest.json'), 'utf8'));
const images = [];
async function inventory(directory) {
  for (const entry of (await readdir(join(root, directory), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await inventory(path);
    else if (/\.(png|webp|jpe?g)$/i.test(path)) {
      const { format, width, height, hasAlpha } = await sharp(join(root, path)).metadata();
      assert(width && height && format, path);
      assert(manifest.webPayload.files[path], 'Missing from verified payload: ' + path);
      images.push({ path, format, width, height, hasAlpha });
    }
  }
}
await inventory('art');
assert(images.length > 0);
assert(manifest.webPayload.files['fonts/nunito.ttf']);
assert.match(await readFile(join(root, 'fonts/OFL-Nunito.txt'), 'utf8'), /SIL OPEN FONT LICENSE/i);
const out = '.recording/issue261';
await mkdir(out, { recursive: true });
await writeFile(join(out, 'asset-audit.json'), JSON.stringify({
  sourceCommit: manifest.commit, payload: manifest.webPayload.sha256, images,
  fonts: [{ file: 'fonts/nunito.ttf', license: 'fonts/OFL-Nunito.txt' }],
}, null, 2));
console.log('Asset audit: ' + images.length + ' images, Nunito with OFL');
