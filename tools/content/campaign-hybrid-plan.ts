import { campaignCurriculum, curriculumAt, type CampaignFeature } from '../../src/domain/campaign-curriculum';

const firstSizes = [
  [12, 24], [16, 28], [16, 25], [24, 36], [20, 32], [24, 36], [24, 36], [16, 25], [24, 36], [30, 42],
  [60, 64], [36, 42], [16, 25], [64, 72], [36, 48], [36, 48], [120, 120], [24, 36], [36, 42], [36, 48],
  [80, 120], [30, 36],
] as const;

const lessonMechanics = new Set<CampaignFeature>(['keys', 'multiKey', 'ordered', 'puzzle', 'ice', 'bound', 'gold', 'magnet', 'hammer']);
const practiced = new Set<CampaignFeature>([...lessonMechanics, 'hint', 'undo', 'joker', 'shuffle', 'stockRestore',
  'randomJoker', 'unlimited', 'foundationSlot', 'tableauSlot']);
const chapterSizes = [
  [36, 42], [44, 54], [90, 98], [41, 53], [116, 120], [34, 43], [60, 78],
] as const;

const practicedByLevel = new Map<number, CampaignFeature[]>();
for (const step of campaignCurriculum) {
  if (!practiced.has(step.feature)) continue;
  const days = Array.from({ length: 10 }, (_, index) => step.level + index + 1)
    .filter(level => !curriculumAt(level) && level <= 200).slice(0, 2);
  for (const day of days) {
    const list = practicedByLevel.get(day) ?? [];
    practicedByLevel.set(day, [...list, step.feature]);
  }
}

/** Target authoring envelope, compared with the actually issued passport. */
export function hybridLevelPlan(level: number) {
  const goal = curriculumAt(level);
  const laterWave = (level - 23 + Math.floor((level - 23) / 20)) % chapterSizes.length;
  const size = firstSizes[level - 1] ?? (goal?.kind === 'lesson'
    ? goal.feature === 'shuffle' ? [24, 36] : [16, 26] : chapterSizes[laterWave]);
  const practice = practicedByLevel.get(level) ?? [];
  const specialAllowed = campaignCurriculum.filter(step => step.level <= level && lessonMechanics.has(step.feature))
    .map(step => step.feature);
  const long = level === 11 || level === 14 || size[1] >= 80;
  const tactical = level === 14 || level === 21 || level > firstSizes.length && !goal && (laterWave === 4 || level % 7 === 4);
  return { level, goal: goal ?? null, practice, specialAllowed, total: size,
    archetype: long ? tactical ? 'long-pressure' : 'long-calm' : tactical ? 'short-tactical' : 'short-calm',
    // The target of 80 stock applies to the actual XL geometry, not the 80-card control.
    ...(level === 17 || level === 21 && size[1] === 120 ? { xl: { total: 120, depths: [6, 7, 8, 9, 10], stock: 80 } } : {}),
    ...(level >= 86 && level <= 101 ? { donor: 'azur-a15-control' } : {}),
  };
}
