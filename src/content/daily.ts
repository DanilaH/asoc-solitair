import { CAMPAIGN_META, DAILY_CALENDAR } from '../config/campaign-meta';
import { calendarLayout } from './campaign-meta-bank';
import { dailyRecipes } from './campaign-meta-recipes';
import { campaignFeatureAvailable } from '../domain/campaign-curriculum';
import { semanticDailySet } from './meta253-semantic';
import {semantic255} from './semantic255';
import {acceptedGameplay267, archiveGameplay267, releaseCandidate255} from '../config/release-candidate';
import records from './daily-pool.json' with { type: 'json' };
import { cardsFor, type TopicSelection } from './topics';
import { dayNumber } from '../domain/meta';
import { withCurrentRules } from './current-rules';
import type { Board, BoardCommand, Deal } from '../domain/types';
export const DAILY_CONTENT_VERSION = 1;
export const DAILY_CURRICULUM_FALLBACK = 5;
export const dailyPool: readonly Deal[] = records.map(r => withCurrentRules({ id: r.id, version: r.version, title: 'Задание дня', cards: cardsFor(r.topics as TopicSelection[]), initial: r.initial as Board, winningPath: r.winningPath as BoardCommand[], editorialStatus: r.editorialStatus, tags: ['daily'] }));
function dailyOrdinal(dayId: string) {
  return dayNumber(dayId) - dayNumber(DAILY_CALENDAR.first);
}

function curriculumDailyFallback(dayId: string, index: number): Deal {
  const recipe = dailyRecipes[index];
  if (recipe?.feature !== 'ordered' && recipe?.feature !== 'ice') throw Error('No curriculum fallback for ' + dayId);
  // Stable donor selection within the pinned ordinary Rules4 calendar. Move away
  // from the next and previous date so they cannot show the same card population.
  const start = (index + 137) % DAILY_CALENDAR.count;
  const donorIndex = Array.from({ length: DAILY_CALENDAR.count }, (_, i) => (start + i) % DAILY_CALENDAR.count)
    .find(candidate => !dailyRecipes[candidate].feature && dailyRecipes[candidate].difficulty === recipe.difficulty &&
      ![1, DAILY_CALENDAR.count - 1].includes((candidate - index + DAILY_CALENDAR.count) % DAILY_CALENDAR.count));
  if (donorIndex === undefined) throw Error('Missing ordinary Daily fallback for ' + dayId);
  const donor = calendarLayout(donorIndex, dayId);
  return { ...donor, id: `daily-v${DAILY_CURRICULUM_FALLBACK}-${dayId}`,
    version: donor.version + 1, daily: { ...donor.daily!, contentVersion: DAILY_CURRICULUM_FALLBACK } };
}

/** Used only for a new date. An already started or parked attempt resolves its saved ID. */
export function dailyForCurriculum(dayId: string, firstClears: number): Deal {
  const ordinal = dailyOrdinal(dayId);
  if (!archiveGameplay267 && CAMPAIGN_META && ordinal >= 0) {
    const index = ordinal % DAILY_CALENDAR.count;
    const feature = dailyRecipes[index].feature;
    if (feature === 'ordered' && !campaignFeatureAvailable('ordered', firstClears) ||
        feature === 'ice' && !campaignFeatureAvailable('ice', firstClears)) return curriculumDailyFallback(dayId, index);
  }
  return dailyForDay(dayId);
}

export function dailyForDay(dayId: string, version?: number): Deal {
  const ordinal = dailyOrdinal(dayId);
  if (version === DAILY_CURRICULUM_FALLBACK && ordinal >= 0)
    return curriculumDailyFallback(dayId, ordinal % DAILY_CALENDAR.count);
  if(version===undefined||version===4){
    const sourceVersion=CAMPAIGN_META&&ordinal>=0?semanticDailySet(ordinal%DAILY_CALENDAR.count)?3:DAILY_CALENDAR.version:DAILY_CONTENT_VERSION;
    const source=dailyForDay(dayId,sourceVersion);
    if((acceptedGameplay267||releaseCandidate255||version===4)&&ordinal>=0){
      const next=semantic255(source,ordinal%DAILY_CALENDAR.count);
      if(next!==source)return {...next,id:`daily-v4-${dayId}`,version:next.version+1,
        daily:{dayId,contentVersion:4,poolId:source.daily!.poolId}};
      if(version===4)throw Error('No version4 Daily definition '+dayId);
    }
    return source;
  }
  version ??= CAMPAIGN_META && ordinal >= 0 ? semanticDailySet(ordinal%DAILY_CALENDAR.count)?3:DAILY_CALENDAR.version : DAILY_CONTENT_VERSION;
  if(version===3&&ordinal>=0&&semanticDailySet(ordinal%DAILY_CALENDAR.count))return calendarLayout(ordinal%DAILY_CALENDAR.count,dayId,true);
  if (version === DAILY_CALENDAR.version && ordinal >= 0) return calendarLayout(ordinal % DAILY_CALENDAR.count, dayId);
  if (version !== 1) throw Error('Неизвестная версия daily');
  const index = ((dayNumber(dayId) - dayNumber('2026-01-01')) % dailyPool.length + dailyPool.length) % dailyPool.length;
  const base = dailyPool[index];
  return { ...base, id: `daily-v${version}-${dayId}`, daily: { dayId, contentVersion: version, poolId: base.id } };
}
export function findDaily(id: string): Deal | undefined {
  const match = /^daily-v(\d+)-(\d{4}-\d{2}-\d{2})$/.exec(id);
  try { return match ? dailyForDay(match[2], Number(match[1])) : undefined; } catch { return; }
}
