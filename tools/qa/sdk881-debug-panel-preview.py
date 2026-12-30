#!/usr/bin/env python3
"""Noninteractive SDK Debug Panel preview: ONE app-owned button tap, no load/report/share."""
import hashlib
import json
import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "com.danilah.qa.sdkprobe.v881"
OWN = PACKAGE + "/com.danilah.qa.sdkprobe.MainActivity"
OUT = Path(".recording/sdk881-preview")
OUT.mkdir(parents=True, exist_ok=True)
EVIDENCE = OUT / "preview.json"
DATA = {"sdk": "8.8.1", "mode": "preview-only", "app_button_taps": 0,
        "panel_control_taps": 0, "app_request_calls": None,
        "show_calls": None, "status": "not_started"}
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
    r"preview_load_enabled=(?:true|false)|debug_panel_open_requested|one_demo_request network=(?:unknown|absent|validated|not_validated)|"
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
    require(DATA["app_request_calls"] == 0, "unexpected_app_request")
    require(DATA["show_calls"] == 0, "unexpected_ad_callback")
    require(not any(e["event"].startswith(("demo_loaded_no_show", "demo_load_error"))
                    for e in events), "unexpected_load_callback")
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


def sample_ready():
    if focus() != "sample":
        return None
    logs = log_evidence()
    if not any(e["event"] == "preview_only_no_request" for e in logs):
        return None
    if any(e["event"] == "preview_load_enabled=true" for e in logs):
        raise RuntimeError("preview_native_load_enabled")
    try:
        root = hierarchy()
    except (subprocess.SubprocessError, ET.ParseError):
        return None
    DATA["sample_owned_controls"] = own_metadata(root)
    # Save sanitized metadata even if the next strict selector/state assertion fails.
    save()
    if not any(e["event"] == "preview_load_enabled=false" for e in logs):
        return None
    nodes = [n for n in root.iter("node") if n.get("package") == PACKAGE]
    load = [n for n in nodes if id_suffix(n) == "qa_preview_load" or
            n.get("content-desc") == "qa_preview_load_demo"]
    require(not any(n.get("enabled") != "false" for n in load),
            "accessible_load_control_enabled")
    state = [n for n in nodes if (id_suffix(n) == "qa_preview_state" or
                                  n.get("content-desc") == "qa_preview_mode_load_disabled") and
             (n.get("content-desc") == "qa_preview_mode_load_disabled" or
              n.get("text") == "qa_preview_mode_load_disabled") and bounds(n)]
    if not state:
        return None
    # A disabled Android View may be omitted from accessibility. In that case
    # require the separate visible, actual View.isEnabled-derived semantic state
    # AND native false marker, plus no accessible enabled load node.
    DATA["sample_load_disabled"] = True
    DATA["sample_load_state_proof"] = ("disabled_load_node_native_and_state"
                                       if load else "visible_derived_state_native_marker_load_node_omitted")
    wanted = [n for n in nodes if
              (id_suffix(n) == "qa_preview_panel" or
               n.get("content-desc") == "qa_preview_open_panel") and
              n.get("class") == "android.widget.Button" and
              n.get("clickable") == "true" and n.get("enabled") == "true" and bounds(n)]
    if len(wanted) == 1:
        return bounds(wanted[0])
    return None

def panel_ready():
    f = focus()
    require(f != "provider_ad", "unexpected_provider_ad")
    if f not in ("sample", "same_package_panel"):
        return None
    try:
        root = hierarchy()
    except (subprocess.SubprocessError, ET.ParseError):
        return None
    nodes = collect(root)
    DATA["panel_sanitized_observation"] = nodes
    save()
    labels = {(n.get(k) or "").casefold() for n in nodes["allowed_nodes"] for k in ("text", "content-desc")}
    if {"application info", "sdk integration"} <= labels:
        DATA["panel_focus"] = f
        DATA["panel"] = nodes
        return True
    return None


def run():
    require(adb("shell", "getprop", "ro.kernel.qemu") == "1", "not_emulator")
    require(adb("shell", "getprop", "ro.build.version.sdk") == "35", "wrong_api")
    require("Override size: 720x1392" in adb("shell", "wm", "size"), "wrong_size")
    require("Override density: 320" in adb("shell", "wm", "density"), "wrong_density")
    DATA["device"] = {"api": 35, "size": "720x1392", "density": 320}
    b = wait_until(sample_ready, 90, "sample_not_ready")
    require(focus() == "sample", "sample_focus_lost")
    DATA["app_button_taps"] = 1  # Record before action; no second tap.
    save()
    adb("shell", "input", "tap", str((b[0] + b[2]) // 2), str((b[1] + b[3]) // 2))
    wait_until(panel_ready, 25, "panel_semantics_unconfirmed")
    # Observe, never select report/history/mediation controls, never issue Back/taps.
    time.sleep(8)
    require(focus() in ("sample", "same_package_panel"), "panel_focus_lost")
    require(panel_ready() is not None, "panel_semantics_lost")
    logs = log_evidence()
    require(sum(e["event"] == "debug_panel_open_requested" for e in logs) == 1,
            "panel_request_count_unconfirmed")
    DATA["status"] = "PANEL_PREVIEW_OBSERVED_NO_REQUEST"


if __name__ == "__main__":
    try:
        run()
    except RuntimeError as exc:
        # Only internal fixed sentinel strings allowed; do not expose raw error text.
        reason = str(exc)
        DATA["status"] = "PREVIEW_BLOCKED"
        DATA["reason"] = reason if re.fullmatch(r"[a-z_]{1,70}", reason) else "tool_or_ui_unavailable"
    except Exception:
        DATA["status"] = "PREVIEW_BLOCKED"
        DATA["reason"] = "tool_or_ui_unavailable"
    finally:
        try:
            log_evidence()
        except Exception:
            DATA["final_log_evidence"] = "unconfirmed_or_failed"
            if DATA["status"] == "PANEL_PREVIEW_OBSERVED_NO_REQUEST":
                DATA["status"] = "PREVIEW_BLOCKED"
        save()
        print(json.dumps({"status": DATA["status"],
                          "app_button_taps": DATA["app_button_taps"],
                          "panel_control_taps": DATA["panel_control_taps"],
                          "app_request_calls": DATA["app_request_calls"],
                          "show_calls": DATA["show_calls"]}))
    raise SystemExit(0 if DATA["status"] == "PANEL_PREVIEW_OBSERVED_NO_REQUEST" else 1)
