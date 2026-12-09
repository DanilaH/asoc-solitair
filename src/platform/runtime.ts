import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { GameplayActivityCoordinator, installDocumentVisibilityBlocker } from '@danilah/mini-games-kit/platform';
import { OneShotPlayer } from '@danilah/mini-games-kit/audio';
import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { cueSamples } from './sounds';
import { preloadRecordedSounds, recordedCues } from './recorded-sounds';
import { createHaptics, type HapticCue } from './haptics';
export { decodeSave } from './storage';

const noticeEligible = (reasons: readonly string[]) =>
  reasons.every(reason => reason === 'modal' || reason === 'screen' || reason === 'coffee-notice');
const cozyGains: Readonly<Record<string, number>> = {
  'cozy-chest': .36, 'cozy-unlock': .34, 'cozy-album': .36, 'cozy-medal': .34,
  'cozy-seal': .34, 'cozy-combo': .31, 'cozy-tea': .26, 'cozy-rescue': .32,
};
type LifecycleFailure = 'state_subscription_failed' | 'back_subscription_failed' | 'state_read_failed';
interface AudioBridge {
  configure(options: { enabled: boolean; generation: number }): Promise<{ focused: boolean }>;
  addListener(name: 'audioFocus', cb: (event: { focused: boolean; generation: number }) => void): Promise<PluginListenerHandle>;
}

