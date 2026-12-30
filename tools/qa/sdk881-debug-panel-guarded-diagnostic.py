#!/usr/bin/env python3
"""One guarded SDK-local collection + demo-only load. Never show or share."""
import hashlib
import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.danilah.qa.sdkprobe.v881"
OWN = PACKAGE + "/com.danilah.qa.sdkprobe.MainActivity"
OUT = Path(".recording/sdk881-diagnostic")
OUT.mkdir(parents=True, exist_ok=True)
EVIDENCE = OUT / "diagnostic.json"
DATA = {"sdk": "8.8.1", "mode": "guarded-demo-load-only", "app_panel_taps": 0,
        "vendor_report_arm_taps": 0, "vendor_consent_taps": 0,
        "vendor_navigation_taps": 0, "app_collector_taps": 0, "app_load_taps": 0,
        "history_taps": 0, "history_scrolls": 0, "second_report_taps": 0,
        "app_request_calls": None, "show_calls": None, "status": "not_started"}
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
    "Request failed", "Failed", "Error", "Load error", "Network error", "No ads available",
    "NoAdsAvailable", "Timeout", "Request", "Response", "demo-interstitial-yandex",
    "Collect logs", "Collect Logs", "Enable logging", "Enable log collection",
    "Allow log collection", "Start collecting logs", "Log collection", "OK", "Ok",
    "Allow", "Yes", "Enable", "Confirm", "Cancel", "No", "Not now", "Start",
    "Сбор логов", "Собирать логи", "Разрешить", "Да", "ОК", "Отмена", "Включить", "Начать",
}
ALLOWED_LABEL_LOWER = {label.casefold() for label in ALLOWED_LABELS}
APP_IDS = {"qa_preview_panel", "qa_preview_load", "qa_preview_collector", "qa_preview_state"}
APP_DESCRIPTIONS = {"qa_preview_open_panel", "qa_preview_load_demo", "qa_preview_collector",
                    "qa_preview_mode_load_disabled", "qa_preview_mode_load_ENABLED"}
