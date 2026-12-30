#!/usr/bin/env python3
"""One guarded SDK-local collection, one demo load/show and actual dismissal; no sharing."""
import hashlib
import json
import re
import shutil
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.danilah.qa.sdkprobe.v881"
OWN = PACKAGE + "/com.danilah.qa.sdkprobe.MainActivity"
OUT = Path(".recording/sdk881-show")
OUT.mkdir(parents=True, exist_ok=True)
EVIDENCE = OUT / "show.json"
DATA = {"sdk": "8.8.1", "mode": "guarded-demo-show-once", "app_panel_taps": 0,
        "vendor_report_arm_taps": 0, "vendor_consent_taps": 0,
        "vendor_navigation_taps": 0, "app_collector_taps": 0, "app_load_taps": 0,
        "app_show_taps": 0, "close_control_taps": 0, "post_input_taps": 0, "second_report_taps": 0,
        "app_request_calls": None, "show_calls": None, "status": "not_started",
        "frame_observations": [], "close_observations": [], "focus_stages": [],
        "ready_stage_counts": {}, "ready_state_transitions": [],
        "initial_foreground_relaunches": 0, "readiness_hierarchy_attempts": 0,
        "readiness_compressed_attempts": 0}
ALLOWED_LABELS = {
    "Application Info", "Application ID", "App Version", "System", "API Level",
    "SDK Integration", "SDK Version", "SDK Integration Status", "8.8.1",
    "Integrated", "Not Integrated", "Success", "Integrated successfully",
    "Successfully integrated", "Integration successful", "Integrated Successfully",
    "User Privacy", "Age Restricted User", "Has Location Consent", "Has User Consent",
    "TCF Consent", "Features", "Debug Error Indicator", "Debug Panel",
    "Mediation Adapters", "Mediation", "Mediation Integration", "Mediation Adapter Integration",
    "Request History", "Requests History", "Ad Request History", "Ad Requests",
    "Ad Requests History", "History", "Network History", "Ad Request", "Requests",
    "Report", "Create Report", "Create report", "Generate Report", "Generate report",
    "Save Report", "Save report", "Export Report", "Export report", "Share Report",
    "Share report", "Send Report", "Send report", "Integration Report", "Integration report",
    "Debug Report", "Debug report", "Share", "Export", "Save", "Send",
    "More options", "Back", "Navigate up", "Close", "Test Ads", "Test ads",
    "Ad Units", "Ad units", "Ad Blocks", "Ad blocks", "Load ad", "Load Ad",
    "No requests", "No ad requests", "No requests yet", "No ad requests yet",
    "Open SDK Debug Panel", "Load one demo interstitial (no show)",
    "I enabled local report collection in Debug Panel and returned",
    "qa_preview_open_panel", "qa_preview_load_demo", "qa_preview_collector",
    "qa_preview_mode_load_disabled", "qa_preview_mode_load_ENABLED",
    "Show one loaded demo interstitial", "Verify input after ad dismissal",
    "qa_demo_show_once", "qa_demo_post_dismiss_input",
    "Request failed", "Failed", "Error", "Load error", "Network error", "No ads available",
    "NoAdsAvailable", "Timeout", "Request", "Response", "demo-interstitial-yandex",
    "Collect logs", "Collect Logs", "Enable logging", "Enable log collection",
    "Allow log collection", "Start collecting logs", "Log collection", "OK", "Ok",
    "Allow", "Yes", "Enable", "Confirm", "Cancel", "No", "Not now", "Start",
    "Сбор логов", "Собирать логи", "Разрешить", "Да", "ОК", "Отмена", "Включить", "Начать",
}
ALLOWED_LABEL_LOWER = {label.casefold() for label in ALLOWED_LABELS}
APP_IDS = {"qa_preview_panel", "qa_preview_load", "qa_preview_collector", "qa_preview_state", "qa_demo_show", "qa_demo_post_input"}
APP_DESCRIPTIONS = {"qa_preview_open_panel", "qa_preview_load_demo", "qa_preview_collector",
                    "qa_preview_mode_load_disabled", "qa_preview_mode_load_ENABLED", "qa_demo_show_once", "qa_demo_post_dismiss_input"}
ALLOWED_RESOURCE_TERMS = re.compile(
    r"report|history|debug_panel|debugpanel|integration_status|sdk_version|toolbar|menu",
    re.IGNORECASE
)
EVENT_RE = re.compile(
    r"QAAdsProbe: event=(sdk_initialized sdk=8\.8\.1|preview_only_no_request|"
    r"activity_resumed|activity_paused|activity_focus_gained|activity_focus_lost|preview_load_enabled=(?:true|false)|show_mode_authorized|debug_panel_open_requested|awaiting_debug_panel|debug_panel_focus_return|collector_confirmed|diagnostic_load_enabled=(?:true|false)|request_network_not_validated network=(?:unknown|absent|not_validated)|one_demo_request network=validated|"
    r"demo_loaded|one_demo_show_call|ad_shown|ad_impression|ad_clicked|ad_dismissed|duplicate_ad_dismissed|post_dismiss_input|show_wrong_thread|show_guard_persistence_failed|ad_show_error description_class=(?:absent|no_ads_words|network_words|timeout_words|block_id_words|invalid_request_words|configuration_words|internal_error_words|unclassified)|demo_load_error code=-?\d{1,10} description_class="
    r"(?:absent|no_ads_words|network_words|timeout_words|block_id_words|invalid_request_words|configuration_words|internal_error_words|unclassified))"
    r" utc_ms=(\d{13}) elapsed_ms=(\d{1,16})$"
)
INTEGRATION_RE = re.compile(
    r"\[Integration\] Yandex Mobile Ads 8\.8\.1 integrated successfully$"
)
AD_EVENT_RE = re.compile(r"QAAdsProbe: (?:show_call|show|impression|clicked|dismiss)$")


def save():
    EVIDENCE.write_text(json.dumps(DATA, indent=2, ensure_ascii=True) + "\n")


