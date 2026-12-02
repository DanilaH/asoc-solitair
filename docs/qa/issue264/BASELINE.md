# Existing analytics on code73

Baseline product revision `062e5bf`. The same SaveStore snapshot carries eight committed event types. Navigation, ad callbacks and session observations use the optional best-effort native adapter. AppMetrica SDK auto-tracks Android activity sessions separately. RevenueDelivery is the independent, native live ILRD path.

| Existing event | Producer and existing payload | Boundary | A00–A08 delta |
| --- | --- | --- | --- |
| session_start, session_end, level_resume | Browser lifecycle in main.ts. Shared attempt, deal, mode, rules/content/balance, movesLeft, activeMs | Startup, dispose and restored playing attempt respectively | Correlated process session, foreground/background and exact presentation |
| level_start, daily_start | Ordinary accepted transfer/draw/recycle. Daily adds dayId | Same SaveStore snapshot | Canonical deal context |
| level_win, level_fail | First terminal state marked by command. Both share one event ID | Same snapshot | Distinct terminal transitions, counters, continuation and replay |
| level_restart, move_rejected | Command/retry and invalid-input feedback. Rejection reason comes from UI | Best-effort | Committed retry and bounded rejection plus per-attempt totals |
| helper_used, helper_purchase | Undo, Joker, consumed Hint, ordinary shop, slot and Continue coin purchases | Same snapshot | Cover active offers, rights and applications |
| reward_granted, daily_completion | Victory/meta, immediate core streak and committed ad fulfillment. Grant amount and reason. Daily adds dayId | Mixed after accepted write and in the journal | Ledger split by concrete resource and source |
| ad_event, ad_funnel | Ads adapter callbacks and JS opportunities. Kind, phase, placement, reason and opportunity. Some transition denials only go to diagnostics | Best-effort | Visible/clicked offers, actual notice and committed receipts; canonical context |
| ad_impression_revenue | Native SolitaireAdsPlugin → RevenueDelivery. Delivery ID, format/placement, currency/micros, provider/build/mode/policy | Native live impression and provider amount only | Retain |
| runtime_error | Declared shared context, operation, reason | No producer | Bounded failure events |
| azur_victory_qa | AZUR win probe with policy, provenance and award breakdown | Isolated QA profile | Retain |

RC code73 uses demo Yandex ads. AppMetrica needs a separate debug key. Successful native report is local SDK enqueue. The game-kit Committed Analytics recipe requires exact persisted snapshots and acknowledged cleanup under the same writer.
