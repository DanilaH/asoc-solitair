import { mkdirSync, writeFileSync } from 'node:fs';
import { applyBoard, boardKey, sourceCards } from '../../src/domain/engine';
import { campaignCoreDeals, campaignDeals, findDeal, savedDealDefinitions } from '../../src/content/campaign';
import { playtestCore,playtestLatestCore } from '../../src/content/campaign-playtest';
import { calendarLayout, extendedRecords } from '../../src/content/campaign-meta-bank';
import { DAILY_CALENDAR } from '../../src/config/campaign-meta';
import { independentStep } from './playtest246-policy';
import type { Board, BoardCommand, Deal } from '../../src/domain/types';
import { playerActionAllowed, playerPacket } from '../../src/domain/player-actions';
import { supplementalPlayerRoutes,supplementalSavedPlayerRoutes } from '../../src/domain/player-witnesses';
import { knownContinuation } from '../../src/domain/solver';
import { semanticExtendedCore } from '../../src/content/meta253-semantic';

const ownerPolicy = process.env.PF253_POLICY === 'owner';

/** Audit the old certificates before changing the player's available action set.
 * Normalizing a route is a candidate replay, never an unsolvability proof. */
const inventory = new Map<string, { deal: Deal; families: Set<string> }>();
function add(deal: Deal | undefined, family: string) {
  if (!deal) throw Error('Missing inventory definition: ' + family);
  const previous = inventory.get(deal.id);
  if (previous) previous.families.add(family);
  else inventory.set(deal.id, { deal, families: new Set([family]) });
}
for (const deal of campaignDeals) add(deal, 'ordinary-issuance');
for (const deal of savedDealDefinitions()) add(deal, 'retained-definition');
for (const { deal } of campaignCoreDeals()) add(deal, 'ordinary-core');
for (let level = 81; level <= 200; level++) for (const row of extendedRecords(level)) {
  add(findDeal(row.deal.id + '-core-stage1-v1-m1'), 'ordinary-late');
  for (const penalty of [-5, 10]) add(findDeal(row.deal.id + `-budget-${penalty < 0 ? 'm' : 'p'}${Math.abs(penalty)}-core-stage1-v1-m1`), 'ordinary-late-budget');
}
for (const mode of ['azur21-v1', 'hybrid21-v1'] as const) for (const reserve of [15, 25] as const)
  for (let level = 81; level <= 101; level++) for (const { deal } of playtestCore(level, mode, reserve)!.byId.values())
    add(deal, `${mode}-r${reserve}`);
for(const mode of ['azur21-v1','hybrid21-v1'] as const)for(const reserve of [15,25] as const)
  for(const level of [82,98])for(const {deal} of playtestLatestCore(level,mode,reserve)!.byId.values())add(deal,`${mode}-semantic253-r${reserve}`);
for(let level=81;level<=200;level++)for(const {deal} of semanticExtendedCore(level)?.byId.values()??[])add(deal,'ordinary-semantic253');
for (let index = 0; index < DAILY_CALENDAR.count; index++) {
  const day = new Date(Date.parse(DAILY_CALENDAR.first + 'T00:00:00Z') + index * 86400000).toISOString().slice(0, 10);
  add(calendarLayout(index, day), 'daily400');
  const latest=calendarLayout(index,day,true);if(latest.id!==`daily-v2-${day}`)add(latest,'daily-semantic253');
}

