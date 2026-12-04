import { expect, it } from 'vitest';
import { CAMPAIGN_META, DAILY_CALENDAR } from '../../src/config/campaign-meta';
import { DAILY_CURRICULUM_FALLBACK, dailyForCurriculum, dailyForDay, findDaily } from '../../src/content/daily';
import { dailyRecipes } from '../../src/content/campaign-meta-recipes';
import { certifySourceRoute } from '../../tools/content/hitapps-source-pipeline';

it.skipIf(!CAMPAIGN_META)('keeps the whole Daily calendar with a resolvable certified ordinary fallback for every premature modifier', () => {
  const first = Date.parse(DAILY_CALENDAR.first);
  const alternatives = [];
  for (let index = 0; index < DAILY_CALENDAR.count; index++) {
    const day = new Date(first + index * 86_400_000).toISOString().slice(0, 10);
    const recipe = dailyRecipes[index];
    const atStart = dailyForCurriculum(day, 5);
    const atEnd = dailyForCurriculum(day, 200);
    expect(atEnd).toEqual(dailyForDay(day));
    expect(atStart.daily?.dayId).toBe(day);
    if (!recipe.feature) {
      expect(atStart.id).toBe(atEnd.id);
      continue;
    }
    expect(atStart.daily?.contentVersion).toBe(DAILY_CURRICULUM_FALLBACK);
    expect(findDaily(atStart.id)).toEqual(atStart);
    const threshold = recipe.feature === 'ordered' ? 32 : 48;
    expect(dailyForCurriculum(day, threshold - 1).id).toBe(atStart.id);
    expect(dailyForCurriculum(day, threshold).id).toBe(atEnd.id);
    expect(atStart.difficultyTier).toBe(atEnd.difficultyTier);
    expect(Object.values(atStart.initial.hitapps!.cards).every(card => !card.ice && !card.order)).toBe(true);
    expect(certifySourceRoute(atStart, atStart.winningPath)).toBeDefined();
    alternatives.push(atStart.id);
  }
  expect(alternatives).toHaveLength(44);
}, 90_000);
