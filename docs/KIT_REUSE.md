# Kit selection

Runtime remains pinned to `a9325265e87583a4872cf6a158e1e881a0d7508e`. The #261 API and recipe comparison used kit `a994dc7910fd50f198f892e64a8203b764a921c1` and Seeds `204145f`. The pinned layout handles native/CSS projection including safe-area inverse. Later layout support for bottom-aligned placements does not change Solitaire's fixed, measured slot. The startup surface already exports `StartupTimeline`, `StartupResourceDiagnostics` and `copyOrExposeText`. No runtime pin or install cache update is required.

| Mechanism | Decision | Boundary |
|---|---|---|
| GameplayActivityCoordinator, visibility blocker | Use | Aggregate modal/native-background/visibility; no premature resume |
| OneShotPlayer | Use | Bounded original synthesized feedback; phone tuning pending |
| Render density, text sharpness, destroyRenderer | Use | Bounded rendering and deterministic shutdown |
| Touch activation | Use for helper dock | No pointerdown action after a card drag |
| Native banner geometry / DurableReceiptQueue | Integrated | Consumer SDK bridge, safe slot and atomic game grant before native ack |
| ActionInterstitialGate | Not used | Its request-counting semantics do not implement the specified durable new-win/fullscreen cadence; consumer policy is tested separately |
| JsonStorageRepository | Integrated | One authoritative async SaveStore for commands, settings, receipts and cooldown; native AtomicFile adapter |
| RevisionSnapshotQueue | Not needed | Accepted moves/economy must persist before publication; no independent snapshot writer may overwrite a receipt |
| Startup diagnostics and initial action visibility | Adopted | First visible painted frame, resource timing, real hit testing before automation scroll |
| Yandex bootstrap, SDK, cloud, Metrica web adapter | Not applicable | RuStore native app, no fictitious web portal |
| Planar depth, noise texture, polyline markers | Not needed | No speculative subsystem without product use |

Native lifecycle follows the audited Arrows baseline in the shared workspace; domain and game presentation are original to this repository. Ads, analytics, feedback and storage now have consumer-owned native integrations. Browser mock success is never treated as device evidence. See [native services](platform/NATIVE_SERVICES.md).

# №261 decisions

- **ALREADY_PRESENT** · Single-writer save and uncertain-commit recovery, native shown/earned/paid paths, WebView geometry, focus, OneShotPlayer and renderer lifecycle.
- **REQUIRED_ADOPTION** · Seeds dual preload/ready/refill, retained banner geometry, bounded optional recovery, durable milestone queue, haptics epochs, RuStore Review, opt-in Daily reminders and native startup diagnostics.
- **EQUIVALENT_KEEP** · Coffee lease, transition cadence, content/archive IDs, wallet, Daily calendar, tutorial and retained reward ownership.
- **ROADMAP_WITH_REASON** · Commerce/IAP, portfolio cross-promotion and broader progression remain on the roadmap with their own product and provider approval gates.
- **EXTERNAL_ACCEPTANCE_PENDING** · Physical ad and haptic behavior, published RuStore form, AppMetrica dashboard/revenue, and #233 signing and store listing.
- **NOT_APPLICABLE** · Yandex Games web bootstrap, web cloud and web analytics.

[K00–K08 delivery and evidence](qa/issue261/DELIVERY.md).
