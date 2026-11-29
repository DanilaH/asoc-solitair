import { hitappsSources } from './hitapps-board';
import type { Board, BoardCommand, Deal, Location } from './types';

/** PF02 candidate action-space audit. Normative archived Rules4 roots are retained. */
export function wholePacketAction(board: Board, deal: Deal, action: BoardCommand): boolean {
  if (action.type !== 'transfer' || action.scissors || action.root === undefined) return true;
  if (!board.hitapps) return false;
  const state = { ...board, hitapps: board.hitapps };
  const full = hitappsSources(state, action.from, deal), chosen = hitappsSources(state, action.from, deal, action.root);
  return full.length === chosen.length && full.every((id, index) => id === chosen[index]);
}

/** Owner decision29Nov: ordered is an explicit top-card exception. Boundaries,
 * locked/hidden cards, starter and waste still belong to the normative rules. */
export function playerPacket(board: Board, from: Location, deal: Deal, full: string[]) {
  if (board.rulesVersion === 4 && board.hitapps && from.kind === 'tableau' && full.length > 1 &&
      full.some(id => board.hitapps!.cards[id].order > 0)) {
    const root = board.tableau[from.index].length - 1;
    const top = hitappsSources({ ...board, hitapps: board.hitapps }, from, deal, root);
    if (top.length === 1) return { ids: top, root };
  }
  return { ids: full, root: undefined };
}

export function playerActionAllowed(board: Board, deal: Deal, action: BoardCommand): boolean {
  if (action.type !== 'transfer' || action.scissors) return true;
  if (!board.hitapps || board.rulesVersion !== 4) return action.root === undefined;
  const state = { ...board, hitapps: board.hitapps }, full = hitappsSources(state, action.from, deal);
  const actual = hitappsSources(state, action.from, deal, action.root), selected = playerPacket(board, action.from, deal, full).ids;
  return actual.length === selected.length && actual.every((id, index) => id === selected[index]);
}
