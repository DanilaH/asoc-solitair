import { readFileSync, writeFileSync } from 'node:fs';
import { findDeal } from '../../src/content/campaign';
import { calendarLayout } from '../../src/content/campaign-meta-bank';
import { DAILY_CALENDAR } from '../../src/config/campaign-meta';
import { wholePacketAction, playerActionAllowed } from '../../src/domain/player-actions';
import { findReferenceRoute } from '../../src/domain/ordinary-search';
import { continuationLookup } from '../../src/domain/solver';
import { independentStep } from './playtest246-policy';
import { authoringHash } from '../content/hitapps-authoring';
import type { Board, BoardCommand, Deal } from '../../src/domain/types';

const ownerPolicy = process.env.PF253_POLICY === 'owner';
const baseline = JSON.parse(readFileSync(`.recording/pf253/packet-${ownerPolicy ? 'owner-policy' : 'baseline'}.json`, 'utf8'));
const candidates = baseline.rows.filter((r: { status: string }) => r.status === (ownerPolicy ? 'PLAYER_NEEDS_ALTERNATIVE_PROOF' : 'NEEDS_ALTERNATIVE_PROOF')) as { id: string; obstruction: { board: Board } }[];
const cache = new Map<string, { status: string; visited: number; path?: BoardCommand[]; ms: number }>();
const rows: unknown[] = [];
function resolve(id: string): Deal {
  const deal = findDeal(id);
  if (deal) return deal;
  const day = /^daily-v2-(.*)$/.exec(id)?.[1];
  if (day) return calendarLayout(Math.round((Date.parse(day) - Date.parse(DAILY_CALENDAR.first)) / 86400000), day);
  throw Error('Missing definition: ' + id);
}
for (const row of candidates) {
  const deal = resolve(row.id), key = authoringHash([deal.initial, deal.cards, deal.hitapps]);
  let result = cache.get(key);
  if (!result) {
    const start = performance.now();
    const deadline = start + 20000;
    const accept = (board: Board, action: BoardCommand) => ownerPolicy ? playerActionAllowed(board, deal, action) : wholePacketAction(board, deal, action);
    const search = findReferenceRoute(deal, deal.initial, 10000, true, deadline, 'verified-specials',
      ownerPolicy ? continuationLookup(deal.initial, deal, deadline, accept) : undefined, accept);
    result = { ...search, ms: Math.round(performance.now() - start) };
    if (search.status === 'FOUND') {
      let board = deal.initial;
      for (const action of search.path!) {
        if (!accept(board, action)) throw Error('Inaccessible proposed proof');
        board = independentStep(board, action, deal).board;
      }
      if (board.phase !== 'won') throw Error('Proposed proof did not win');
    }
    cache.set(key, result);
  }
  rows.push({ id: row.id, ...result });
  writeFileSync(`.recording/pf253/packet-${ownerPolicy ? 'owner-alternatives' : 'alternatives'}.json`, JSON.stringify({ cap: 10000, deadlineMs: 20000, ownerPolicy, rows }, null, 2));
  console.log('PF253_PACKET_ALTERNATIVE ' + JSON.stringify({ id: row.id, status: result.status, visited: result.visited, cost: result.path?.length, ms: result.ms }));
}
