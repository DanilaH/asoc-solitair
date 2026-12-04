import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [artifact, output] = process.argv.slice(2);
assert(artifact && output, 'Provide the focused CI artifact directory and bank output directory');
const read = file => JSON.parse(readFileSync(join(artifact, file), 'utf8'));
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const geometry = read('geometry-drafts.json');
const feasibility = read('campaign-feasibility.json');
const lessons = read('lesson-drafts.json');
const seeds = new Set([2670004, 2670005, 2670104, 2670105, 2670106, 2670307, 2670308, 2670309,
  2670407, 2670408, 2670409, 2670500, 2670504, 2670607, 2670608, 2670609, 2670707, 2670708, 2670709, 2670800]);
const profiles = ['standard', 'support', 'challenge'];
const byLevel = new Map();

function admit(deal, seed, cost, proofs, rule) {
  const level = deal.campaignLevel;
  const variants = Object.fromEntries(proofs.map(({ profile, budget, reserve, routeHash, traceHash }) => {
    assert.equal(budget, cost + reserve);
    assert.equal(routeHash, digest(deal.winningPath));
    return [profile, { budget, reserve, routeHash, traceHash, boardHash: digest({ ...deal.initial, movesLeft: budget }) }];
  }));
  const inputHash = digest([deal.cards, deal.initial, deal.hitapps]);
  const row = { seed, cost, inputHash, variants, ...(rule && { rule }), deal };
  const rows = byLevel.get(level) ?? [];
  rows.push(row);
  byLevel.set(level, rows);
}

for (const entry of geometry.candidates) {
  const seed = Number(entry.id.split('-')[3]);
  if (!seeds.delete(seed)) continue;
  const proof = feasibility.cases.flatMap(shape => shape.attempts).find(attempt => attempt.seed === seed);
  assert.equal(proof.status, 'CERTIFIED_ROUTE');
  assert.deepEqual(proof.semanticCollisions, []);
  assert.deepEqual(proof.budgetProfiles.map(profile => profile.profile), profiles);
  admit(entry.deal, seed, proof.cost, proof.budgetProfiles);
}
assert.equal(seeds.size, 0, 'Missing selected geometry');
const rules = { lock: 'keys', ordered: 'ordered', puzzle: 'puzzle', ice: 'ice', bound: 'bound',
  gold: 'gold', magnet: 'magnet', hammer: 'hammer' };
for (const row of lessons.drafts) {
  assert.equal(row.status, 'CERTIFIED_DRAFT');
  const rule = row.feature === 'lock' && [28, 29, 31].includes(row.level) ? 'multiKey' : rules[row.feature];
  assert(rule);
  admit(row.deal, row.seed, row.proof.cost, [{ ...row.proof, profile: 'standard', budget: row.deal.initial.movesLeft }], rule);
}
assert.equal(lessons.drafts.length, 27);

mkdirSync(output, { recursive: true });
for (const [level, rows] of byLevel) {
  const chunks = rows.map(row => JSON.stringify(row));
  writeFileSync(join(output, `${level}.json`), '[\n' + chunks.join(',\n') + '\n]\n');
}
console.log('Packed', [...byLevel.values()].flat().length, 'certified source routes across', byLevel.size, 'levels');
