import assert from 'node:assert/strict';
import test from 'node:test';
import { enterOpening, savedOpeningMove, solitairePage } from '../../tools/qa/android-opening-checks.mjs';
import { retryInputs } from '../../tools/qa/signed-android-retry.mjs';

test('reconnecting Android ignores an SDK page returned before the game', () => {
  const page = (url, closed = false) => ({ url: () => url, isClosed: () => closed });
  const sdk = page('https://yandex.ru/');
  const deadGame = page('https://localhost/', true);
  const game = page('https://localhost/');
  assert.equal(solitairePage([sdk, deadGame, page('https://localhost.invalid/')]), undefined);
  assert.equal(solitairePage([sdk, deadGame, game]), game);
});

for (const homeVisible of [false, true]) {
  test('clean opening reaches the board with Home ' + (homeVisible ? 'shown' : 'skipped'), async () => {
    const actions = [];
    const page = {
      locator(selector) {
        if (selector === '#home-play') return { isVisible: async () => homeVisible };
        assert.equal(selector, '#play-screen');
        return { waitFor: async ({ state }) => actions.push([selector, state]) };
      },
      async waitForSelector(selector) { actions.push([selector]); },
    };
    await enterOpening(page, async (target, selector) => {
      assert.equal(target, page);
      actions.push(['tap', selector]);
    });
    const expected = [['#play-screen', 'visible'], ['#game-root[data-dealing="0"]']];
    if (homeVisible) expected.unshift(['tap', '#home-play']);
    assert.deepEqual(actions, expected);
  });
}

test('a native save must contain the expected board change in the same attempt and deal', () => {
  const before = { revision: 82, attempt: { id: 'l1-1', dealId: 'l1', board: { stock: ['tea'] } } };
  const expectedBoard = { stock: [] };
  const telemetry = { revision: 83, attempt: { ...before.attempt, telemetry: { started: true } } };
  assert.equal(savedOpeningMove(before, telemetry, expectedBoard), false);
  assert.equal(savedOpeningMove(before, telemetry, before.attempt.board), false);
  const moved = { revision: 84, attempt: { ...telemetry.attempt, board: structuredClone(expectedBoard) } };
  assert.equal(savedOpeningMove(before, moved, expectedBoard), true);
  assert.equal(savedOpeningMove(before, { ...moved, attempt: { ...moved.attempt, id: 'l1-2' } }, expectedBoard), false);
  assert.equal(savedOpeningMove(before, { ...moved, attempt: { ...moved.attempt, dealId: 'l2' } }, expectedBoard), false);
});

const signedApk = 'a'.repeat(64);
test('manual and branch runs select the same single scenario and exact source APK', () => {
  const manual = { QA_SCENARIO: 'rewarded', QA_BUILD_RUN: '123', QA_APK_SHA256: signedApk };
  const push = { GITHUB_EVENT_NAME: 'push', GITHUB_REF_NAME: 'qa/android-retry/rewarded/123/' + signedApk };
  const expected = { scenario: 'rewarded', buildRun: '123', apkSha: signedApk, baselineRun: '', baselineSha: '' };
  assert.deepEqual(retryInputs(manual), expected);
  assert.deepEqual(retryInputs(push), expected);
  assert.throws(() => retryInputs({ ...manual, QA_SCENARIO: 'all' }), /exactly one/);
  assert.throws(() => retryInputs({ ...manual, QA_BUILD_RUN: 'latest' }), /numeric/);
  assert.throws(() => retryInputs({ ...manual, QA_APK_SHA256: 'none' }), /SHA-256/);
  assert.throws(() => retryInputs({ ...push, GITHUB_REF_NAME: push.GITHUB_REF_NAME + '/extra' }), /Expected qa/);
});

test('an upgrade replay is pinned to two distinct signed APKs', () => {
  const baseline = 'b'.repeat(64);
  const upgradeRef = 'qa/android-retry/upgrade/123/' + signedApk;
  const retry = ref => retryInputs({ GITHUB_EVENT_NAME: 'push', GITHUB_REF_NAME: ref });
  assert.equal(retry(upgradeRef + '/122/' + baseline).baselineSha, baseline);
  assert.throws(() => retry(upgradeRef), /baseline run ID/);
  assert.throws(() => retry(upgradeRef + '/123/' + baseline), /different build runs/);
  assert.throws(() => retry(upgradeRef.replace('/upgrade/', '/offline/') + '/122/' + baseline), /Only upgrade/);
});

test('the Azur SDK replay is a single scenario pinned to its own APK', () => {
  const scenario = 'azur-sdk', buildRun = '123', apkSha = 'b'.repeat(64);
  const branch = { GITHUB_EVENT_NAME: 'push', GITHUB_REF_NAME: `qa/android-retry/${scenario}/${buildRun}/${apkSha}` };
  assert.deepEqual(retryInputs(branch), { scenario, buildRun, apkSha, baselineRun: '', baselineSha: '' });
  assert.throws(() => retryInputs({ QA_SCENARIO: scenario, QA_BUILD_RUN: buildRun, QA_APK_SHA256: apkSha,
    QA_BASELINE_RUN: '122', QA_BASELINE_SHA256: signedApk }), /Only upgrade/);
});
