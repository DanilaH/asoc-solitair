import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const catalog = JSON.parse(readFileSync(new URL('../../public/notifications/ru-v1.json', import.meta.url)));
const normalize = text => text.toLocaleLowerCase('ru-RU').replace(/[\p{P}\p{S}]/gu, ' ').replace(/\s+/gu, ' ').trim();
const fields = /\{([A-Za-z]\w*)\}/gu;
const emoji = /[🃏🎁🏆⏳✨]/gu;

test('all 33 factual reasons have distinct editorial pairs and compatible assets', () => {
  assert.equal(Object.keys(catalog.copy).length, 33);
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
      assert.deepEqual(new Set([...text.matchAll(fields)].map(match => match[1])), new Set(template.requiredFields));
      for (const field of template.requiredFields) assert(Object.hasOwn(catalog.typedFields, field));
      for (const art of template.compatibleCreativeIds) assert(catalog.creatives[art].eligibleReasons.includes(reason));
    }
  }
  assert.equal(ids.size, 165);
});

test('all creative portraits and expansions match the shipped original asset bytes', () => {
  assert.equal(Object.keys(catalog.creatives).length, 71);
  for (const asset of Object.values(catalog.creatives).flatMap(row => [row.largeIcon, row.bigPicture].filter(Boolean))) {
    assert(/^art\//.test(asset.path));
    const bytes = readFileSync(new URL('../../public/' + asset.path, import.meta.url));
    assert.equal(bytes.length, asset.bytes, asset.path);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), asset.sha256, asset.path);
  }
});