ALLOWED_RESOURCE_TERMS = re.compile(
    r"report|history|debug_panel|debugpanel|integration_status|sdk_version|toolbar|menu",
    re.IGNORECASE
)
EVENT_RE = re.compile(
    r"QAAdsProbe: event=(sdk_initialized sdk=8\.8\.1|preview_only_no_request|"
    r"preview_load_enabled=(?:true|false)|debug_panel_open_requested|awaiting_debug_panel|debug_panel_focus_return|collector_confirmed|diagnostic_load_enabled=(?:true|false)|one_demo_request network=(?:unknown|absent|validated|not_validated)|"
    r"demo_loaded_no_show|demo_load_error code=-?\d{1,10} description_class="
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


def focus():
    line = next((l.strip() for l in adb("shell", "dumpsys", "window").splitlines()
                 if re.search(r"mCurrentFocus\s*=", l)), "")
    if OWN in line:
        return "sample"
    if PACKAGE + "/com.yandex.mobile.ads.common.AdActivity" in line:
        return "provider_ad"
    if PACKAGE + "/" in line:
        return "same_package_panel"
    if not line or "mCurrentFocus=null" in line:
        return "transition"
    return "unknown"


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
    DATA["show_calls"] = sum(bool(AD_EVENT_RE.search(line)) for line in raw.splitlines())
    require(DATA["app_request_calls"] <= DATA["app_load_taps"] <= 1, "unexpected_app_request_count")
    require(DATA["show_calls"] == 0, "unexpected_ad_callback")
    terminal = [e for e in events if e["event"].startswith(("demo_loaded_no_show", "demo_load_error"))]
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


def exact_sdk_node(root, ident, expected=None):
    # Restrict to actual SDK-supplied IDs observed in successful preview.
    n = own_node(root, ident)
    if n is None or n.get("enabled") != "true" or n.get("clickable") != "true":
        return None
    b = bounds(n)
    return n if b and (expected is None or b == expected) else None


def tap_node(node, key, expected_focus):
    require(DATA[key] == 0, "action_already_taken")
    require(focus() in expected_focus, "focus_changed_before_action")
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


def app_ready():
    if focus() != "sample":
        return None
    logs = log_evidence()
    require(DATA["app_request_calls"] == 0, "request_before_consent")
    if not any(e["event"] == "awaiting_debug_panel" for e in logs):
        return None
    if any(e["event"] == "preview_only_no_request" for e in logs):
        raise RuntimeError("wrong_intent_preview_mode")
    root = try_hierarchy()
    if root is None:
        return None
    DATA["sample_initial"] = own_metadata(root)
    save()
    panel = own_node(root, "qa_preview_panel", "qa_preview_open_panel")
    load = own_node(root, "qa_preview_load", "qa_preview_load_demo")
    collector = own_node(root, "qa_preview_collector", "qa_preview_collector")
    if panel is None or load is None or collector is None:
        return None
    require(load.get("enabled") == "false" and collector.get("enabled") == "false",
            "app_controls_unexpectedly_enabled_before_consent")
    return panel if panel.get("enabled") == "true" and panel.get("clickable") == "true" else None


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
    if DATA["app_request_calls"] != 1:
        return None
    terminal = [e for e in logs if e["event"].startswith(("demo_loaded_no_show", "demo_load_error"))]
    if len(terminal) == 1:
        return terminal[0]
    return None


def observe_history():
    # Only inspect actual visible SDK history semantics; no share/report action.
    # Use at most two scrolls in a single confirmed scrollable SDK container.
    for step in range(3):
        if focus() != "same_package_panel":
            DATA["history_status"] = "panel_focus_unconfirmed"
            return
        root = try_hierarchy()
        if root is None:
            DATA["history_status"] = "hierarchy_unconfirmed"
            return
        view = collect(root)
        DATA.setdefault("history_observations", []).append(view)
        save()
        candidates = []
        for n in root.iter("node"):
            if n.get("package") != PACKAGE or not bounds(n):
                continue
            words = {n.get(k, "").strip().casefold() for k in ("text", "content-desc")}
            if words & HISTORY_LABELS and n.get("enabled") == "true" and n.get("clickable") == "true":
                candidates.append(n)
        if len(candidates) == 1:
            tap_node(candidates[0], "history_taps", {"same_package_panel"})
            time.sleep(2)
            if focus() != "same_package_panel":
                DATA["history_status"] = "history_focus_unconfirmed"
                return
            history = try_hierarchy()
            if history is None:
                DATA["history_status"] = "history_hierarchy_unconfirmed"
                return
            DATA["history_result_semantics"] = collect(history)
            texts = {n.get("text", "").strip().casefold() for n in history.iter("node")
                     if n.get("package") == PACKAGE}
            DATA["history_demo_id_visible"] = "demo-interstitial-yandex" in texts
            DATA["history_status"] = "observed_named_history_control"
            return
        if len(candidates) > 1 or step == 2:
            break
        scrollers = [n for n in root.iter("node") if n.get("package") == PACKAGE
                     and n.get("scrollable") == "true" and bounds(n)
                     and bounds(n)[3] - bounds(n)[1] >= 400
                     and bounds(n)[2] - bounds(n)[0] >= 300]
        if len(scrollers) != 1 or own_node(root, "debug_panel_root") is None:
            break
        b = bounds(scrollers[0])
        x = (b[0] + b[2]) // 2
        y1 = b[1] + int((b[3]-b[1]) * .75)
        y2 = b[1] + int((b[3]-b[1]) * .30)
        require(focus() == "same_package_panel", "panel_focus_lost_before_scroll")
        DATA["history_scrolls"] += 1
        adb("shell", "input", "swipe", str(x), str(y1), str(x), str(y2), "500")
        time.sleep(0.8)
    DATA["history_status"] = "no_unique_safe_history_control"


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
    share = exact_sdk_node(root, "toolbar_share_button", [616, 64, 712, 160])
    require(share is not None, "known_report_control_missing")
    tap_node(share, "vendor_report_arm_taps", {"same_package_panel"})
    confirm = wait_until(collection_dialog, 20, "collection_consent_semantics_unconfirmed")
    tap_node(confirm, "vendor_consent_taps", {"same_package_panel"})
    root = wait_until(collection_accepted_panel, 20, "collection_return_unconfirmed")
    log_evidence()
    require(DATA["app_request_calls"] == 0, "request_during_collection")
    nav = exact_sdk_node(root, "toolbar_navigation_button", [8, 64, 104, 160])
    require(nav is not None, "known_panel_navigation_missing")
    tap_node(nav, "vendor_navigation_taps", {"same_package_panel"})
    collector = wait_until(app_after_return, 20, "app_return_after_collection_unconfirmed")
    tap_node(collector, "app_collector_taps", {"sample"})
    load = wait_until(app_after_confirmation, 15, "app_confirmation_gate_unconfirmed")
    tap_node(load, "app_load_taps", {"sample"})
    terminal = wait_until(terminal_load, 90, "load_terminal_unconfirmed_no_retry")
    DATA["load_terminal"] = terminal
    DATA["status"] = "GUARDED_DEMO_LOAD_COMPLETED"
    save()
    # App panel button is safe to reopen; exactly one more app-owned panel tap,
    # no second vendor share button tap. The provider report remains local.
    root = try_hierarchy()
    require(root is not None, "post_load_app_hierarchy_unconfirmed")
    panel = own_node(root, "qa_preview_panel", "qa_preview_open_panel")
    require(panel is not None and panel.get("enabled") == "true" and panel.get("clickable") == "true",
            "post_load_panel_button_unconfirmed")
    DATA["app_panel_reopen_taps"] = 0
    tap_node(panel, "app_panel_reopen_taps", {"sample"})
    root = wait_until(guarded_panel_ready, 25, "post_load_panel_unconfirmed")
    observe_history()
    log_evidence()
    require(DATA["app_request_calls"] == 1 and DATA["terminal_load_callbacks"] == 1,
            "terminal_evidence_unconfirmed")
    DATA["status"] = "GUARDED_DEMO_LOAD_COMPLETED"


if __name__ == "__main__":
    try:
        run()
    except RuntimeError as exc:
        reason = str(exc)
        DATA["status"] = "GUARDED_LOAD_BLOCKED" if not DATA["app_load_taps"] else "DIAGNOSTIC_PARTIAL_NO_RETRY"
        DATA["reason"] = reason if re.fullmatch(r"[a-z_]{1,80}", reason) else "tool_or_ui_unavailable"
    except Exception:
        DATA["status"] = "GUARDED_LOAD_BLOCKED" if not DATA["app_load_taps"] else "DIAGNOSTIC_PARTIAL_NO_RETRY"
        DATA["reason"] = "tool_or_ui_unavailable"
    finally:
        try:
            log_evidence()
        except Exception:
            DATA["final_log_evidence"] = "unconfirmed_or_failed"
            if DATA["status"] == "GUARDED_DEMO_LOAD_COMPLETED":
                DATA["status"] = "DIAGNOSTIC_PARTIAL_NO_RETRY"
        save()
        print(json.dumps({"status": DATA["status"],
                          "app_panel_taps": DATA["app_panel_taps"],
                          "vendor_report_arm_taps": DATA["vendor_report_arm_taps"],
                          "vendor_consent_taps": DATA["vendor_consent_taps"],
                          "app_load_taps": DATA["app_load_taps"],
                          "app_request_calls": DATA["app_request_calls"],
                          "show_calls": DATA["show_calls"],
                          "second_report_taps": DATA["second_report_taps"]}))
    raise SystemExit(0 if DATA["status"] == "GUARDED_DEMO_LOAD_COMPLETED" else 1)
