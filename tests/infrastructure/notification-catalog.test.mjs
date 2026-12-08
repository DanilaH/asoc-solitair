import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const catalog = JSON.parse(readFileSync(new URL('../../public/notifications/ru-v1.json', import.meta.url)));
const normalize = text => text.toLocaleLowerCase('ru-RU').replace(/[\p{P}\p{S}]/gu, ' ').replace(/\s+/gu, ' ').trim();
const fields = /\{([A-Za-z]\w*)\}/gu;
const emoji = /[🃏🎁🏆⏳✨]/gu;

test('all 34 factual reasons have distinct editorial pairs and compatible assets', () => {
  assert.equal(Object.keys(catalog.copy).length, 34);
  const ids = new Set();
  for (const [reason, templates] of Object.entries(catalog.copy)) {
    assert(templates.length >= 5 && templates.length <= 10, reason);
    assert(new Set(templates.map(row => normalize(row.title))).size >= 5, reason);
    assert(new Set(templates.map(row => normalize(row.body))).size >= 5, reason);
    assert(templates.some(row => !row.emoji), reason);
    for (const template of templates) {
      assert.equal(template.reasonKind, reason);
      assert(!ids.has(template.templateId));
      ids.add(template.templateId);
      const text = template.title + ' ' + template.body;
      assert((text.match(emoji) ?? []).length <= 1, template.templateId);
      assert([...template.title].length <= 54 && [...template.body].length <= 132, template.templateId);
      assert(!/[{}]/u.test(template.fallbackTitle + template.fallbackBody), template.templateId);
      if (template.giftForecast) {
        assert(/^(return\.d7|return\.d14|return\.d30)$/.test(reason));
        assert.deepEqual(template.requiredFields, ['giftContents']);
      }
      assert.deepEqual(new Set([...text.matchAll(fields)].map(match => match[1])), new Set(template.requiredFields));
      for (const field of template.requiredFields) assert(Object.hasOwn(catalog.typedFields, field));
      for (const art of template.compatibleCreativeIds) assert(catalog.creatives[art].eligibleReasons.includes(reason));
    }
  }
  assert.equal(ids.size, 185);
  for (const tier of [7, 14, 30])
    assert.equal(catalog.copy['return.d' + tier].filter(row => row.giftForecast).length, 5);
  assert(catalog.copy['tasks.rollover'].every(row => !/(неделя началась|уже доступны.*нового|новая неделя)/iu.test(row.title + row.body)));
});

test('all creative portraits and expansions match the shipped original asset bytes', () => {
  assert.equal(Object.keys(catalog.creatives).length, 71);
  for (const asset of Object.values(catalog.creatives).flatMap(row => [row.largeIcon, row.bigPicture].filter(Boolean))) {
    assert(/^art\/[a-zA-Z0-9_/-]+\.webp$/u.test(asset.path), asset.path);
    const bytes = readFileSync(new URL('../../public/' + asset.path, import.meta.url));
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF', asset.path);
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP', asset.path);
    assert.equal(bytes.length, asset.bytes, asset.path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256, asset.path);
    assert.notEqual(asset.path, 'art/rewards269/larets-opening.webp', 'Android shows static artwork, never the chest animation sheet');
  }
  assert.equal(catalog.creatives['treasure.chest'].largeIcon.path, 'art/notifications276/treasure-chest.webp');
  assert.equal(catalog.creatives['return.chest'].bigPicture.path, 'art/rewards269/larets-open.webp');
});