export function createRuntime(onCancel: () => void, onBack: () => void) {
  if (Capacitor.isNativePlatform()) document.body.classList.add('platform-native');
  const activity = new GameplayActivityCoordinator(() => undefined, () => undefined);
  const visibility = installDocumentVisibilityBlocker(activity);
  const audio = new OneShotPlayer({
    maxVoices: 4,
    groups: { material: { minIntervalMs: 80, replacementFadeMs: 14 }, deal: { minIntervalMs: 300, replacementFadeMs: 20 }, card: { minIntervalMs: 45, replacementFadeMs: 12 }, packet: { minIntervalMs: 120, replacementFadeMs: 18 }, flip: { minIntervalMs: 70, replacementFadeMs: 12 }, reward: { minIntervalMs: 80, replacementFadeMs: 18 }, coin: { minIntervalMs: 350, replacementFadeMs: 18 }, negative: { minIntervalMs: 60, replacementFadeMs: 12 }, ui: { minIntervalMs: 40, replacementFadeMs: 8 } },
  });
  const haptics = createHaptics();
  const nativeAudio = Capacitor.isNativePlatform() ? registerPlugin<AudioBridge>('SolitaireAudio') : undefined;
  let audioFocused = !nativeAudio;
  let disposed = false;
  let mute = false, audioGeneration = 0;
  const handles: { remove: () => Promise<void> }[] = [];
  const lifecycleFailures = new Set<LifecycleFailure>();
  let observeLifecycle: ((failure: LifecycleFailure) => void) | undefined;
  function lifecycleFailure(failure: LifecycleFailure) {
    if (disposed || lifecycleFailures.has(failure)) return;
    lifecycleFailures.add(failure);
    observeLifecycle?.(failure);
  }
  const recordings = preloadRecordedSounds();
  const buffers = new Map<string, AudioBuffer>();
  const variants = new Map<string, number>();
  // Distinct, game-owned reward chimes. Prepare PCM outside the input/landing path.
  const rewardPcm = new Map<string,{samples:Float32Array<ArrayBuffer>;rate:number}>(['complete','win','larets-latch','larets-piece','larets-save','larets-grand'].flatMap(name=>[0,1,2].map(variant=>
    [`${name}:${variant}`,{samples:cueSamples(name,22050,variant),rate:22050}] as const)));
  const eligibility = () => {
    const reasons = activity.getBlockReasons();
    audio.setEligibility({ gameplay: audioFocused && !mute && reasons.length === 0, ui: audioFocused && !mute && noticeEligible(reasons) });
    haptics.setBlocked(reasons.some(reason => reason !== 'modal' && reason !== 'screen'));
    if (reasons.length) onCancel();
    const generation = ++audioGeneration;
    void nativeAudio?.configure({ generation, enabled: !mute && reasons.every(reason => reason === 'modal' || reason === 'screen') }).then(({ focused }) => {
      if (disposed || generation !== audioGeneration) return;
      audioFocused = focused;
      const current = activity.getBlockReasons();
      audio.setEligibility({ gameplay: focused && !mute && current.length === 0, ui: focused && !mute && noticeEligible(current) });
    }).catch(() => undefined);
  };
  const removeBlocker = activity.onBlockReasonsChange(eligibility);
  if (Capacitor.isNativePlatform()) {
    let stateEvents = 0;
    const retain = (pending: ReturnType<typeof App.addListener>, failure: LifecycleFailure) => {
      void pending.then(handle => { if (disposed) void handle.remove(); else handles.push(handle); }).catch(() => lifecycleFailure(failure));
    };
    retain(App.addListener('appStateChange', ({ isActive }) => {
      stateEvents++;
      if (disposed) return;
      activity.setBlocked('native-background', !isActive);
      if (isActive) haptics.refresh();
    }), 'state_subscription_failed');
    retain(App.addListener('backButton', () => { if (!disposed) onBack(); }), 'back_subscription_failed');
    void App.getState().then(({ isActive }) => { if (!disposed && stateEvents === 0) activity.setBlocked('native-background', !isActive); })
      .catch(() => lifecycleFailure('state_read_failed'));
  }
  if (nativeAudio) void nativeAudio.addListener('audioFocus', ({ focused, generation }) => {
    if (disposed || generation !== audioGeneration) return;
    audioFocused = focused;
    const reasons = activity.getBlockReasons();
    audio.setEligibility({ gameplay: focused && !mute && reasons.length === 0, ui: focused && !mute && noticeEligible(reasons) });
  }).then(handle => { if (disposed) void handle.remove(); else handles.push(handle); }).catch(() => undefined);
  activity.setGameplayDesired(true);
  return {
    activity,
    onLifecycleFailure(observer: (failure: LifecycleFailure) => void) {
      observeLifecycle = observer;
      lifecycleFailures.forEach(observer);
      return () => { if (observeLifecycle === observer) observeLifecycle = undefined; };
    },
    soundReady: recordings.ready,
    native: Boolean(nativeAudio),
    setMute(value: boolean) { mute = value; eligibility(); },
    setHaptics(value: boolean) { haptics.setEnabled(value); },
    pulse(cue: HapticCue) { haptics.pulse(cue); },
    play(name: string, channel: 'gameplay' | 'ui' = 'gameplay') {
      const variant = (variants.get(name) ?? 0) % 3; variants.set(name, variant + 1);
      const key = `${name}:${variant}`;
      const group = name.startsWith('special-') || name === 'key' || name === 'unlock' ? 'material' : name === 'deal' ? 'deal' : name === 'coins' ? 'coin' : (name.startsWith('larets-') || name.startsWith('cozy-') || ['win', 'complete'].includes(name)) ? 'reward' : ['invalid', 'loss', 'streak-break'].includes(name) ? 'negative' : name === 'gather' ? 'packet' : name === 'flip' ? 'flip' : name === 'ui' ? 'ui' : 'card';
      const gain = cozyGains[name] ?? (name==='win' ? .34 : name==='complete' ? .30 : recordedCues[name] ? name === 'ui' ? .35 : name === 'lift' ? .4 : name === 'deal' ? .46 : name === 'coins' ? .52 : .5 : .22);
      return audio.play({ group, channel: name === 'ui' ? 'ui' : channel, gain, buffer(ctx) {
        let buffer = buffers.get(key);
        if (!buffer) {
          const files = recordedCues[name], pcm = (files && recordings.data.get(files[variant % files.length])) ?? rewardPcm.get(key);
          if (files && !pcm) return null;
          const samples = pcm?.samples ?? cueSamples(name, ctx.sampleRate, variant);
          buffer = ctx.createBuffer(1, samples.length, pcm?.rate ?? ctx.sampleRate);
          buffer.copyToChannel(samples, 0);
          buffers.set(key, buffer);
        }
        return buffer;
      } });
    },
    destroy() { recordings.dispose(); disposed = true; visibility(); removeBlocker(); handles.forEach(h => { void h.remove().catch(console.warn); }); audio.dispose(); haptics.destroy(); void nativeAudio?.configure({ enabled: false, generation: ++audioGeneration }).catch(() => undefined); activity.setGameplayDesired(false); },
  };
}
