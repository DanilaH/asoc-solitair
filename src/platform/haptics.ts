import { Capacitor, registerPlugin } from '@capacitor/core';
export type HapticCue = 'button' | 'transfer' | 'complete' | 'invalid' | 'hint' | 'undo' | 'coins' | 'win' | 'loss' | 'streak-break' | 'draw' | 'invalid-heavy' | 'coin-land';
export interface FeedbackBridge {
  pulse(options: { cue: HapticCue; issuedAt: number; generation: number }): Promise<void>;
  configure(options: { enabled: boolean; generation: number }): Promise<void>;
}
const holdMs: Partial<Record<HapticCue, number>> = { win: 220, loss: 145, complete: 90, 'streak-break': 80 };
export function createHaptics(bridge?: FeedbackBridge) {
  const native = bridge ?? (Capacitor.isNativePlatform() ? registerPlugin<FeedbackBridge>('SolitaireFeedback') : undefined);
  let generation = 0, blocked = true, enabled = true, disposed = false;
  let lastCoinLanding = -Infinity, protectedUntil = -Infinity;
  let configured: Promise<void> = Promise.resolve();
  function configure() {
    generation = Math.max(generation + 2, Date.now());
    lastCoinLanding = protectedUntil = -Infinity;
    configured = native?.configure({ enabled: enabled && !blocked && !disposed, generation }).catch(() => undefined) ?? Promise.resolve();
  }
  return {
    setEnabled(value: boolean) { if (enabled !== value || generation === 0) { enabled = value; configure(); } },
    setBlocked(value: boolean) { if (blocked !== value || generation === 0) { blocked = value; configure(); } },
    refresh() { configure(); },
    pulse(cue: HapticCue) {
      if (disposed || !enabled || blocked || !native) return;
      const now = performance.now(), issuedAt = Date.now(), epoch = generation;
      const hold = holdMs[cue];
      if (!hold && now < protectedUntil) return;
      if (hold) protectedUntil = now + hold;
      if (cue === 'coin-land') {
        if (now - lastCoinLanding < 350) return;
        lastCoinLanding = now;
      }
      void configured.then(() => {
        if (!disposed && epoch === generation && performance.now() - now < 250) return native.pulse({ cue, issuedAt, generation: epoch });
      }).catch(() => undefined);
    },
    destroy() { disposed = true; configure(); },
  };
}
