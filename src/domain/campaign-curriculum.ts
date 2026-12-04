import type { Board, GameEvent } from './types';

/** Versioned curriculum for newly authored deals. Historical deals keep their own terms. */
export const CAMPAIGN_CURRICULUM = 'campaign-curriculum-r1';

export const campaignMilestones = [
  { level: 3, feature: 'hint', title: 'Подсказка' },
  { level: 6, feature: 'daily', title: 'Ежедневная раздача' },
  { level: 8, feature: 'undo', title: 'Отмена' },
  { level: 10, feature: 'collection', title: 'Коллекция' },
  { level: 13, feature: 'joker', title: 'Джокер' },
  { level: 16, feature: 'treasure', title: 'Путь сокровищ' },
  { level: 25, feature: 'keys', title: 'Ключи и замки' },
  { level: 30, feature: 'shuffle', title: 'Перемешивание' },
  { level: 33, feature: 'ordered', title: 'Порядок' },
  { level: 41, feature: 'puzzle', title: 'Половинки' },
  { level: 49, feature: 'ice', title: 'Лёд' },
  { level: 57, feature: 'bound', title: 'Связанные карты' },
  { level: 68, feature: 'magnet', title: 'Магнит' },
  { level: 80, feature: 'hammer', title: 'Молоток' },
] as const;

const contextualLessons = [
  { level: 1, feature: 'first', kind: 'lesson' },
  { level: 2, feature: 'budget', kind: 'lesson' },
  { level: 4, feature: 'dailyBonus', kind: 'discovery' },
  { level: 5, feature: 'planning', kind: 'lesson' },
  { level: 7, feature: 'definition', kind: 'discovery' },
  { level: 18, feature: 'foundationSlot', kind: 'lesson' },
  { level: 19, feature: 'tasks', kind: 'discovery' },
  { level: 22, feature: 'tableauSlot', kind: 'lesson' },
  { level: 28, feature: 'multiKey', kind: 'lesson' },
  { level: 36, feature: 'stockRestore', kind: 'lesson' },
  { level: 44, feature: 'randomJoker', kind: 'lesson' },
  { level: 46, feature: 'unlimited', kind: 'lesson' },
  { level: 63, feature: 'gold', kind: 'lesson' },
  { level: 85, feature: 'mastery', kind: 'practice' },
] as const;

const discoveries = new Set<CampaignFeature>(['daily', 'collection', 'treasure']);
export type CampaignFeature = (typeof campaignMilestones)[number]['feature'] | (typeof contextualLessons)[number]['feature'];

export type CurriculumRule = Extract<CampaignFeature, 'keys' | 'multiKey' | 'ordered' | 'puzzle' | 'ice' | 'bound' | 'gold' | 'magnet' | 'hammer'>;

export function curriculumRuleUsed(rule: CurriculumRule, before: Board, event: GameEvent) {
  if (rule === 'magnet' || rule === 'hammer') return event.cause === rule;
  if (rule === 'multiKey') return event.type === 'unlock' && (event.amount ?? 0) >= 2;
  if (rule === 'ice') return event.type === 'ice' && event.reason === 'thawed';
  if (rule === 'gold') return event.type === 'gold' && event.reason === 'activated';
  if (rule === 'ordered') return event.type === 'transfer' &&
    Boolean(event.cards?.some(id => (before.hitapps?.cards[id]?.order ?? 0) > 0));
  return event.type === { keys: 'unlock', bound: 'cut', puzzle: 'assemble' }[rule];
}

export const campaignCurriculum = [
  ...campaignMilestones.map(rule => ({
    level: rule.level, feature: rule.feature, kind: discoveries.has(rule.feature) ? 'discovery' : 'lesson',
  } as const)),
  ...contextualLessons,
].sort((a, b) => a.level - b.level);

export function curriculumAt(level: number) {
  return campaignCurriculum.find(step => step.level === level);
}

export function nextCampaignMilestone(firstClears: number) {
  const milestone = campaignMilestones.find(item => item.level - 1 > firstClears);
  return milestone && { ...milestone, firstClearsRequired: milestone.level - 1,
    remaining: milestone.level - 1 - firstClears };
}

export function campaignFeatureAvailable(feature: CampaignFeature, firstClears: number) {
  const step = campaignCurriculum.find(item => item.feature === feature);
  return Boolean(step && step.level - 1 <= firstClears);
}
