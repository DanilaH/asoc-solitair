import { expect,it } from 'vitest';
import { playtestCore } from '../../src/content/campaign-playtest';
import { bonusSlotState,purchaseBonusSlot,bonusSlotCreditCount,useBonusSlotCredit } from '../../src/domain/bonus-slots';
import { platformState } from '../../src/domain/services';
import { freshSave } from '../../src/domain/engine';
it('explains L81–87 entitlement states without selling a sixth slot or spending future typed credits',()=>{
  for(let level=81;level<=87;level++){
    const bank=playtestCore(level,'azur21-v1',25)!;const deal=[...bank.byId.values()].find(row=>row.deal.id.endsWith('-m1'))!.deal;
    const save=freshSave(deal,'slot-reasons');save.profile.coins=10000;
    for(const kind of ['foundation','tableau'] as const){
      const count=(kind==='foundation'?save.attempt.board.foundations:save.attempt.board.tableau).length;
      platformState(save).bonusSlotCredits??={version:1,foundation:1,tableau:2};
      const state=bonusSlotState(save,deal,kind);
      if(count===5){const before=JSON.stringify(save);expect(state).toEqual({eligible:false,reason:kind==='foundation'?'Все 5 мест для тем уже открыты':'Все 5 столбцов уже открыты'});expect(purchaseBonusSlot(save,deal,save.attempt.id,kind)).toBe(false);expect(JSON.stringify(save)).toBe(before);}
      else{expect(state.eligible).toBe(true);expect(purchaseBonusSlot(save,deal,save.attempt.id,kind)).toBe(true);expect(bonusSlotState(save,deal,kind)).toEqual({eligible:false,reason:'Уже открыто в этой раздаче'});}
      const credits=bonusSlotCreditCount(save,kind);
      expect(useBonusSlotCredit(save,deal,save.attempt.id,kind)).toBe(false);expect(bonusSlotCreditCount(save,kind)).toBe(credits);
    }
  }
});
