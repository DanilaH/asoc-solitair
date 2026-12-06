import { campaignCount } from './meta';
import type { Save } from './types';

export const cozyCosmetics = [
  { id: 'linen', title: 'Лён и дерево', clears: 5, shade: '#64523f' },
  { id: 'rowan', title: 'Рябина и листья', clears: 25, shade: '#214c40' },
  { id: 'embroidery', title: 'Вышивка', clears: 50, shade: '#572e3a' },
  { id: 'gzhel', title: 'Гжель', clears: 100, shade: '#36516b' },
  { id: 'palekh', title: 'Палех', clears: 150, shade: '#29252d' },
] as const;

export type CozyCosmeticId = (typeof cozyCosmetics)[number]['id'];
export const cozyCosmetic = (id: string | undefined) => cozyCosmetics.find(item => item.id === id);
export const cozyCosmeticUnlocked = (save: Save, id: CozyCosmeticId) =>
  campaignCount(save) >= cozyCosmetic(id)!.clears;
export const activeCozyCosmetic = (save: Save) => {
  const id = save.settings.cozyCosmetic;
  return id && cozyCosmeticUnlocked(save, id) ? id : undefined;
};
export const cozyBack = (id: CozyCosmeticId) => 'art/cozy271/tables/' + id + '-back.webp';
