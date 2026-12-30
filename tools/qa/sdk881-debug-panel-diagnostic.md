# SDK 8.8.1 Debug Panel diagnostic — draft only, no CI or release action

## Purpose
Distinguish the observed isolated `SDK_LOAD_ERROR` (code 3, no show, run 52696059020,
artifact 18219823320) from initialization, connectivity, or provider request issues.
A code alone is not a provider cause. This is not a repeat of the playback test,
not a change to Solitaire, and not a release-ready or monetization result.

Vendor documentation:
* https://ads.yandex.com/helpcenter/ru/dev/android/debug-panel — open with
  `YandexAds.showDebugPanel(context)`; first report action arms local log collection,
  reproduce the fault, reopen the panel, then save locally.
* https://ads.yandex.com/helpcenter/ru/dev/android/changelog-android — 8.8.0
  added request history; 8.8.1 adds resolved application request parameters and
  SDK-managed one-time configuration-rejection retry.
* https://ads.yandex.com/helpcenter/en/dev/android/interstitial — do not
  immediately retry a failed load.
* Official sample pinned at 9585376c339dfe0849082b663e94389758c28ee2:
  `YandexMobileAdsExample/app/src/main/java/com/yandex/ads/sample/navigation/NavigationItem.kt`
  calls the public panel API; `adunits/InterstitialAdActivity.kt` accesses code
  and description on AdRequestError; `pageobjects/DebugPanelScreen.kt`
  documents English headings but NOT the report button's runtime accessible selector.
  No sample network list or production IDs are copied into this diagnostic.

## Status before separate approval
Source review only; no compilation, emulator, ad request, report creation, publishing,
or CI dispatch performed. Branch is ignored by broad CI, and no new push-triggered
diagnostic workflow exists. Existing Code104 comparator workflow targets a different
branch. Existing game sources and release/configuration credentials and flags unchanged.
The vendor's new request history/report UI must actually be observed; unknown controls
are not safe to automate. A disposable interactive emulator is required for full panel
report collection; GitHub Actions alone does not provide this human observation.

## Future explicitly approved local run
1. Use a **fresh, isolated stock API35 AVD** (720 x 1392, density 320), not a
   developer's daily personal device or a production game session. No real account,
   analytics key, identifier, production ad unit or third-party mediation. Keep SDK
   8.8.1 pinned and verify dependency resolution, signature, package
   com.danilah.qa.sdkprobe.v881 and SHA of the APK installed on the AVD. Build only
   `tools/qa/sdk-pair-sample` sdk881Debug using the existing Gradle wrapper;
   never build the game on this branch.
2. Launch once, wait for `sdk_initialized sdk=8.8.1`. Confirm no request has occurred.
   Open the SDK Debug Panel using the sample's explicitly labelled button.
   Visually verify Application ID/version/API and SDK Integration Status. Read
   privacy booleans only if necessary; no IDs, consent string, raw screenshot,
   request parameters or production blocks to be copied. SDK integrated success
   is not an ad-load or privacy-policy proof.
3. In the actual provider UI, only when visibly certain, arm the report's **local**
   log collection per documentation, then return to the sample normally. Do not
   select any ad block or network inside the panel. If collection/return cannot be
   observed, stop as PANEL_PRECONDITION_UNCONFIRMED (no load). Do not infer unknown
   menu labels, tap unknown icons or export a report externally.
4. Check the explicit local-collection confirmation in this sample and press
   "Load one demo interstitial (no show)" once. Guard is persisted before the SDK
   call; do not reset it, reinstall, retry or repeat. SDK may internally retry a
   configuration rejection as documented; distinguish this from app request count.
   Record result, timestamps, numeric code and only predefined description class,
   and Android network validated/not/absent/unknown (not address or traffic contents).
5. On actual load_error OR loaded, reopen the panel. Inspect the matching single
   demo request's history row. Do not touch working/production blocks.
   If possible by observed UI, save the report **locally inside the disposable AVD**.
   Do not share/send/upload it; raw vendor report may contain IDs or request
   parameters, so never attach it to CI/Library/chat/repository. Do not select an
   external share target. If only sharing is available, abort report export.
   Review only the matching test request where feasible, retain a manually
   redacted fixed summary (time, SDK, demo ID, error category and code, request
   outcome, integration status; no device IDs/tokens/raw URL or payload).
   No raw screenshots of vendor panels or identifiers; omit fields that cannot
   be safely isolated. A missing UI/report is not a failed SDK load. Discard the
   disposable environment after authorized evidence collection.
6. From the same authorized emulator before ending its sample process, run
   `python3 tools/qa/sdk881-debug-panel-readable.py` for a stdout-only safe JSON.
   It reads exact package PID with SDK/app log tags, only emits fixed allowed
   event tokens, numeric timestamps/codes and integration status; it never stores
   raw log bytes or interacts with the panel, makes requests, or uploads anything.
   Expect one application-side `one_demo_request` event and one terminal load
   callback (not multiple); if telemetry is incomplete, don't infer success.

## Decision gates
* SDK init, focus return and explicit UI collection confirmation must be recorded
  before loading. Network validated is OS evidence, not proof the ad endpoint works.
* `demo_load_error code=N description_class=...` means a load failure only.
  Description class is a fixed text-derived symptom, not an authoritative numeric-code mapping.
* `demo_loaded_no_show` proves only receipt of an ad object. **No show/dismiss,
  impression, click, reward, or revenue test exists on this branch**. No show
  call or automatic preload path exists in the diagnostic Activity.
* Integration status or debug report may give an attributable cause; if missing
  or unclassified, report uncertainty and stop. No production source fix without
  actual causal evidence and owner approval.
* No automatic re-request after failure. No production flag change, build,
  publish, or provider support contact.
