import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { writeFileSync } from 'node:fs';
import { observeLevelTransition, readLevelTransition, assertContinuousLevelTransition } from './level-transition-frames.mjs';

export async function recordAndroidTransition(page, action, file, continuePlay, { baseline = false } = {}) {
  const remote = '/sdcard/solitaire-level-transition.mp4';
  const adb = (...args) => execFileSync('adb', args, { timeout: 30000 });
  adb('shell', 'rm', '-f', remote);
  const recorder = spawn('adb', ['shell',
    'echo $$; exec screenrecord --size 540x1200 --bit-rate 3000000 --time-limit 180 ' + remote]);
  const stopped = once(recorder, 'exit');
  let pid;
  try {
    const [data] = await once(recorder.stdout, 'data');
    pid = String(data).match(/^\s*(\d+)/)?.[1];
    assert(pid, 'Android screenrecord did not return its process ID');
    await observeLevelTransition(page, action);
    await continuePlay();
    await page.waitForFunction(() => window.__levelTransitionFrames?.ended, {}, { timeout: 30000 });
    const trace = await readLevelTransition(page);
    writeFileSync(file + '.json', JSON.stringify(trace, null, 2));
    if (baseline) {
      assert(trace.frames.some(frame => !frame.result && frame.board && frame.deal === trace.before),
        'Expected an old board frame during the signed baseline transition');
    } else assertContinuousLevelTransition(trace);
  } finally {
    try {
      if (pid && recorder.exitCode === null) adb('shell', 'kill', '-INT', pid);
    } finally {
      await stopped;
      adb('pull', remote, file + '.mp4');
      adb('shell', 'rm', '-f', remote);
    }
  }
}