function step(board: Board, action: BoardCommand, deal: Deal) {
  if (board.rulesVersion === 4 && board.hitapps) return independentStep(board, action, deal);
  const result = applyBoard(board, action, deal);
  if (typeof result === 'string') throw Error(deal.id + ': ' + result);
  return result;
}
const rows: Record<string, unknown>[] = [], failures: Record<string, unknown>[] = [];
for (const { deal, families } of inventory.values()) {
  if (!deal.winningPath.length) { rows.push({ id: deal.id, families: [...families], status: 'NO_CERTIFICATE' }); continue; }
  let board = deal.initial, partial = 0, inaccessible = 0;
  const plans: { action: BoardCommand; moving: string[] }[] = [];
  const examples: unknown[] = [];
  try {
    for (const [index, action] of deal.winningPath.entries()) {
      plans.push({ action, moving: action.type === 'transfer' ? sourceCards(board, action.from, deal, action.root) : [] });
      if (ownerPolicy && !playerActionAllowed(board, deal, action)) {
        inaccessible++;
        if (examples.length < 3) examples.push({ index, action, selected: action.type === 'transfer' ?
          playerPacket(board, action.from, deal, sourceCards(board, action.from, deal)) : undefined, boardKey: boardKey(board) });
      }
      if (action.type === 'transfer' && action.root !== undefined && !action.scissors) {
        const whole = sourceCards(board, action.from, deal), chosen = sourceCards(board, action.from, deal, action.root);
        if (JSON.stringify(whole) !== JSON.stringify(chosen)) {
          partial++;
          if (examples.length < 3) examples.push({ index, action, whole, chosen, boardKey: boardKey(board) });
        }
      }
      board = step(board, action, deal).board;
    }
    if (board.phase !== 'won') throw Error('Certificate did not win');
    let normalized: Board = deal.initial, obstruction: unknown;
    const proposedPath: BoardCommand[] = [], rejected = ownerPolicy ? inaccessible : partial;
    if (rejected) for (const [index, plan] of plans.entries()) {
      const original = plan.action;
      const splitHome = ownerPolicy && original.type === 'transfer' && !original.scissors && original.to.kind === 'foundation' &&
        plan.moving.length > 1 && plan.moving.some(id => normalized.hitapps?.cards[id]?.order);
      const repeats = splitHome ? plan.moving.length : 1;
      for (let part = 0; part < repeats; part++) {
        const root = ownerPolicy && original.type === 'transfer' ? playerPacket(normalized, original.from, deal,
          sourceCards(normalized, original.from, deal)).root : undefined;
        const action = original.type === 'transfer' && !original.scissors ? { ...original, root } : original;
        const next = applyBoard(normalized, action, deal);
        if (typeof next === 'string') { obstruction = { index, part, original, reason: next, board: normalized }; break; }
        if (ownerPolicy && !playerActionAllowed(normalized, deal, action)) throw Error('Normalizer proposed an inaccessible action');
        normalized = step(normalized, action, deal).board;
        proposedPath.push(action);
      }
      if (obstruction) break;
    }
    const status = !rejected ? ownerPolicy ? 'PLAYER_CERTIFIED' : 'FULL_PACKET_CERTIFIED' : !obstruction && normalized.phase === 'won' ?
      ownerPolicy ? 'PLAYER_NORMALIZED_CERTIFIED' : 'NORMALIZED_ROUTE_CERTIFIED' : ownerPolicy ? 'PLAYER_NEEDS_ALTERNATIVE_PROOF' : 'NEEDS_ALTERNATIVE_PROOF';
    let supplementalCost:number|undefined;
    if(ownerPolicy)for(const path of supplementalPlayerRoutes(deal)){
      let candidate=deal.initial;
      for(const action of path){if(!playerActionAllowed(candidate,deal,action))throw Error('Inaccessible supplemental witness');candidate=step(candidate,action,deal).board;}
      if(candidate.phase!=='won')throw Error('Supplemental finite replay did not win');
      supplementalCost=path.length;
    }
    let savedPrefixProofs=0;
    if(ownerPolicy)for(const saved of supplementalSavedPlayerRoutes(deal)){
      let restored=deal.initial;
      for(const action of deal.winningPath.slice(0,saved.prefix))restored=step(restored,action,deal).board;
      if(boardKey(restored)!==boardKey(saved.board))throw Error('Retained prefix identity mismatch');
      for(const path of [saved.path,knownContinuation(restored,deal,(b,a)=>playerActionAllowed(b,deal,a))]){
        if(!path)throw Error('Retained player continuation unavailable');let candidate=restored;
        for(const action of path){if(!playerActionAllowed(candidate,deal,action))throw Error('Inaccessible retained tail');candidate=step(candidate,action,deal).board;}
        if(candidate.phase!=='won')throw Error('Retained tail does not win within actual remaining budget');
      }
      savedPrefixProofs++;
    }
    const row = { id: deal.id, level: deal.campaignLevel, families: [...families], rules: deal.initial.rulesVersion,
      ...(savedPrefixProofs?{savedPrefixProofs}:{}),
      ...(supplementalCost!==undefined?{supplementalPlayerProof:'INDEPENDENT_FINITE_REPLAY',supplementalCost}:{}),
      ...(ownerPolicy?{playerResult:status==='PLAYER_CERTIFIED'?'CERTIFIED':status==='PLAYER_NORMALIZED_CERTIFIED'?'CONVERTED_CERTIFIED':supplementalCost!==undefined?'SUPPLEMENT_CERTIFIED':'PROOF_BLOCKED'}:{}),
      cost: deal.winningPath.length, budget: deal.initial.movesLeft, partial, inaccessible, status, examples,
      ...(rejected && !obstruction && normalized.phase === 'won' ? { proposedPath, proposedCost: proposedPath.length } : {}),
      ...(obstruction !== undefined ? { obstruction } : {}) };
    rows.push(row);
    if (status === 'NEEDS_ALTERNATIVE_PROOF' || status === 'PLAYER_NEEDS_ALTERNATIVE_PROOF') failures.push(row);
  } catch (error) { const row = { id: deal.id, families: [...families], status: 'BASELINE_REPLAY_ERROR', error: String(error) }; rows.push(row); failures.push(row); }
  if (rows.length % 100 === 0) console.log('PF253_PACKET_PROGRESS ' + JSON.stringify({ rows: rows.length, failures: failures.length }));
}
const counts: Record<string, number> = {};
for (const row of rows) counts[String(row.status)] = (counts[String(row.status)] ?? 0) + 1;
const playerCounts:Record<string,number>={};
for(const row of rows){const status=String(row.playerResult??row.status);playerCounts[status]=(playerCounts[status]??0)+1;}
mkdirSync('.recording/pf253', { recursive: true });
writeFileSync(`.recording/pf253/packet-${ownerPolicy ? 'owner-policy' : 'baseline'}.json`, JSON.stringify({ version: 1, ownerPolicy, counts, playerCounts, rows }, null, 2));
console.log('PF253_PACKET_SUMMARY ' + JSON.stringify({ definitions: inventory.size, counts, playerCounts, partialDefinitions: rows.filter(r => Number(r.partial) > 0).length,
  savedPrefixProofs:rows.reduce((n,r)=>n+Number(r.savedPrefixProofs??0),0),unresolvedPlayerProofs:playerCounts.PROOF_BLOCKED??0,
  firstFailures: failures.slice(0, 8).map(r => ({ id: r.id, status: r.status, partial: r.partial })) }));
if(counts.BASELINE_REPLAY_ERROR||ownerPolicy&&playerCounts.PROOF_BLOCKED)process.exitCode=1;
