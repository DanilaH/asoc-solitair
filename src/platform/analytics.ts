import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AnalyticsParams } from '@danilah/mini-games-kit/platform';
import contract from './analytics-contract.json';

export type AnalyticsEvent = keyof typeof contract.legacy | keyof typeof contract.current;
export type ProductEvent = keyof typeof contract.current;
export const committedEvents = new Set<string>(contract.committed);
export interface AnalyticsBridge {
  report(options: { event: string; params: AnalyticsParams; id?: string }): Promise<void | { accepted: boolean; reason?: string }>;
}

const token = /^[A-Za-z0-9_.:-]{1,160}$/;
type Fields = Record<string, string | string[]>;
export function validEvent(event: string, params: AnalyticsParams): boolean {
  const current = params.schema === 2;
  const events = (current ? contract.current : contract.legacy) as Record<string, Fields>;
  if ((!current && params.schema !== 1) || !Object.hasOwn(events, event)) return false;
  const fields: Fields = current ? { ...contract.context, ...events[event] } : events[event];
  if (Object.keys(params).some(key => !Object.hasOwn(fields, key))) return false;
  return Object.entries(fields).every(([key, descriptor]) => {
    const value = params[key];
    if (Array.isArray(descriptor)) return typeof value === 'string' && descriptor.includes(value);
    const optional = descriptor.startsWith('?');
    if (optional && !Object.hasOwn(params, key)) return true;
    const type = optional ? descriptor.slice(1) : descriptor;
    if (type === 'token') return typeof value === 'string' && token.test(value);
    return typeof value === type && (type !== 'number' || Number.isFinite(value)) &&
      (type !== 'string' || (value as string).length <= 160);
  });
}
export function createAnalytics(bridge?: AnalyticsBridge) {
  const native = bridge ?? (Capacitor.isNativePlatform() ? registerPlugin<AnalyticsBridge>('SolitaireAnalytics') : undefined);
  let disposed = false;
  let outstanding = 0;
  return {
    track(event: AnalyticsEvent, params: AnalyticsParams): void {
      if (disposed || !native || outstanding >= 32 || !validEvent(event, params)) return;
      outstanding += 1;
      try {
        void native.report({ event, params: { ...params } }).catch(() => undefined).finally(() => { outstanding -= 1; });
      } catch { outstanding -= 1; }
    },
    destroy(): void { disposed = true; },
  };
}