def adb(*args, timeout=12):
    return subprocess.check_output(["adb", *args], text=True,
                                   stderr=subprocess.DEVNULL, timeout=timeout).strip()


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def classify_window(line):
    components = re.findall(r"(?<![A-Za-z0-9_.$])([A-Za-z0-9_.$]+/[A-Za-z0-9_.$]+)(?![A-Za-z0-9_.$])", line)
    if OWN in components:
        return "sample"
    if PACKAGE + "/com.yandex.mobile.ads.common.AdActivity" in components:
        return "provider_ad"
    if any(c.split("/", 1)[0] == PACKAGE for c in components):
        return "same_package_panel"
    if "com.google.android.apps.nexuslauncher" in line:
        return "launcher_anr" if re.search(r"not.?responding|ApplicationError|\bANR\b", line, re.I) else "launcher"
    if re.search(r"keyguard|lockscreen", line, re.I):
        return "keyguard"
    if re.search(r"StatusBar|NotificationShade", line, re.I):
        return "system_ui"
    if not line or re.search(r"mCurrentFocus\s*=\s*null", line):
        return "transition"
    return "unknown"


def focus():
    # One stock display. Reject conflicting non-null current-window classes,
    # never use a substring from an unrelated activity or task history.
    raw = adb("shell", "dumpsys", "window")
    lines = [l.strip() for l in raw.splitlines() if re.search(r"mCurrentFocus\s*=", l)]
    if not lines:
        raw = adb("shell", "dumpsys", "window", "windows")
        lines = [l.strip() for l in raw.splitlines() if re.search(r"mCurrentFocus\s*=", l)]
    classes = {classify_window(l) for l in lines} - {"transition"}
    if len(classes) == 1:
        return next(iter(classes))
    return "ambiguous" if classes else "transition"


def resumed_activity():
    raw = adb("shell", "dumpsys", "activity", "activities")
    lines = [l.strip() for l in raw.splitlines() if re.search(r"(?:mTopResumedActivity|topResumedActivity)\s*=", l)]
    if not lines:
        lines = [l.strip() for l in raw.splitlines() if re.search(r"mResumedActivity\s*[:=]", l)]
    classes = {classify_window(l) for l in lines if "null" not in l}
    if len(classes) == 1:
        return next(iter(classes))
    return "ambiguous" if classes else "unconfirmed"


def native_sample_state(logs):
    lifecycle = [e["event"] for e in logs if e["event"] in ("activity_resumed", "activity_paused")]
    windows = [e["event"] for e in logs if e["event"] in ("activity_focus_gained", "activity_focus_lost")]
    return {"native_resumed": lifecycle[-1] == "activity_resumed" if lifecycle else None,
            "native_has_window_focus": windows[-1] == "activity_focus_gained" if windows else None}


def own_app_fully_ready(logs):
    state = native_sample_state(logs)
    return (focus() == "sample" and resumed_activity() == "sample"
            and state["native_resumed"] is True and state["native_has_window_focus"] is True)


def ready_stage(stage, **state):
    DATA["ready_stage_counts"][stage] = DATA["ready_stage_counts"].get(stage, 0) + 1
    item = {"stage": stage, **state}
    DATA["last_ready_state"] = item
    history = DATA["ready_state_transitions"]
    if not history or history[-1] != item:
        if len(history) < 32:
            history.append(item)
    save()


def readiness_hierarchy(compressed=False):
    # App-owned readiness only: uiautomator's idle wait can exceed 8 seconds.
    # Use a bounded 15s ordinary dump, at most one standard compressed fallback.
    p = "/sdcard/qa-sdk881-ready.xml"
    key = "readiness_compressed_attempts" if compressed else "readiness_hierarchy_attempts"
    DATA[key] += 1
    save()
    try:
        adb("shell", "rm", "-f", p)
        args = ["shell", "uiautomator", "dump"]
        if compressed:
            args.append("--compressed")
        adb(*args, p, timeout=15)
        root = ET.fromstring(adb("shell", "cat", p))
        ready_stage("hierarchy_read", compressed=compressed)
        return root
    except subprocess.TimeoutExpired:
        ready_stage("hierarchy_timeout", compressed=compressed)
    except subprocess.CalledProcessError:
        ready_stage("hierarchy_command_failed", compressed=compressed)
    except ET.ParseError:
        ready_stage("hierarchy_parse_failed", compressed=compressed)
    finally:
        try:
            adb("shell", "rm", "-f", p)
        except subprocess.SubprocessError:
            ready_stage("hierarchy_cleanup_failed", compressed=compressed)
    return None


def hierarchy():
    # Raw XML exists transiently inside the disposable emulator and in memory.
    # Never store raw XML on the runner or include it in an artifact.
    p = "/sdcard/qa-sdk881-preview.xml"
    try:
        adb("shell", "rm", "-f", p)
        adb("shell", "uiautomator", "dump", p, timeout=8)
        return ET.fromstring(adb("shell", "cat", p))
    finally:
        adb("shell", "rm", "-f", p)


def bounds(node):
    b = re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", node.get("bounds", ""))
    if not b:
        return None
    a = tuple(map(int, b.groups()))
    if a[0] >= a[2] or a[1] >= a[3] or a[2] > 720 or a[3] > 1392:
        return None
    return list(a)


def collect(root):
    allowed, unknown_toolbar = [], []
    for node in root.iter("node"):
        if node.get("package") != PACKAGE:
            continue
        b = bounds(node)
        if not b:
            continue
        attrs = {}
        for key in ("text", "content-desc"):
            value = node.get(key, "")
            if value.casefold() in ALLOWED_LABEL_LOWER:
                attrs[key] = value
        # Numeric/device IDs, consent values, URLs and any arbitrary text never leave memory.
        rid = node.get("resource-id", "").rsplit("/", 1)[-1]
        if (rid in APP_IDS or ALLOWED_RESOURCE_TERMS.search(rid)) and re.fullmatch(r"[a-zA-Z_][a-zA-Z_0-9]{0,80}", rid):
            attrs["semantic_resource_suffix"] = rid
        clickable = node.get("clickable") == "true"
        enabled = node.get("enabled") == "true"
        if attrs:
            allowed.append({**attrs, "bounds": b, "enabled": enabled, "clickable": clickable})
        elif clickable and enabled and b[3] <= 250:
            # An unlabelled toolbar element is only noted; no guess/tap.
            unknown_toolbar.append({"bounds": b, "clickable": True})
    return {"allowed_nodes": allowed, "unlabelled_top_controls": unknown_toolbar}


