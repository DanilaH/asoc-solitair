import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const output = 'public/art/generated/';
const width = 768;
const height = 924;
const webp = { quality: 95, alphaQuality: 100, smartSubsample: true, effort: 6 };
const baseline = 'bb39e90c6cc51db299d735d390e46aa64382a7f8';
const faceMask = await sharp(output + 'card-face.webp').resize(width, height, { fit: 'fill' })
  .extractChannel('alpha').raw().toBuffer();
const diamondSource = execFileSync('git', ['show', baseline + ':' + output + 'card-back-diamonds-012.webp']);
const classic = await sharp('docs/art/issue257/classic-back.svg', { density: 180 }).resize(width, height, { fit: 'fill' })
  .flatten({ background: '#782b31' }).joinChannel(faceMask, { raw: { width, height, channels: 1 } })
  .webp(webp).toBuffer();
const diamonds = await sharp(diamondSource).extract({ left: 8, top: 0, width: 368, height: 512 })
  .resize(width, height, { fit: 'fill' }).flatten({ background: '#273b39' })
  .joinChannel(faceMask, { raw: { width, height, channels: 1 } }).webp(webp).toBuffer();
await Promise.all([
  writeFile(output + 'card-back-classic-012.webp', classic),
  writeFile(output + 'card-back-classic.webp', classic),
  writeFile(output + 'card-back-diamonds-012.webp', diamonds),
]);
