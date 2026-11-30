import { CAMPAIGN_META, DAILY_CALENDAR } from '../config/campaign-meta';
import { calendarLayout } from './campaign-meta-bank';
import { semanticDailySet } from './meta253-semantic';
import {semantic255} from './semantic255';
import {releaseCandidate255} from '../config/release-candidate';
import records from './daily-pool.json' with { type: 'json' };
import { cardsFor, type TopicSelection } from './topics';
import { dayNumber } from '../domain/meta';
import { withCurrentRules } from './current-rules';
import type { Board, BoardCommand, Deal } from '../domain/types';
export const DAILY_CONTENT_VERSION = 1;
export const dailyPool: readonly Deal[] = records.map(r => withCurrentRules({ id: r.id, version: r.version, title: 'Задание дня', cards: cardsFor(r.topics as TopicSelection[]), initial: r.initial as Board, winningPath: r.winningPath as BoardCommand[], editorialStatus: r.editorialStatus, tags: ['daily'] }));
export function dailyForDay(dayId: string, version?: number): Deal {
  const ordinal = dayNumber(dayId) - dayNumber(DAILY_CALENDAR.first);
  if(version===undefined||version===4){
    const sourceVersion=CAMPAIGN_META&&ordinal>=0?semanticDailySet(ordinal%DAILY_CALENDAR.count)?3:DAILY_CALENDAR.version:DAILY_CONTENT_VERSION;
    const source=dailyForDay(dayId,sourceVersion);
    if((releaseCandidate255||version===4)&&ordinal>=0){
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