def log_evidence():
    pid = adb("shell", "pidof", PACKAGE)
    require(bool(re.fullmatch(r"\d+", pid)), "sample_pid_unavailable")
    raw = adb("logcat", "-d", "--pid", pid, "-v", "epoch", "-s",
              "QAAdsProbe:I", "YandexAds:I")
    events = []
    for line in raw.splitlines():
        m = EVENT_RE.search(line)
        if m:
            events.append({"event": m.group(1), "utc_ms": int(m.group(2)),
                           "elapsed_ms": int(m.group(3))})
    DATA["sdk_events"] = events
    DATA["sdk_integrated_log"] = any(INTEGRATION_RE.search(line) for line in raw.splitlines())
    DATA["app_request_calls"] = sum(e["event"].startswith("one_demo_request ") for e in events)
    DATA["show_calls"] = sum(e["event"] == "one_demo_show_call" for e in events)
    DATA["shown_callbacks"] = sum(e["event"] == "ad_shown" for e in events)
    DATA["impression_callbacks"] = sum(e["event"] == "ad_impression" for e in events)
    DATA["clicked_callbacks"] = sum(e["event"] == "ad_clicked" for e in events)
    DATA["dismiss_callbacks"] = sum(e["event"] == "ad_dismissed" for e in events)
    DATA["show_error_callbacks"] = sum(e["event"].startswith("ad_show_error ") for e in events)
    DATA["post_input_callbacks"] = sum(e["event"] == "post_dismiss_input" for e in events)
    require(DATA["app_request_calls"] <= DATA["app_load_taps"] <= 1, "unexpected_app_request_count")
    require(DATA["show_calls"] <= DATA["app_show_taps"] <= 1, "unexpected_show_call_count")
    require(DATA["clicked_callbacks"] == 0, "unexpected_ad_clicked")
    require(max(DATA["shown_callbacks"], DATA["impression_callbacks"], DATA["dismiss_callbacks"], DATA["show_error_callbacks"]) <= DATA["show_calls"], "unexpected_callback_cardinality")
    require(DATA["post_input_callbacks"] <= DATA["post_input_taps"] <= 1, "unexpected_post_input_count")
    terminal = [e for e in events if e["event"].startswith(("demo_loaded", "demo_load_error"))]
    require(len(terminal) <= DATA["app_load_taps"] <= 1, "unexpected_load_callback_count")
    DATA["terminal_load_callbacks"] = len(terminal)
    return events


def wait_until(fn, seconds, failure):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        value = fn()
        if value is not None:
            return value
        time.sleep(0.35)
    raise RuntimeError(failure)


def id_suffix(node):
    return node.get("resource-id", "").rsplit("/", 1)[-1]


def own_metadata(root):
    rows = []
    for n in root.iter("node"):
        if n.get("package") != PACKAGE:
            continue
        ident = id_suffix(n)
        desc = n.get("content-desc", "")
        label = n.get("text", "")
        if ident not in APP_IDS and desc not in APP_DESCRIPTIONS and label.casefold() not in ALLOWED_LABEL_LOWER:
            continue
        # No arbitrary text/classes/identifiers. Known sample controls only.
        row = {"bounds": bounds(n), "enabled": n.get("enabled") == "true",
               "clickable": n.get("clickable") == "true"}
        if ident in APP_IDS:
            row["id"] = ident
        if desc in APP_DESCRIPTIONS:
            row["content_desc"] = desc
        if label.casefold() in ALLOWED_LABEL_LOWER:
            row["text"] = label
        cls = n.get("class", "")
        if cls in ("android.widget.Button", "android.widget.CheckBox", "android.widget.TextView"):
            row["class"] = cls
        rows.append(row)
    return rows



HISTORY_LABELS = {
    "request history", "requests history", "ad request history", "ad requests history",
    "ad requests", "history", "network history"
}
COLLECT_WORDS = re.compile(
    r"(?:collect(?:ion|ing)?\s+(?:the\s+)?logs?|log\s+collection|"
    r"enable\s+(?:log\s+collection|logging|logs)|start\s+logging|"
    r"сбор(?:а|у|ом)?\s+логов|собирать\s+логи|включить\s+(?:сбор\s+логов|логирование))",
    re.IGNORECASE,
)
EXTERNAL_WORDS = re.compile(
    r"(?:share\s+(?:the\s+)?report|send\s+(?:the\s+)?report|send\s+now|"
    r"share\s+now|upload|email|recipient|e-mail|"
    r"отправ(?:ить|ка|ьте)\s+отч[её]т|поделиться|получател|загрузить\s+отч[её]т)",
    re.IGNORECASE,
)
POSITIVE = {"ok", "allow", "yes", "enable", "confirm", "start", "collect logs",
            "start collecting logs", "enable logging", "enable log collection",
            "разрешить", "да", "ок", "включить", "начать", "собирать логи"}
NEGATIVE = {"cancel", "no", "not now", "deny", "отмена", "нет", "не сейчас"}


def own_node(root, ident, desc=None):
    matches = [n for n in root.iter("node") if n.get("package") == PACKAGE
               and (id_suffix(n) == ident or (desc is not None and n.get("content-desc") == desc))]
    return matches[0] if len(matches) == 1 else None


def exact_toolbar_node(root, ident):
    # Require the observed SDK panel and its exact toolbar roles, not absolute
    # pixel coordinates: Android system insets may translate the entire row.
    if ident not in {"toolbar_share_button", "toolbar_navigation_button"} or not local_panel(root):
        return None
    panel = own_node(root, "debug_panel_root")
    title = own_node(root, "toolbar_title")
    left = own_node(root, "toolbar_navigation_button")
    right = own_node(root, "toolbar_share_button")
    if any(n is None for n in (panel, title, left, right)):
        return None
    if title.get("text", "").strip() != "Debug Panel":
        return None
    if any(n.get("enabled") != "true" or n.get("clickable") != "true" for n in (left, right)):
        return None
    p, t, l, r = map(bounds, (panel, title, left, right))
    if not all((p, t, l, r)):
        return None
    def inside(b):
        return p[0] <= b[0] < b[2] <= p[2] and p[1] <= b[1] < b[3] <= p[3]
    if not all(inside(b) for b in (t, l, r)):
        return None
    if not (l[2] <= t[0] < t[2] <= r[0]):
        return None
    # Both controls share a row spanning the title center; do not infer
    # control identity from position alone, and exclude implausible geometry.
    center_y = (t[1] + t[3]) / 2
    row_height = l[3] - l[1]
    if not (l[1] <= center_y <= l[3] and r[1] <= center_y <= r[3]
            and l[1] == r[1] and l[3] == r[3]
            and l[2] - l[0] == r[2] - r[0]
            and max(t[3], l[3], r[3]) <= p[1] + (p[3] - p[1]) / 4
            and row_height < (p[3] - p[1]) / 4):
        return None
    return left if ident == "toolbar_navigation_button" else right


