import { afterEach, expect, it, vi } from 'vitest';
import { createAds, type AdEvent, type AdRequest, type AdsBridge, type InterstitialReservationResult } from '../../src/platform/ads';

const request: AdRequest = { kind: 'interstitial', placement: 'ads-break', attempt: 'attempt1', dealId: 'deal1', mode: 'campaign' };
const ready = { ready: true as const, token: 'lease1', generation: 7, expiresInMs: 5000 };
const cleanup: (() => void)[] = [];
const flush = async () => { for (let i = 0; i < 16; i++) await Promise.resolve(); };
const deferred = <T>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
afterEach(() => { cleanup.splice(0).forEach(fn => fn()); vi.useRealTimers(); vi.restoreAllMocks(); });
async function harness() {
  let emit: (value: AdEvent) => void = () => undefined;
  const blocked = new Set<string>();
  const activity = { isBlocked: () => blocked.size > 0, setBlocked: vi.fn((reason: string, value: boolean) => { if (value) blocked.add(reason); else blocked.delete(reason); }) };
  const native: AdsBridge = {
    status: vi.fn(async () => ({ interstitial: true, interstitialLoaded: true, rewarded: true, banner: true, mode: 'test' })),
    reserveInterstitial: vi.fn(async () => ready), releaseInterstitialReservation: vi.fn(async () => undefined),
    prepareInterstitial: vi.fn(async () => undefined), show: vi.fn(async () => ({ shown: true, outcome: 'dismissed' as const })),
    pending: vi.fn(async () => ({ receipts: [] })), acknowledge: vi.fn(async () => undefined),
    pendingShown: vi.fn(async () => ({ shown: null })), acknowledgeShown: vi.fn(async () => undefined),
    cancelPending: vi.fn(async () => undefined), measureBanner: vi.fn(async () => null),
    placeBanner: vi.fn(async () => undefined), hideBanner: vi.fn(async () => undefined), dispose: vi.fn(async () => undefined),
    addListener: vi.fn(async (_name, cb) => { emit = cb; return { remove: async () => undefined }; }),
  };
  const beforeShow = vi.fn(async () => undefined), onEvent = vi.fn();
  const ads = createAds({ activity, beforeShow, commit: async () => 'already-applied', commitShown: async () => 'already-applied', onStatus() {}, onEvent }, native);
  cleanup.push(() => ads.destroy()); await flush();
  return { native, ads, activity, beforeShow, onEvent, emit: (e: AdEvent) => emit(e) };
}
it('keeps input available while a real preflight is pending and consumes the exact reservation once', async () => {
  const h = await harness(), pending = deferred<InterstitialReservationResult>();
  h.native.reserveInterstitial = vi.fn(() => pending.promise);
  const flight = h.ads.reserveInterstitial(request); await flush();
  expect(h.activity.isBlocked()).toBe(false); expect(h.native.show).not.toHaveBeenCalled();
  pending.resolve(ready); expect(await flight).toEqual(ready);
  expect(h.activity.isBlocked()).toBe(false);
  const owned = { ...request, reservationToken: ready.token, reservationGeneration: ready.generation };
  expect(h.ads.reservationReady(owned)).toBe(true);
  expect(await h.ads.show(owned)).toMatchObject({ shown: true });
  expect(h.native.show).toHaveBeenCalledExactlyOnceWith({
   ...owned,
   opportunity: expect.stringMatching(/^[0-9a-f-]{36}$/),
 });
  expect(await h.ads.show(owned)).toMatchObject({ shown: false });
  expect(h.native.show).toHaveBeenCalledTimes(1); expect(h.activity.isBlocked()).toBe(false);
});
for (const reason of ['not_loaded', 'busy', 'journal', 'focus', 'expired']) it(`a native ${reason} refusal owns no show request or input block`, async () => {
  const h = await harness(); h.native.reserveInterstitial = vi.fn(async () => ({ ready: false as const, reason }));
  expect(await h.ads.reserveInterstitial(request)).toEqual({ ready: false, reason });
  expect(h.native.show).not.toHaveBeenCalled(); expect(h.beforeShow).not.toHaveBeenCalled();
  expect(h.activity.setBlocked).not.toHaveBeenCalled();
  expect(h.onEvent.mock.calls.some(([e]) => e.phase === 'show_request')).toBe(false);
});
it('releases a late preflight result after the opportunity changed without displaying it', async () => {
  const h = await harness(), pending = deferred<InterstitialReservationResult>();
  h.native.reserveInterstitial = vi.fn(() => pending.promise);
  const flight = h.ads.reserveInterstitial(request); await flush(); h.ads.cancelReservation(); pending.resolve(ready);
  expect(await flight).toMatchObject({ ready: false }); await flush();
  expect(h.native.releaseInterstitialReservation).toHaveBeenCalledExactlyOnceWith({ token: ready.token });
  expect(h.native.show).not.toHaveBeenCalled(); expect(h.activity.isBlocked()).toBe(false);
});
it('bounds an unanswered preflight and releases any creative arriving after its timeout', async () => {
  const h = await harness(), pending = deferred<InterstitialReservationResult>(); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  h.native.reserveInterstitial = vi.fn(() => pending.promise);
  const flight = h.ads.reserveInterstitial(request); await flush(); await vi.advanceTimersByTimeAsync(1501);
  expect(await flight).toMatchObject({ ready: false, reason: 'timeout' }); pending.resolve(ready); await flush();
  expect(h.native.releaseInterstitialReservation).toHaveBeenCalledExactlyOnceWith({ token: ready.token });
  expect(h.activity.isBlocked()).toBe(false); expect(h.native.show).not.toHaveBeenCalled();
});
it('matches attempt, deal, placement and generation and ignores invalidation of an older token', async () => {
  const h = await harness(); await h.ads.reserveInterstitial(request);
  const owned = { ...request, reservationToken: ready.token, reservationGeneration: ready.generation };
  for (const change of [{ attempt: 'other' }, { dealId: 'other' }, { placement: 'menu' as const }, { reservationGeneration: 8 }])
    expect(h.ads.reservationReady({ ...owned, ...change })).toBe(false);
  h.emit({ kind: 'interstitial', phase: 'reservation_invalidated', reservationToken: 'old' });
  expect(h.ads.reservationReady(owned)).toBe(true);
  h.emit({ kind: 'interstitial', phase: 'reservation_invalidated', reservationToken: ready.token });
  expect(h.ads.reservationReady(owned)).toBe(false); expect(h.activity.isBlocked()).toBe(false);
});
it('releases a reservation when durable pre-show eligibility refuses the operation', async () => {
  const h = await harness(); await h.ads.reserveInterstitial(request);
  h.beforeShow.mockRejectedValueOnce(Error('Attempt changed'));
  expect(await h.ads.show({ ...request, reservationToken: ready.token, reservationGeneration: ready.generation })).toMatchObject({ shown: false });
  expect(h.native.show).not.toHaveBeenCalled(); expect(h.native.releaseInterstitialReservation).toHaveBeenCalledExactlyOnceWith({ token: ready.token });
  expect(h.activity.isBlocked()).toBe(false);
});

it('a definitive native invalidation releases the pre-show block even when eligibility has not returned', async () => {
  const h = await harness(), eligibility = deferred<void>();
  h.beforeShow.mockImplementationOnce(async () => { await eligibility.promise; return undefined; });
  await h.ads.reserveInterstitial(request);
  const shown = h.ads.show({ ...request, reservationToken: ready.token, reservationGeneration: ready.generation }); await flush();
  expect(h.activity.isBlocked()).toBe(true);
  h.emit({ kind: 'interstitial', phase: 'reservation_invalidated', reservationToken: ready.token, reason: 'focus' });
  expect(await shown).toMatchObject({ shown: false }); expect(h.activity.isBlocked()).toBe(false);
  eligibility.resolve(); await flush(); expect(h.native.show).not.toHaveBeenCalled();
});
