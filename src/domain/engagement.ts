export interface DailyReminderSettings {
  enabled: boolean;
  time: string;
  invited: boolean;
  entryAnswered?: boolean;
}
export interface ReviewExperience {
  activeMs: number;
  sessions: number;
  attempts: number;
  lastSession?: { id: string; ms: number; qualified: boolean };
  lastAttempt?: number;
  lastPrepareFailure?: number;
  reservation?: { token: string; at: number };
}
export const REMINDER_TIME = '19:00';
export const reviewExperience = (): ReviewExperience => ({ activeMs: 0, sessions: 0, attempts: 0 });
export const reminderSettings = (): DailyReminderSettings => ({ enabled: false, time: REMINDER_TIME, invited: false });
export const validReminderTime = (time: unknown): time is string => typeof time === 'string' && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(time);
const day = 86_400_000;

export function eligibleReview(state: ReviewExperience | undefined, now: number) {
  return Boolean(state && state.activeMs >= 600_000 && state.sessions >= 2 && state.attempts < 2 && !state.reservation &&
    (state.lastAttempt === undefined || now - state.lastAttempt >= 30 * day) &&
    (state.lastPrepareFailure === undefined || now - state.lastPrepareFailure >= day));
}