def same_toolbar_control(before, after):
    return (before is not None and after is not None
            and before.get("resource-id") == after.get("resource-id")
            and before.get("package") == after.get("package") == PACKAGE
            and bounds(before) is not None and bounds(before) == bounds(after))


def tap_exact_toolbar(root, ident, key, missing_reason):
    previous = exact_toolbar_node(root, ident)
    require(previous is not None, missing_reason)
    fresh = guarded_panel_ready()
    current = exact_toolbar_node(fresh, ident) if fresh is not None else None
    require(same_toolbar_control(previous, current), "toolbar_control_changed_before_action")
    DATA.setdefault("verified_toolbar_controls", {})[ident] = {
        "bounds": bounds(current), "same_resource_and_bounds": True}
    tap_node(current, key, {"same_package_panel"})


def test_toolbar_geometry():
    # Synthetic XML only; this function never calls adb or any runtime gate.
    def fixture(offset=0):
        root = ET.Element("hierarchy")
        panel = ET.SubElement(root, "node", {
            "package": PACKAGE, "resource-id": PACKAGE + ":id/debug_panel_root",
            "bounds": "[0,0][720,1392]"})
        def node(ident, b, text="", clickable=False):
            x1, y1, x2, y2 = b
            return ET.SubElement(panel, "node", {
                "package": PACKAGE, "resource-id": PACKAGE + ":id/" + ident,
                "bounds": f"[{x1},{y1+offset}][{x2},{y2+offset}]",
                "text": text, "enabled": "true", "clickable": str(clickable).lower()})
        node("toolbar_navigation_button", (8, 64, 104, 160), clickable=True)
        node("toolbar_title", (112, 82, 608, 141), "Debug Panel")
        node("toolbar_share_button", (616, 64, 712, 160), clickable=True)
        for i, label in enumerate(("Application Info", "SDK Integration", "SDK Version", "8.8.1", "Integrated")):
            node("label_" + str(i), (8, 200+i*50, 600, 240+i*50), label)
        return root
    share, nav = "toolbar_share_button", "toolbar_navigation_button"
    original, shifted = fixture(), fixture(23)
    for root in (original, shifted):
        assert exact_toolbar_node(root, share) is not None
        assert exact_toolbar_node(root, nav) is not None
    assert same_toolbar_control(exact_toolbar_node(shifted, share), exact_toolbar_node(fixture(23), share))
    assert not same_toolbar_control(exact_toolbar_node(original, share), exact_toolbar_node(shifted, share))
    assert not same_toolbar_control(exact_toolbar_node(original, share), exact_toolbar_node(original, nav))
    for ident, attr, value in (
        (share, "clickable", "false"), (nav, "enabled", "false"),
        (share, "package", "other.package"), (share, "resource-id", PACKAGE + ":id/report"),
        (share, "bounds", "[8,64][104,160]"), (share, "bounds", "[616,264][712,360]"),
        ("toolbar_title", "text", "Other screen"), ("debug_panel_root", "bounds", "[0,0][700,1392]"),
    ):
        root = fixture()
        own_node(root, ident).set(attr, value)
        assert exact_toolbar_node(root, share) is None, (ident, attr)
        assert exact_toolbar_node(root, nav) is None, (ident, attr)
    for ident in (share, nav, "toolbar_title", "debug_panel_root"):
        root = fixture()
        ET.SubElement(root, "node", dict(own_node(root, ident).attrib))
        assert exact_toolbar_node(root, share) is None, ident
    assert exact_toolbar_node(original, "unknown_close") is None
    print("synthetic exact-toolbar checks passed (original/translated/negative cases)")


