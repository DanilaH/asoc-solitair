"""Run the signed Treasure RC via Android accessibility and real input only."""

import hashlib
import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path


PACKAGE = 'com.danilah.asocsolitair.debug.rc'
ACTIVITY = PACKAGE + '/com.danilah.asocsolitair.MainActivity'
AD_ACTIVITY = PACKAGE + '/com.yandex.mobile.ads.common.AdActivity'
SAVE = 'no_backup/solitaire-state-v1/asoc-solitaire.save.v1.json'
PREFS = 'shared_prefs/solitaire_daily_notification_v1.xml'
ROOT = Path('.recording/issue266')
OUT = ROOT / 'android-adb'


def adb(*args, data=None, timeout=20):
    result = subprocess.run(['adb', *args], input=data, capture_output=True, timeout=timeout)
    if result.returncode:
        raise RuntimeError(f'adb {args[0]} failed: {result.stderr.decode(errors="replace").strip()}')
    return result.stdout


def shell(*args, data=None):
    return adb('shell', *args, data=data).decode().strip()


def record(stage, **details):
    entry = json.dumps({'at': time.time(), 'stage': stage, **details}, ensure_ascii=False)
    print(entry, flush=True)
    with (OUT / 'events.jsonl').open('a') as stream:
        stream.write(entry + '\n')


def focus():
    return next((line.strip() for line in shell('dumpsys', 'window').splitlines()
                 if 'mCurrentFocus=' in line), '')


def snapshot(label):
    (OUT / f'{label}.png').write_bytes(adb('exec-out', 'screencap', '-p'))
    record(label, focus=focus(), pid=shell(f'pidof {PACKAGE} || true'))


def state():
    return json.loads(shell('run-as', PACKAGE, 'cat', SAVE))


def progress(save):
    return save.get('events', {}).get('treasure', {}).get('current', {})


def reminder():
    try:
        raw = shell('run-as', PACKAGE, 'cat', PREFS)
    except RuntimeError as error:
        if 'No such file' in str(error):
            return 0
        raise
    match = re.search(r'name="treasureDue" value="(\d+)"', raw)
    return int(match[1]) if match else 0


def wait_for(probe, description, timeout=15):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        result = probe()
        if result:
            return result
        time.sleep(.35)
    raise AssertionError(description)


def tree(label):
    path = '/sdcard/solitaire-treasure-a11y.xml'
    for _ in range(3):
        shell('rm', '-f', path)
        dump = subprocess.run(['adb', 'shell', 'uiautomator', 'dump', path],
                              capture_output=True, text=True, timeout=20)
        diagnostics = (dump.stderr + '\n' + dump.stdout).strip()
        if dump.returncode == 0 and shell('test -s ' + path + ' && echo ready || echo unavailable') == 'ready':
            break
        if dump.returncode not in (0, 137) or adb('get-state').strip() != b'device':
            raise RuntimeError(f'{label}: Android accessibility failed: {diagnostics}')
        record('accessibility tree not ready', context=label, diagnostics=diagnostics, focus=focus())
        time.sleep(1)
    else:
        raise AssertionError(f'{label}: no accessibility snapshot from Android')
    raw = shell('cat', path)
    (OUT / f'{label}.xml').write_text(raw)
    return ET.fromstring(raw)


def bounds(node):
    return tuple(map(int, re.findall(r'\d+', node.get('bounds', ''))))


