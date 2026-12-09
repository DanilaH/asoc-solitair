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

/** R06: the policy is a set of selections, not the default selection of a pointer.
 * Normative availability/binding/Joker boundaries still own packet membership. */
export function playerPackets(board: Board, from: Location, deal: Deal, full: string[]) {
  const choices = full.length ? [{ ids: full, root: undefined as number | undefined }] : [];
  if (board.rulesVersion === 4 && board.hitapps && from.kind === 'tableau' && full.length > 1 &&
      full.some(id => board.hitapps!.cards[id].order > 0)) {
    const root = board.tableau[from.index].length - 1;
    const top = hitappsSources({ ...board, hitapps: board.hitapps }, from, deal, root);
    if (top.length === 1) choices.push({ ids: top, root });
  }
  return choices;
}

/** The exposed front card selects top, an exposed rear strip selects all.
 * No pointer supplied retains the useful top default for historical callers. */
export function playerPacket(board: Board, from: Location, deal: Deal, full: string[], pressedId?: string) {
  if(pressedId&&!full.includes(pressedId))return {ids:[],root:undefined};
  const choices = playerPackets(board, from, deal, full);
  return choices.length > 1 && (!pressedId || pressedId === full.at(-1)) ? choices[1]
    : choices[0] ?? { ids: [], root: undefined };
}

export function playerActionAllowed(board: Board, deal: Deal, action: BoardCommand): boolean {
  if (action.type !== 'transfer' || action.scissors) return true;
  if (!board.hitapps || board.rulesVersion !== 4) return action.root === undefined;
  const state = { ...board, hitapps: board.hitapps }, full = hitappsSources(state, action.from, deal);
  const actual = hitappsSources(state, action.from, deal, action.root);
  if (action.to.kind === 'foundation' && actual.length > 1 && actual.some(id => state.hitapps.cards[id].order > 0)) return false;
  return actual.length > 0 && playerPackets(board, action.from, deal, full).some(({ ids }) =>
    actual.length === ids.length && actual.every((id, index) => id === ids[index]));
}