def tap_node(node, key, expected_focus):
    require(DATA[key] == 0, "action_already_taken")
    require(focus() in expected_focus, "focus_changed_before_action")
    if expected_focus == {"sample"}:
        state = native_sample_state(log_evidence())
        require(resumed_activity() == "sample" and state["native_resumed"] is True
                and state["native_has_window_focus"] is True, "native_own_focus_unconfirmed_before_app_action")
    require(node is not None and node.get("enabled") == "true"
            and node.get("clickable") == "true", "action_not_enabled")
    b = bounds(node)
    require(b is not None, "action_bounds_unconfirmed")
    DATA[key] = 1
    save()
    adb("shell", "input", "tap", str((b[0] + b[2]) // 2), str((b[1] + b[3]) // 2))


def try_hierarchy():
    try:
        return hierarchy()
    except (subprocess.SubprocessError, ET.ParseError):
        return None


def local_panel(root):
    nodes = collect(root)
    labels = {(n.get(k) or "").casefold() for n in nodes["allowed_nodes"]
              for k in ("text", "content-desc")}
    exact_root = own_node(root, "debug_panel_root")
    return exact_root is not None and "debug panel" in labels and {
        "application info", "sdk integration", "sdk version", "8.8.1", "integrated"
    } <= labels


def guarded_panel_ready():
    f = focus()
    require(f != "provider_ad", "unexpected_provider_ad")
    if f != "same_package_panel":
        return None
    root = try_hierarchy()
    if root is None:
        return None
    DATA["panel_observation"] = collect(root)
    save()
    return root if local_panel(root) else None


READY_STARTED = None


def app_ready():
    global READY_STARTED
    if READY_STARTED is None:
        READY_STARTED = time.monotonic()
    try:
        logs = log_evidence()
    except RuntimeError as exc:
        if str(exc) != "sample_pid_unavailable":
            raise
        ready_stage("sample_pid_unavailable")
        return None
    require(DATA["app_request_calls"] == 0 and DATA["app_panel_taps"] == 0,
            "request_or_panel_before_readiness")
    try:
        f = focus()
        resumed = resumed_activity()
    except subprocess.SubprocessError:
        ready_stage("window_or_resumed_probe_unavailable")
        return None
    state = native_sample_state(logs)
    state.update({"window_focus": f, "resumed_activity": resumed})
    if f != "sample" or resumed != "sample":
        ready_stage("own_window_or_resumed_unconfirmed", **state)
        # One normal foreground request is permitted before ANY panel/demo
        # action, only for observed launcher/system/transition on this AVD.
        # No process force-stop, data clearing, ad or provider action.
        if (f in ("launcher", "launcher_anr", "keyguard", "transition")
                and time.monotonic()-READY_STARTED >= 20
                and DATA["initial_foreground_relaunches"] == 0):
            DATA["initial_foreground_relaunches"] = 1
            ready_stage("one_ordinary_sample_foreground_request", **state)
            if f == "keyguard":
                # Fresh stock AVD only: wake and dismiss an unsecured keyguard.
                adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
                adb("shell", "wm", "dismiss-keyguard")
            adb("shell", "am", "start", "-W", "-n", OWN,
                "--ez", "qa_panel_diagnostic_one_load", "true",
                "--ez", "qa_panel_show_once", "true", timeout=15)
        return None
    if not state["native_resumed"] or not state["native_has_window_focus"]:
        ready_stage("native_focus_or_resume_unconfirmed", **state)
        return None
    if not any(e["event"] == "awaiting_debug_panel" for e in logs) or not any(e["event"] == "show_mode_authorized" for e in logs):
        ready_stage("sdk_init_or_show_mode_marker_unconfirmed", **state)
        return None
    if any(e["event"] == "preview_only_no_request" for e in logs):
        raise RuntimeError("wrong_intent_preview_mode")
    if DATA["readiness_hierarchy_attempts"] < 3:
        root = readiness_hierarchy()
    elif DATA["readiness_compressed_attempts"] == 0:
        root = readiness_hierarchy(compressed=True)
    else:
        raise RuntimeError("readiness_hierarchy_unavailable_or_controls_missing")
    if root is None:
        return None
    DATA["sample_initial"] = own_metadata(root)
    ready_stage("sample_hierarchy_observed", **state)
    panel = own_node(root, "qa_preview_panel", "qa_preview_open_panel")
    load = own_node(root, "qa_preview_load", "qa_preview_load_demo")
    collector = own_node(root, "qa_preview_collector", "qa_preview_collector")
    if panel is None or load is None or collector is None:
        ready_stage("known_sample_controls_unconfirmed", panel=panel is not None,
                    load=load is not None, collector=collector is not None, **state)
        return None
    require(load.get("enabled") == "false" and collector.get("enabled") == "false",
            "app_controls_unexpectedly_enabled_before_consent")
    if (panel.get("enabled") == "true" and panel.get("clickable") == "true"
            and bounds(panel) and focus() == "sample" and resumed_activity() == "sample"):
        ready_stage("own_activity_and_controls_ready", **state)
        return panel
    ready_stage("panel_button_or_focus_not_ready", **state)
    return None


def collection_dialog():
    f = focus()
    require(f not in ("provider_ad", "unknown"), "external_or_unknown_window_after_report_button")
    if f != "same_package_panel":
        return None
    root = try_hierarchy()
    if root is None:
        return None
    nodes = [n for n in root.iter("node") if n.get("package") == PACKAGE and bounds(n)]
    # Only actual visible SDK text is examined in memory; retain no arbitrary text.
    texts = [n.get("text", "") for n in nodes if n.get("text")]
    has_collection = any(COLLECT_WORDS.search(t) for t in texts)
    external = any(EXTERNAL_WORDS.search(t) for t in texts)
    positive, negative = [], []
    for n in nodes:
        if n.get("enabled") != "true" or n.get("clickable") != "true":
            continue
        labels = {n.get(k, "").strip().casefold() for k in ("text", "content-desc")}
        if labels & POSITIVE:
            positive.append(n)
        if labels & NEGATIVE:
            negative.append(n)
    DATA["consent_observation"] = {
        "local_collection_words": has_collection, "external_transfer_words": external,
        "positive_controls": len(positive), "negative_controls": len(negative),
        "safe_semantics": collect(root)
    }
    save()
    require(not external, "external_transfer_semantics_stop")
    # An affirmative button alone is never sufficient. Require explicit
    # collection/enable-logging wording and a negative choice in actual SDK UI.
    if has_collection and len(positive) == 1 and len(negative) >= 1:
        return positive[0]
    return None


def collection_accepted_panel():
    root = guarded_panel_ready()
    if root is None:
        return None
    nodes = [n for n in root.iter("node") if n.get("package") == PACKAGE]
    texts = [n.get("text", "") for n in nodes]
    positives = [n for n in nodes if n.get("clickable") == "true" and
                 {n.get(k, "").strip().casefold() for k in ("text", "content-desc")} & POSITIVE]
    negatives = [n for n in nodes if n.get("clickable") == "true" and
                 {n.get(k, "").strip().casefold() for k in ("text", "content-desc")} & NEGATIVE]
    if any(COLLECT_WORDS.search(t) for t in texts) and positives and negatives:
        # A still-open consent dialog is not a confirmed return.
        return None
    return root


def app_after_return():
    if focus() != "sample":
        return None
    logs = log_evidence()
    if not own_app_fully_ready(logs):
        return None
    require(DATA["app_request_calls"] == 0, "request_before_app_confirmation")
    if sum(e["event"] == "debug_panel_focus_return" for e in logs) != 1:
        return None
    root = try_hierarchy()
    if root is None:
        return None
    DATA["sample_after_return"] = own_metadata(root)
    save()
    collector = own_node(root, "qa_preview_collector", "qa_preview_collector")
    load = own_node(root, "qa_preview_load", "qa_preview_load_demo")
    if collector is None or load is None:
        return None
    require(load.get("enabled") == "false", "load_enabled_before_checkbox")
    return collector if collector.get("enabled") == "true" and collector.get("checked") == "false" else None


def app_after_confirmation():
    if focus() != "sample":
        return None
    logs = log_evidence()
    if not own_app_fully_ready(logs):
        return None
    require(DATA["app_request_calls"] == 0, "request_before_load_button")
    if (sum(e["event"] == "collector_confirmed" for e in logs) != 1 or
        sum(e["event"] == "diagnostic_load_enabled=true" for e in logs) != 1):
        return None
    root = try_hierarchy()
    if root is None:
        return None
    DATA["sample_after_confirmation"] = own_metadata(root)
    save()
    collector = own_node(root, "qa_preview_collector", "qa_preview_collector")
    load = own_node(root, "qa_preview_load", "qa_preview_load_demo")
    if collector is None or load is None or collector.get("checked") != "true":
        return None
    return load if load.get("enabled") == "true" and load.get("clickable") == "true" else None


def terminal_load():
    require(focus() == "sample", "unexpected_focus_after_load_no_show")
    logs = log_evidence()
    if any(e["event"].startswith("request_network_not_validated") for e in logs):
        raise RuntimeError("validated_network_precondition_failed")
    if DATA["app_request_calls"] != 1:
        return None
    terminal = [e for e in logs if e["event"].startswith(("demo_loaded", "demo_load_error"))]
    if len(terminal) == 1:
        return terminal[0]
    return None



CLOSE_LABELS = {
    "close": "close", "close ad": "close", "close video": "close", "dismiss": "close",
    "skip": "skip", "skip ad": "skip", "skip video": "skip",
    "закрыть": "close", "закрыть рекламу": "close", "закрыть видео": "close",
    "пропустить": "skip", "пропустить рекламу": "skip", "пропустить видео": "skip",
}
EXPLICIT_CLOSE_LABELS = {"close ad", "close video", "skip ad", "skip video",
                         "закрыть рекламу", "закрыть видео", "пропустить рекламу", "пропустить видео"}
CLOSE_RESOURCE = re.compile(r"(?:close|skip|dismiss)", re.IGNORECASE)


def show_ready():
    if focus() != "sample":
        return None
    logs = log_evidence()
    if not own_app_fully_ready(logs):
        return None
    require(DATA["app_request_calls"] == 1 and DATA["terminal_load_callbacks"] == 1,
            "loaded_object_precondition_unconfirmed")
    require(any(e["event"] == "demo_loaded" for e in logs), "loaded_object_missing")
    require(DATA["show_calls"] == 0, "show_before_button")
    root = try_hierarchy()
    if root is None:
        return None
    DATA["sample_show_controls"] = own_metadata(root)
    save()
    show = own_node(root, "qa_demo_show", "qa_demo_show_once")
    post = own_node(root, "qa_demo_post_input", "qa_demo_post_dismiss_input")
    if show is None or post is None:
        return None
    require(post.get("enabled") == "false", "post_input_enabled_before_dismiss")
    return show if show.get("enabled") == "true" and show.get("clickable") == "true" else None


def frame_observation(elapsed):
    # Native screenshot bytes remain ephemeral in memory. Export only hash
    # signatures (not pixels, screenshots, video or audio). No device/user data.
    if focus() != "provider_ad":
        return
    try:
        png = subprocess.check_output(["adb", "exec-out", "screencap", "-p"],
                                      stderr=subprocess.DEVNULL, timeout=8)
        if not png.startswith(b"\x89PNG\r\n\x1a\n") or focus() != "provider_ad":
            return
        if len(png) < 24 or int.from_bytes(png[16:20], "big") != 720 or int.from_bytes(png[20:24], "big") != 1392:
            return
        obs = {"elapsed_ms": int(elapsed * 1000), "sha256": hashlib.sha256(png).hexdigest()}
        # Optional coarse perceptual hash of the creative, not an image.
        # A repeating hash is only evidence of similar visuals, not proof of video loops.
        if shutil.which("ffmpeg"):
            try:
                pix = subprocess.check_output(
                    ["ffmpeg", "-v", "error", "-threads", "1", "-f", "image2pipe",
                     "-vcodec", "png", "-i", "pipe:0", "-frames:v", "1",
                     "-vf", "crop=iw:ih*0.8:0:ih*0.1,scale=9:8,format=gray",
                     "-f", "rawvideo", "-threads", "1", "pipe:1"],
                    input=png, stderr=subprocess.DEVNULL, timeout=6)
                if len(pix) == 72:
                    h = 0
                    for y in range(8):
                        for x in range(8):
                            h = (h << 1) | int(pix[y*9+x] > pix[y*9+x+1])
                    obs["creative_dhash64"] = f"{h:016x}"
            except subprocess.SubprocessError:
                obs["creative_dhash64"] = "unavailable"
        DATA["frame_observations"].append(obs)
        save()
    except subprocess.SubprocessError:
        # A missing frame is not a positive absence of an ad/close control.
        DATA["frame_capture_unavailable"] = True


def close_controls(root):
    candidates, observations = [], []
    parents = {child: parent for parent in root.iter() for child in parent}
    for n in root.iter("node"):
        if n.get("package") != PACKAGE:
            continue
        b = bounds(n)
        if not b:
            continue
        labels = {n.get(k, "").strip().casefold() for k in ("text", "content-desc")}
        matched = sorted(labels & CLOSE_LABELS.keys())
        if not matched:
            continue
        kinds = {CLOSE_LABELS[x] for x in matched}
        rid = id_suffix(n)
        known_resource = bool(CLOSE_RESOURCE.search(rid) and
                              re.fullmatch(r"[a-zA-Z_][a-zA-Z_0-9]{0,80}", rid))
        explicit_desc = n.get("content-desc", "").strip().casefold() in EXPLICIT_CLOSE_LABELS
        # Resource substring, top-corner position and generic Close/Skip alone
        # are not proof of SDK chrome. No creative WebView descendants may be tapped.
        ancestor = n
        outside_webview = True
        while ancestor is not None:
            if "webview" in ancestor.get("class", "").casefold():
                outside_webview = False
                break
            ancestor = parents.get(ancestor)
        semantic = explicit_desc and outside_webview
        enabled = n.get("enabled") == "true"
        clickable = n.get("clickable") == "true"
        obs = {"labels": matched, "bounds": b, "enabled": enabled, "clickable": clickable,
               "eligible_semantic": bool(semantic and len(kinds) == 1),
               "explicit_ad_video_description": explicit_desc, "outside_webview": outside_webview}
        if known_resource:
            obs["semantic_resource_suffix"] = rid
        observations.append(obs)
        if enabled and clickable and semantic and len(kinds) == 1:
            kind = next(iter(kinds))
            key = (kind, tuple(matched), rid if known_resource else "", tuple(b))
            candidates.append((kind, key, n))
    return candidates, observations


def device_elapsed_ms():
    # /proc/uptime and Android SystemClock.elapsedRealtime share boot-time
    # semantics on this stock AVD. Never compare device wall-clock to host time.
    first = adb("shell", "cat", "/proc/uptime").split()[0]
    require(bool(re.fullmatch(r"\d+(?:\.\d+)?", first)), "device_elapsed_unconfirmed")
    return int(float(first) * 1000)


def event_unique(logs, predicate, reason):
    matches = [(i, e) for i, e in enumerate(logs) if predicate(e["event"])]
    require(len(matches) == 1, reason)
    return matches[0]


def verify_terminal_order(logs, include_post=False):
    request = event_unique(logs, lambda x: x == "one_demo_request network=validated", "request_order_unconfirmed")
    loaded = event_unique(logs, lambda x: x == "demo_loaded", "load_order_unconfirmed")
    show = event_unique(logs, lambda x: x == "one_demo_show_call", "show_order_unconfirmed")
    shown = event_unique(logs, lambda x: x == "ad_shown", "shown_order_unconfirmed")
    impression = event_unique(logs, lambda x: x == "ad_impression", "impression_order_unconfirmed")
    dismiss = event_unique(logs, lambda x: x == "ad_dismissed", "dismiss_order_unconfirmed")
    require(request[0] < loaded[0] < show[0] < shown[0] < dismiss[0]
            and show[0] < impression[0] < dismiss[0], "callback_order_invalid")
    # SDK does not guarantee onAdShown relative to onAdImpression; both must
    # be actual callbacks after show() and before dismissal.
    require(request[1]["elapsed_ms"] <= loaded[1]["elapsed_ms"] <= show[1]["elapsed_ms"]
            <= shown[1]["elapsed_ms"] <= dismiss[1]["elapsed_ms"]
            and show[1]["elapsed_ms"] <= impression[1]["elapsed_ms"] <= dismiss[1]["elapsed_ms"],
            "callback_timestamps_invalid")
    duration = dismiss[1]["elapsed_ms"] - shown[1]["elapsed_ms"]
    DATA["actual_ad_duration_ms"] = duration
    require(0 <= duration <= 180000, "dismiss_after_180s")
    DATA["callback_order_verified"] = True
    if include_post:
        post = event_unique(logs, lambda x: x == "post_dismiss_input", "post_order_unconfirmed")
        require(dismiss[0] < post[0] and dismiss[1]["elapsed_ms"] <= post[1]["elapsed_ms"],
                "post_input_before_dismiss")
        DATA["post_input_order_verified"] = True


def observe_display():
    host_start = time.monotonic()
    provider_seen = False
    shown_ms = None
    last_frame = -100.0
    last_dump = -100.0
    last_focus = None
    used_actions = set()
    while True:
        host_elapsed = time.monotonic() - host_start
        # Host limit only bounds missing callback/adb problems. Actual SDK show
        # limit uses device elapsed_ms recorded at onAdShown.
        if host_elapsed >= 205.0:
            break
        f = focus()
        logs = log_evidence()
        shown_events = [e for e in logs if e["event"] == "ad_shown"]
        if len(shown_events) == 1:
            shown_ms = shown_events[0]["elapsed_ms"]
            DATA["sdk_shown_elapsed_ms"] = shown_ms
        if f != last_focus:
            DATA["focus_stages"].append({"host_since_show_tap_ms": int(host_elapsed*1000), "focus": f})
            last_focus = f
            save()
        if f == "provider_ad":
            if not provider_seen:
                provider_seen = True
                DATA["provider_observed"] = True
                DATA["provider_first_observed_host_ms"] = int(host_elapsed*1000)
                save()
        elif f not in ("sample", "transition"):
            raise RuntimeError("unexpected_external_or_non_ad_window")
        if DATA["show_error_callbacks"]:
            DATA["status"] = "SDK_SHOW_ERROR"
            return False
        if DATA["dismiss_callbacks"] == 1 and f == "sample":
            DATA["provider_observed"] = provider_seen
            require(provider_seen and DATA["show_calls"] == 1 and
                    DATA["shown_callbacks"] == 1 and DATA["impression_callbacks"] == 1,
                    "dismiss_without_observed_show_impression")
            verify_terminal_order(logs)
            DATA["actual_sdk_terminal"] = True
            DATA["actual_own_focus_after_dismiss"] = True
            save()
            return True
        if shown_ms is None or not provider_seen:
            if host_elapsed >= 25.0:
                DATA["status"] = "SHOW_OR_PROVIDER_FOCUS_UNCONFIRMED"
                return False
            time.sleep(.2)
            continue
        actual_ms = device_elapsed_ms() - shown_ms
        require(actual_ms >= 0, "device_clock_before_shown")
        DATA["last_actual_observed_elapsed_ms"] = actual_ms
        # Do not observe/tap beyond 180 seconds since actual onAdShown.
        if actual_ms >= 180000:
            break
        if f != "provider_ad":
            time.sleep(.2)
            continue
        elapsed = actual_ms / 1000.0
        if elapsed-last_frame >= 2.5:
            frame_observation(elapsed)
            last_frame = elapsed
        if device_elapsed_ms()-shown_ms >= 180000:
            break
        if elapsed-last_dump >= 3.0:
            last_dump = elapsed
            root = try_hierarchy()
            if root is None:
                DATA["close_observations"].append({"elapsed_ms": actual_ms, "hierarchy": "unavailable"})
                save()
                continue
            candidates, obs = close_controls(root)
            DATA["close_observations"].append({"elapsed_ms": actual_ms, "controls": obs})
            save()
            eligible = [c for c in candidates if c[0] not in used_actions]
            if len(eligible) == 1 and focus() == "provider_ad" and len(used_actions) < 2:
                kind, key, node = eligible[0]
                # Confirm exact explicit ad/video content-desc outside WebView
                # twice. No top corner or resource substring alone is accepted.
                fresh = try_hierarchy()
                fresh_candidates = close_controls(fresh)[0] if fresh is not None else []
                matched = [c for c in fresh_candidates if c[1] == key]
                tap_elapsed = device_elapsed_ms() - shown_ms
                if (len(matched) == 1 and focus() == "provider_ad"
                        and 0 <= tap_elapsed < 179000):
                    used_actions.add(kind)
                    DATA["close_control_taps"] += 1
                    DATA.setdefault("close_actions", []).append(
                        {"semantic": kind, "labels": list(key[1]), "bounds": list(key[3]),
                         "elapsed_ms": tap_elapsed})
                    save()
                    b = bounds(matched[0][2])
                    adb("shell", "input", "tap", str((b[0]+b[2])//2), str((b[1]+b[3])//2))
                    time.sleep(.45)
                    continue
        time.sleep(.2)
    f = focus()
    logs = log_evidence()
    DATA["provider_observed"] = provider_seen
    DATA["final_focus"] = f
    DATA["host_since_show_tap_ms"] = int((time.monotonic()-host_start)*1000)
    DATA["actual_sdk_terminal"] = DATA["dismiss_callbacks"] == 1
    # A last observation may occur after the limit. Accept only if actual
    # SDK dismissal timestamp itself was within 180 seconds of onAdShown.
    if (provider_seen and DATA["show_calls"] == 1 and DATA["shown_callbacks"] == 1
            and DATA["impression_callbacks"] == 1 and DATA["dismiss_callbacks"] == 1 and f == "sample"):
        verify_terminal_order(logs)
        DATA["actual_own_focus_after_dismiss"] = True
        return True
    if (provider_seen and DATA["show_calls"] == 1 and DATA["shown_callbacks"] == 1
            and DATA["impression_callbacks"] == 1 and DATA["dismiss_callbacks"] == 0 and f == "provider_ad"):
        DATA["status"] = "FAIL_PROVIDER_TERMINAL_UNCONFIRMED"
    else:
        DATA["status"] = "FAIL_SHOW_OR_CALLBACK_UNCONFIRMED"
    return False


def post_ready():
    if focus() != "sample":
        return None
    if not own_app_fully_ready(log_evidence()):
        return None
    require(DATA["dismiss_callbacks"] == 1 and DATA["clicked_callbacks"] == 0,
            "dismiss_callback_lost_before_post_input")
    root = try_hierarchy()
    if root is None:
        return None
    DATA["sample_post_controls"] = own_metadata(root)
    save()
    node = own_node(root, "qa_demo_post_input", "qa_demo_post_dismiss_input")
    return node if node is not None and node.get("enabled") == "true" and node.get("clickable") == "true" else None


def post_done():
    if focus() != "sample":
        return None
    if not own_app_fully_ready(log_evidence()):
        return None
    if DATA["post_input_callbacks"] != 1:
        return None
    return True


def run():
    require(adb("shell", "getprop", "ro.kernel.qemu") == "1", "not_emulator")
    require(adb("shell", "getprop", "ro.build.version.sdk") == "35", "wrong_api")
    require("Override size: 720x1392" in adb("shell", "wm", "size"), "wrong_size")
    require("Override density: 320" in adb("shell", "wm", "density"), "wrong_density")
    DATA["device"] = {"api": 35, "size": "720x1392", "density": 320}
    panel = wait_until(app_ready, 90, "sample_not_ready")
    tap_node(panel, "app_panel_taps", {"sample"})
    root = wait_until(guarded_panel_ready, 25, "panel_semantics_unconfirmed")
    log_evidence()
    require(DATA["app_request_calls"] == 0, "request_before_vendor_collection")
    tap_exact_toolbar(root, "toolbar_share_button", "vendor_report_arm_taps",
                      "known_report_control_missing")
    confirm = wait_until(collection_dialog, 20, "collection_consent_semantics_unconfirmed")
    tap_node(confirm, "vendor_consent_taps", {"same_package_panel"})
    root = wait_until(collection_accepted_panel, 20, "collection_return_unconfirmed")
    log_evidence()
    require(DATA["app_request_calls"] == 0, "request_during_collection")
    tap_exact_toolbar(root, "toolbar_navigation_button", "vendor_navigation_taps",
                      "known_panel_navigation_missing")
    collector = wait_until(app_after_return, 20, "app_return_after_collection_unconfirmed")
    tap_node(collector, "app_collector_taps", {"sample"})
    load = wait_until(app_after_confirmation, 15, "app_confirmation_gate_unconfirmed")
    tap_node(load, "app_load_taps", {"sample"})
    terminal = wait_until(terminal_load, 90, "load_terminal_unconfirmed_no_retry")
    DATA["load_terminal"] = terminal
    save()
    if terminal["event"].startswith("demo_load_error"):
        DATA["status"] = "SDK_LOAD_ERROR_BEFORE_SHOW"
        return
    require(terminal["event"] == "demo_loaded", "unexpected_load_terminal")
    show = wait_until(show_ready, 15, "actual_show_button_unconfirmed")
    tap_node(show, "app_show_taps", {"sample"})
    if not observe_display():
        return
    post = wait_until(post_ready, 15, "post_dismiss_input_button_unconfirmed")
    tap_node(post, "post_input_taps", {"sample"})
    wait_until(post_done, 10, "post_dismiss_input_unconfirmed")
    verify_terminal_order(log_evidence(), include_post=True)
    DATA["status"] = "PASS_ACTUAL_SHOW_IMPRESSION_DISMISS_AND_INPUT"


if __name__ == "__main__":
    try:
        run()
    except RuntimeError as exc:
        reason = str(exc)
        DATA["status"] = ("GUARDED_PRECONDITION_BLOCKED" if not DATA["app_load_taps"] else
                          "SDK_SHOW_DIAGNOSTIC_PARTIAL_NO_RETRY")
        DATA["reason"] = reason if re.fullmatch(r"[a-z_]{1,80}", reason) else "tool_or_ui_unavailable"
    except Exception:
        DATA["status"] = ("GUARDED_PRECONDITION_BLOCKED" if not DATA["app_load_taps"] else
                          "SDK_SHOW_DIAGNOSTIC_PARTIAL_NO_RETRY")
        DATA["reason"] = "tool_or_ui_unavailable"
    finally:
        try:
            log_evidence()
        except Exception:
            DATA["final_log_evidence"] = "unconfirmed_or_failed"
            if DATA["status"] == "PASS_ACTUAL_SHOW_IMPRESSION_DISMISS_AND_INPUT":
                DATA["status"] = "SDK_SHOW_DIAGNOSTIC_PARTIAL_NO_RETRY"
        save()
        print(json.dumps({k: DATA.get(k) for k in (
            "status", "app_request_calls", "show_calls", "shown_callbacks", "impression_callbacks",
            "dismiss_callbacks", "clicked_callbacks", "show_error_callbacks", "post_input_callbacks",
            "app_show_taps", "close_control_taps", "second_report_taps", "provider_observed")}))
    raise SystemExit(0 if DATA["status"] == "PASS_ACTUAL_SHOW_IMPRESSION_DISMISS_AND_INPUT" else 1)