def point(node):
    x1, y1, x2, y2 = bounds(node)
    return ((x1 + x2) // 2, (y1 + y2) // 2)


def label_for(node):
    return (node.get('text', ''), node.get('content-desc', ''), node.get('resource-id', ''))


def controls(root, pattern):
    parents = {child: parent for parent in root.iter() for child in parent}
    candidates = {}
    for node in root.iter('node'):
        if not any(re.search(pattern, label, re.I) for label in label_for(node)):
            continue
        control = node
        while control is not None and control.tag == 'node':
            box = bounds(control)
            if (control.get('clickable') == 'true' and control.get('enabled') == 'true'
                    and len(box) == 4 and box[2] > box[0] and box[3] > box[1]):
                candidates[point(control)] = control
                break
            control = parents.get(control)
    return list(candidates.values())


def tap_control(control, label, expected_focus):
    window = focus()
    assert expected_focus in window, f'{label}: unexpected window {window}'
    x, y = point(control)
    pid = shell('pidof', PACKAGE)
    record('actual Android touch', label=label, bounds=bounds(control), focus=window, pid=pid)
    shell('input', 'tap', str(x), str(y))
    time.sleep(.5)


def control(pattern, label, expected_focus=ACTIVITY, timeout=15, scroll=False):
    def locate():
        if expected_focus not in focus():
            return None
        root = tree(label)
        matches = controls(root, pattern)
        assert len(matches) <= 1, f'{label}: ambiguous native controls'
        if not matches and scroll:
            panes = [node for node in root.iter('node') if node.get('scrollable') == 'true' and len(bounds(node)) == 4]
            if len(panes) == 1 and expected_focus in focus():
                x1, y1, x2, y2 = bounds(panes[0])
                x = str((x1 + x2) // 2)
                record('scroll within observed settings pane', bounds=(x1, y1, x2, y2))
                shell('input', 'swipe', x, str(y2 - (y2-y1)//5), x, str(y1 + (y2-y1)//5), '380')
        return matches

    node, = wait_for(locate, f'{label}: native control absent', timeout)
    tap_control(node, label, expected_focus)


def assert_payout(before, after, reward):
    for resource in ('coins', 'hints', 'undos', 'jokers'):
        actual = after['profile'][resource] - before['profile'][resource]
        assert actual == reward.get(resource, 0), (resource, actual, reward)


def sdk_chrome(root, window):
    # Reuse the signed replay's guards for the two observed anonymous demo controls.
    nodes = []

    def visit(node, path):
        x1, y1, x2, y2 = bounds(node)
        nodes.append({
            'path': path, 'bounds': {'x': x1, 'y': y1, 'width': x2 - x1, 'height': y2 - y1},
            'enabled': node.get('enabled') == 'true', 'originalClickable': node.get('clickable') == 'true',
            'text': node.get('text'), 'desc': node.get('content-desc'), 'res': node.get('resource-id'),
        })
        for index, child in enumerate(node.findall('node')):
            visit(child, f'{path}.{index}')

    visit(root.find('node'), '0')
    runner = '''
import { readFileSync } from 'node:fs';
import { observedDemoChrome, observedDemoVideoAdvance } from './tools/qa/pf253-native-controls.mjs';
const { nodes, window, pkg } = JSON.parse(readFileSync(0));
for (const select of [observedDemoChrome, observedDemoVideoAdvance]) {
  try { console.log(JSON.stringify(select(nodes, window, pkg))); break; }
  catch { /* Wait for a known and unambiguous SDK control. */ }
}
'''
    result = subprocess.run(['node', '--input-type=module', '-e', runner],
                            input=json.dumps({'nodes': nodes, 'window': window, 'pkg': PACKAGE}),
                            text=True, capture_output=True, check=True, timeout=10)
    if not result.stdout:
        return None
    hit = json.loads(result.stdout)
    b = hit['bounds']
    return ET.Element('node', bounds=f'[{b["x"]},{b["y"]}][{b["x"] + b["width"]},{b["y"] + b["height"]}]')


def run(log):
    def sdk_events():
        return re.findall(r'\brewarded treasure-step (\w+)', log.read_text(errors='replace'))

    raw = (ROOT / 'native-fixture.json').read_bytes()
    assert shell('getprop', 'ro.kernel.qemu') == '1', 'Fixture requires an emulator'
    shell('am', 'force-stop', PACKAGE)
    shell('run-as', PACKAGE, 'mkdir', '-p', str(Path(SAVE).parent))
    shell(f"run-as {PACKAGE} sh -c 'cat > {SAVE}'", data=raw)
    assert shell('run-as', PACKAGE, 'cat', SAVE) == raw.decode()
    record('canonical L16 fixture installed', sha256=hashlib.sha256(raw).hexdigest())
    shell('pm', 'grant', PACKAGE, 'android.permission.POST_NOTIFICATIONS')
    # Avoid the emulator-only first-boot SystemUI education window masking the launcher ANR.
    shell('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed')

    def release_launcher_anr():
        window = focus()
        if not re.search(r'Application (?:Error|Not Responding)|\bANR\b', window, re.I):
            return False
        launcher = 'com.google.android.apps.nexuslauncher'
        last_anr = shell('dumpsys', 'activity', 'lastanr')
        if launcher in window or ('Pixel Launcher' in window and launcher in last_anr):
            snapshot('a-observed-launcher-anr')
            (OUT / 'launcher-anr.txt').write_text(last_anr)
            shell('am', 'force-stop', launcher)
            record('released observed Pixel Launcher ANR', focus=window)
            return True
        return False

    release_launcher_anr()
    shell('am', 'start', '-W', '-n', ACTIVITY)

    def ready():
        window = focus()
        if 'ImmersiveModeConfirmation' in window:
            matches = controls(tree('system-immersive-help'), r'^Got it$')
            if len(matches) == 1:
                tap_control(matches[0], 'Android immersive help', 'ImmersiveModeConfirmation')
        elif ACTIVITY not in window and release_launcher_anr():
            shell('am', 'start', '-W', '-n', ACTIVITY)
        return ACTIVITY in window

    wait_for(ready, 'Game window did not open', 45)
    snapshot('a-control-home-before')
    # The previous run focused MainActivity while the WebView still rendered its
    # boot splash. The accepted intro flag is written only after safe Home startup.
    try:
        wait_for(lambda: state().get('events', {}).get('treasure', {}).get('introSeen'),
                 'The first safe Home did not durably show the intro', 65)
        record('Home startup completed and intro state was saved')
    except AssertionError:
        record('Checking the actual Home surface after the intro readiness limit')
    wait_for(ready, 'Game window lost focus at boot', 45)
    snapshot('a-control-home-after')
    intro = r'^Посмотреть путь$|(?:^|/)treasure-intro-open$'
    play = r'^Играть(?:\s|$)|(?:^|/)home-play$'

    def startup_controls():
        root = tree('a-starting-surface')
        intro_controls = controls(root, intro)
        if intro_controls:
            return 'intro', intro_controls
        play_controls = controls(root, play)
        if play_controls:
            return 'play', play_controls
        return None

    stage, opening = wait_for(startup_controls, 'No interactive intro or playable Home in Android', 25)
    assert len(opening) == 1, 'Startup action in Android is ambiguous'
    if stage == 'play':
        tap_control(opening[0], 'a-play-control', ACTIVITY)
        control(r'^Настройки$|(?:^|/)menu$', 'a-open-pause')
        control(r'^Главное меню$|(?:^|/)levels-open$', 'a-return-home')
    snapshot('b-first-intro')
    control(intro, 'b-open-treasure')
    def opened_period():
        save = state()
        return progress(save) if save.get('events', {}).get('treasure', {}).get('opened') else None

    start = wait_for(opened_period, 'Map opening was not committed to SaveStore')
    record('map opening durably committed', week=start['start'])
    assert start['step'] == start['gift'] == 0

    def accessible_map():
        return any('Путь сокровищ' in label_for(node) for node in tree('b-opened-map').iter('node'))

    wait_for(accessible_map, 'Map heading absent from the Android accessibility tree', 25)
    snapshot('b-map')
    assert reminder() == 0

    control(r'^Назад$|^‹$', 'c-close-map')
    control(r'^Настройки$|(?:^|/)menu$', 'c-open-settings')
    control(r'^Напоминать о Пути сокровищ$', 'c-enable-treasure-reminder', timeout=30, scroll=True)
    due = start['end'] - 86400000
    wait_for(lambda: reminder() == due, 'No native reminder at T−24h')
    record('native reminder scheduled', due=due)
    (OUT / 'alarm-scheduled.txt').write_text(shell('dumpsys', 'alarm'))
    control(r'^Готово$|^Продолжить$|(?:^|/)settings-done$', 'c-close-settings')
    control(r'^(?:Сокровища|Путь сокровищ)(?:\s|$)|(?:^|/)shortcut-treasure$', 'c-open-shortcut')

    def free_step(index):
        before = state()
        control(r'^Забрать\s*·|(?:^|/)treasure-claim$', f'd-step-{index}')
        after = wait_for(
            lambda: value if progress(value := state()).get('step') == index else None,
            f'No durable S{index}')
        assert_payout(before, after, start['config']['steps'][index - 1]['reward'])
        return after

    first = free_step(1)
    wait_for(lambda: reminder() == 0, 'Ad-only step left the native reminder scheduled')
    record('free reward and native reminder cancellation', step=1)
    control(r'^▶?\s*Видео\s*·|(?:^|/)treasure-claim$', 'e-open-video', timeout=100)
    wait_for(lambda: 'show' in sdk_events(), 'SDK did not show', 35)
    wait_for(lambda: 'earned' in sdk_events(), 'SDK did not report earned', 95)

    def dismiss_video():
        window = focus()
        if AD_ACTIVITY not in window:
            return ACTIVITY in window and 'dismiss' in sdk_events()
        root = tree('e-sdk-controls')
        matches = controls(root, r'^(?:close|skip|закрыть|пропустить)$|/(?:close(?:_button|_with_padding)?|skip|button_close)$')
        assert len(matches) <= 1, 'Ambiguous labelled SDK controls'
        hit = matches[0] if matches else sdk_chrome(root, window)
        if hit is not None:
            tap_control(hit, 'SDK close or skip', AD_ACTIVITY)
            time.sleep(2)
        return False

    wait_for(dismiss_video, 'No SDK terminal callback and return of game focus', 120)
    assert 'impression' in sdk_events()
    second = wait_for(lambda: value if progress(value := state()).get('step') == 2 else None,
                      'No durable rewarded S2')
    assert_payout(first, second, start['config']['steps'][1]['reward'])
    assert len(second['platform']['receipts']) == len(first['platform']['receipts']) + 1
    record('earned receipt saved', receipt=second['platform']['receipts'][-1], sdk=sdk_events())
    third = free_step(3)
    assert progress(third)['progress'] == 4
    control(r'^Открыть сундук$|(?:^|/)treasure-claim$', 'f-open-first-chest')
    final = wait_for(lambda: value if progress(value := state()).get('gift') == 1 else None, 'No durable G1')
    assert progress(final)['progress'] == 0
    assert_payout(third, final, start['config']['gifts'][0]['reward'])
    snapshot('f-first-chest')
    shell('am', 'force-stop', PACKAGE)
    shell('am', 'start', '-W', '-n', ACTIVITY)
    wait_for(ready, 'Game window did not restart', 45)
    restored = state()
    assert restored['profile'] == final['profile'], 'The reward balance changed on restart'
    assert restored['events']['treasure'] == final['events']['treasure'], 'Treasure rights changed on restart'
    assert restored['platform']['receipts'] == final['platform']['receipts'], 'Reward receipt changed on restart'
    record('PASS native map, reminder, S1, S2, S3, chest and reload')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    log = OUT / 'logcat.txt'
    with log.open('wb') as stream, subprocess.Popen(
            ['adb', 'logcat', '-T', '1', '-v', 'epoch', 'SolitaireAds:D', 'AndroidRuntime:E',
             'SurfaceFlinger:W', 'chromium:W', 'OpenGLRenderer:W', 'lmkd:I', '*:S'],
            stdout=stream, stderr=subprocess.STDOUT) as recorder:
        try:
            run(log)
        except Exception as error:
            record('FAIL', error=str(error))
            (OUT / 'adb-devices.txt').write_bytes(adb('devices', '-l'))
            try:
                snapshot('failure')
            except (RuntimeError, subprocess.TimeoutExpired) as capture_error:
                record('failure capture unavailable', error=str(capture_error))
            raise
        finally:
            recorder.terminate()
