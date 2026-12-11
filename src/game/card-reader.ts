import type { Board, Card, Deal } from '../domain/types';
import { cardArtwork } from './art';
import { frozenLayers } from '../domain/frozen-cards';
import { isBoundCard } from '../domain/bound-cards';
import { puzzleHalf } from '../domain/puzzle-pairs';
import {orderedCategory} from '../domain/ordered-category';

const categoryNotes: Record<string, string> = {
  music: 'Предметы, на которых играют музыку.',
  drinks: 'Сами напитки. Чашка и другая посуда — это сосуды для них.',
  computer: 'Устройства для работы с компьютером. Мышь здесь — устройство для управления указателем.',
  books: 'Виды литературных произведений. Роман здесь — литературная форма.',
  portable: 'Электронные устройства, которые можно брать с собой.',
};
/** Only face-up information already exposed on the player's tableau. */
export function openColumnCards(id:string,deal:Deal,board:Board){
  if(!board.faceUp.includes(id))return [];
  const column=board.tableau.find(pile=>pile.includes(id));
  return (column??[]).filter(card=>board.faceUp.includes(card)).map(card=>({id:card,text:deal.cards[card].text,
    leader:Boolean(deal.cards[card].leader),order:board.hitapps?.cards[card]?.order??deal.cards[card].rank??0}));
}
/** Presentation only: full names and boundaries never change published memberships. */
export function cardReader(card: Card, deal: Deal, board?: Board): { title: string; description?: string } {
  const heritage = card.id.startsWith('heritage-') || card.id.startsWith('cozy-');
  let description = cardArtwork(card, deal) && !heritage && !card.category.startsWith('ext-') ? undefined : card.explanation;
  if (card.leader && !orderedCategory(deal,card.category)) {
    const categories = new Set(Object.values(deal.cards).map(c => c.category));
    if (card.category === 'kitchen') {
      description = 'Приспособления, которыми готовят еду.' + (categories.has('dishes') ? ' В этой раздаче посуда для подачи еды и напитков собрана отдельно.' : '');
    } else if (card.category === 'dishes') {
      description = 'Посуда для подачи еды и напитков.' + (categories.has('kitchen') ? ' Приспособления для приготовления еды здесь относятся к кухонной утвари.' : '');
    } else description = categoryNotes[card.category] ?? description;
  }
  const status = board?.hitapps?.cards[card.id];
  const linked=Object.entries(deal.bound?.scissorsByCard??{}).find(([,id])=>id===card.id)?.[0];
  const legacyBinding=Boolean(board&&(isBoundCard(board,deal,card.id)||isBoundCard(board,deal,linked)));
  const legacyIce=board?frozenLayers(board,deal,card.id):0;
  const notes = [
    !status && legacyIce && `Лёд. Слоёв: ${legacyIce}.`,
    !status && legacyBinding && (linked ? 'Ножницы для снятия связи.' : 'Карта связана. Связь снимается ножницами.'),
    !status && deal.golden?.ids.includes(card.id) && 'Золотая карта. Бонус за победу.',

    status?.lock && status.lock.collected < status.lock.required && `Замок. Ключи: ${status.lock.collected} из ${status.lock.required}.`,
    status?.key && !status.key.used && `Ключи: ${status.key.amount}.`,
    status?.ice && `Лёд. Слоёв: ${status.ice}.`,
    status?.bound === 2 && 'Карта связана. Для разрезания нужны ножницы.',
    status?.scissors && 'Ножницы разрезают связку.',
    status?.kind === 5 && 'Магнит притягивает подходящую карту или ключ.',
    status?.kind === 6 && 'Молоток действует на открытую карту в столбце.',
    status?.bound === 1 && 'Связь снята.',
    status?.order && `Позиция в теме: ${status.order}.`,
    status?.gold?.health && `Золотая карта. Зарядов: ${status.gold.health}.`,
    (status?.puzzle || puzzleHalf(deal, card.id)) && 'Половинка. Найдите вторую часть.',
  ].filter(Boolean);
  description = [description, ...notes].filter(Boolean).join(' ') || undefined;
  return { title: card.text, description };
}
