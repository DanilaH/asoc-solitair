import {expect,it} from 'vitest';
import {openColumnCards} from '../../src/game/card-reader';
import {playtestCore} from '../../src/content/campaign-playtest';
import {applyBoard} from '../../src/domain/engine';
it('a compact stack Reader exposes every open canonical identity, keeps rank, and never exposes a hidden card or stock',()=>{
  const core=playtestCore(98,'azur21-v1',25)!,deal=[...core.byId.values()].find(row=>row.penalty===0&&row.deal.id.endsWith('-m1'))!.deal;
  let board=deal.initial;
  for(const action of deal.winningPath.slice(0,15)){const next=applyBoard(board,action,deal);if(typeof next==='string')throw Error(next);board=next.board;}
  const before=JSON.stringify(board);
  for(const pile of board.tableau){
    const id=pile.at(-1);if(!id)continue;
    const shown=openColumnCards(id,deal,board),expected=pile.filter(card=>board.faceUp.includes(card));
    expect(shown.map(card=>card.id)).toEqual(expected);
    for(const card of shown){expect(card.text).toBe(deal.cards[card.id].text);expect(card.order).toBe(board.hitapps!.cards[card.id].order);}
    const hidden=pile.find(card=>!board.faceUp.includes(card));if(hidden)expect(openColumnCards(hidden,deal,board)).toEqual([]);
  }
  if(board.stock.length)expect(openColumnCards(board.stock[0],deal,board)).toEqual([]);
  expect(JSON.stringify(board)).toBe(before);
});
