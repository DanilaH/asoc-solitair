// Export generated masters without drawing or background removal. Alpha-based
// bounds ignore invisible RGB/matting noise; pixels retain the generated alpha.
import sharp from 'sharp';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';

const inputs = JSON.parse(await readFile(process.argv[2], 'utf8'));
const output = 'public/art/generated/special-v1', masters = 'docs/art/masters/special-v1';
await mkdir(output, { recursive: true }); await mkdir(masters, { recursive: true });
const records = [];
for (const [name, source] of Object.entries(inputs)) {
  const { data, info } = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = info.width, top = info.height, right = 0, bottom = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[(y * info.width + x) * 4 + 3] < 100) continue;
    left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y);
  }
  left = Math.max(0, left - 2); top = Math.max(0, top - 2);
  const rect = { left, top, width: Math.min(info.width - left, right - left + 3), height: Math.min(info.height - top, bottom - top + 3) };
  const card = name.startsWith('card-'), width = card ? 384 : name === 'rope' ? 384 : 256;
  const height = card ? 512 : name === 'rope' ? 160 : 256;
  const path = `${output}/${name}.webp`, master = `${masters}/${name}.webp`;
  await sharp(source).webp({ lossless: true }).toFile(master);
  await sharp(source).extract(rect).resize(width, height, { fit: 'contain', background: '#00000000' })
    .webp({ quality: 94, alphaQuality: 100 }).toFile(path);
  const bytes = await readFile(path);
  records.push({ name, source: basename(source), sourceSHA256: createHash('sha256').update(await readFile(source)).digest('hex'),
    master, rect, path, width, height, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
}
await writeFile('docs/art/SPECIAL_CARDS_V1.json', JSON.stringify({ version: 1, authoring: 'image_gen',
  approvedStyle: 'exec-8dc5f20b-2958-4e2f-8555-e0f5d53b2cf9.png',
  brief: 'Clean digital 2D; restrained shallow shading, matte brass/plum/teal; no watercolor, microscopic texture, glare, glow or primitive clip-art. Whole-card frost and gold; preserve readable center. Transparent exterior and holes.',
  export: 'Original alpha retained. Crop to alpha>=100 bounds with two-pixel margin; resize contain, WebP94/alpha100; lossless masters.', records }, null, 2) + '\n');
console.info(`Exported ${records.length} materials, ${records.reduce((n, r) => n + r.bytes, 0)} runtime bytes`);
