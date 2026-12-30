#!/usr/bin/env python3
"""Read ONLY whitelisted SDK881 sample diagnostics from one disposable API35 AVD.
No ad requests, navigation, report sharing, raw log output or file writes."""
import json
import re
import subprocess
import sys

PACKAGE = "com.danilah.qa.sdkprobe.v881"
ALLOWED_EVENTS = (
    r"sdk_initialized sdk=8\.8\.1",
    r"unexpected_sdk_version",
    r"already_requested",
    r"awaiting_debug_panel",
    r"debug_panel_open_requested",
    r"debug_panel_focus_return",
    r"one_demo_request network=(?:unknown|absent|validated|not_validated)",
    r"request_guard_persistence_failed",
    r"demo_loaded_no_show",
    r"demo_load_error code=-?\d{1,10} description_class=(?:absent|no_ads_words|network_words|timeout_words|block_id_words|invalid_request_words|configuration_words|internal_error_words|unclassified)",
)
PATTERN = re.compile(
    r"QAAdsProbe: event=(" + "|".join(ALLOWED_EVENTS)
    + r") utc_ms=(\d{13}) elapsed_ms=(\d{1,16})$"
)
INTEGRATION = re.compile(
    r"^\s*(\d{10}\.\d{3,6})\s+\d+\s+\d+\s+I\s+YandexAds:\s+"
    r"\[Integration\] Yandex Mobile Ads 8\.8\.1 integrated successfully$"
)


def adb(*args):
    return subprocess.check_output(
        ["adb", *args], text=True, stderr=subprocess.DEVNULL, timeout=10
    ).strip()


def main():
    if adb("shell", "getprop", "ro.kernel.qemu") != "1":
        raise RuntimeError("not disposable emulator")
    if adb("shell", "getprop", "ro.build.version.sdk") != "35":
        raise RuntimeError("wrong API")
    if "Override size: 720x1392" not in adb("shell", "wm", "size"):
        raise RuntimeError("wrong dimensions")
    if "Override density: 320" not in adb("shell", "wm", "density"):
        raise RuntimeError("wrong density")
    pid = adb("shell", "pidof", PACKAGE)
    if not re.fullmatch(r"\d+", pid):
        raise RuntimeError("sample process unavailable or ambiguous")
    # Keep the raw buffer private and transient; select exact lines before output.
    raw = adb("logcat", "-d", "--pid", pid, "-v", "epoch",
              "-s", "QAAdsProbe:I", "YandexAds:I")
    events, integration = [], []
    for line in raw.splitlines():
        m = PATTERN.search(line)
        if m:
            events.append({"event": m.group(1), "utc_ms": int(m.group(2)),
                           "elapsed_ms": int(m.group(3))})
        m = INTEGRATION.fullmatch(line)
        if m:
            integration.append({"sdk": "8.8.1", "status": "integrated_successfully",
                                "utc_epoch": m.group(1)})
    print(json.dumps({"sdk_integration": integration, "events": events},
                     indent=2, ensure_ascii=True))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print(json.dumps({"status": "diagnostic_unavailable"}))
        sys.exit(1)
