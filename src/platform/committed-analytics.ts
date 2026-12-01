import { Capacitor, registerPlugin } from '@capacitor/core';
import { boardRules } from '../domain/engine';
import { BALANCE_VERSION, CONTENT_VERSION, type Save } from '../domain/types';
import { validEvent, type AnalyticsBridge, type AnalyticsEvent } from './analytics';
import type { SaveStore } from './storage';
import { withinDeadline } from './optional-call';

export type CommittedEvent = {
  id: string;
  event: AnalyticsEvent;
  params: Record<string, string | number | boolean>;
};
export type AnalyticsJournal = { version: 1; dropped: number; pending: CommittedEvent[] };
const LIMIT = 64;
const milestones = new Set<AnalyticsEvent>(['level_start', 'level_win', 'level_fail', 'daily_start', 'daily_completion',
  'helper_used', 'helper_purchase', 'reward_granted']);

export function readAnalyticsJournal(value: AnalyticsJournal | undefined): AnalyticsJournal | undefined {
  if (!value || value.version !== 1 || !Number.isSafeInteger(value.dropped) || value.dropped < 0 || !Array.isArray(value.pending)) return;
  const ids = new Set<string>();
  const pending = value.pending.slice(-LIMIT).filter(entry => {
    if (!entry || typeof entry.id !== 'string' || !/^[a-zA-Z0-9_:-]{1,160}$/.test(entry.id) ||
        !milestones.has(entry.event) || !entry.params || !validEvent(entry.event, entry.params) || ids.has(entry.id)) return false;
    ids.add(entry.id);
    return true;
  });
  return { version: 1, dropped: Math.min(Number.MAX_SAFE_INTEGER, value.dropped + value.pending.length - pending.length), pending };
}

export function stageMilestone(save: Save, event: AnalyticsEvent, extra: CommittedEvent['params'] = {},
    id = crypto.randomUUID() as string, activeMs = save.attempt.telemetry?.activeMs ?? 0) {
  if (!milestones.has(event)) return;
  const params = {
    schema: 1, mode: save.attempt.daily ? 'daily' : 'campaign', attemptId: save.attempt.id, dealId: save.attempt.dealId,
    rulesVersion: boardRules(save.attempt.board), contentVersion: CONTENT_VERSION, balanceVersion: BALANCE_VERSION,
    movesLeft: save.attempt.board.movesLeft ?? -1, activeMs, ...extra,
  };
  if (!validEvent(event, params)) return;
  const journal = save.analyticsJournal ??= { version: 1, dropped: 0, pending: [] };
  if (journal.pending.some(row => row.id === id)) return;
  if (journal.pending.length >= LIMIT) {
    journal.pending.shift();
    journal.dropped = Math.min(Number.MAX_SAFE_INTEGER, journal.dropped + 1);
  }
  journal.pending.push({ id, event, params });
}

export function createCommittedAnalytics(store: Pick<SaveStore, 'state' | 'mutate'>,
    observe?: (reason: string, size: number) => void, bridge?: AnalyticsBridge) {
  const native = bridge ?? (Capacitor.isNativePlatform() ? registerPlugin<AnalyticsBridge>('SolitaireAnalytics') : undefined);
  let active = true, pumping = false, cooldown = 0, disabled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const notify = () => {
    if (!active || !native || pumping || disabled || timer !== undefined || !store.state.analyticsJournal?.pending.length) return;
    timer = setTimeout(() => { timer = undefined; void flush(); }, Math.max(0, cooldown - Date.now()));
  };
  async function flush() {
    if (!native || pumping || !active) return;
    pumping = true;
    const accepted = new Set<string>();
    try {
      for (const row of (store.state.analyticsJournal?.pending ?? []).slice(0, 16)) {
        if (!active) break;
        const call = native.report({ event: row.event, params: row.params, id: row.id });
        const bounded = await withinDeadline(call, 1500);
        if (!bounded) observe?.('analytics_rpc_pending', 1);
        // Keep the underlying flight occupied if the deadline expired.
        const response = bounded ?? await call;
        if (!response?.accepted) {
          disabled = response?.reason === 'disabled';
          observe?.(disabled ? 'analytics_disabled' : 'analytics_rejected', 1);
          cooldown = Date.now() + 30_000;
          break;
        }
        accepted.add(row.id);
      }
    } catch { cooldown = Date.now() + 30_000; observe?.('analytics_error', 1); }
    finally {
      if (active && accepted.size) {
        try {
          await store.mutate(save => {
            const journal = save.analyticsJournal;
            if (journal) journal.pending = journal.pending.filter(row => !accepted.has(row.id));
          });
        } catch { cooldown = Date.now() + 30_000; }
      }
      pumping = false;
      notify();
    }
  }
  return { notify, resume() { disabled = false; notify(); }, destroy() { active = false; clearTimeout(timer); } };
}
