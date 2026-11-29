# Special-card materials · 29 November 2026

Owner approved the smooth digital padlock study in chat, then requested all special cards, completion/removal effects and quality recorded sounds. Base: `b8c1b59fa2c1a1df2593f6da91fae7137714b25a`, parent `feat/250-ui-ux-feel`. Candidate: 0.21.11/code62. This is presentation work; rules, content IDs, wallets, ads and save ownership are unchanged.

## Approved direction and implemented coverage

Clean digital 2D, restrained soft shading and crafted shapes; matte brass/plum/teal, no watercolor/grain, glare, excessive ornament or primitive clip-art. Freeze and gold treat the entire face; content remains real Phaser text/art above the skin. Generated masters and reproducible export records: [art manifest](../art/SPECIAL_CARDS_V1.json). Alpha holes and exterior are preserved; runtime resources total 166,912 bytes. Lossless generated masters are kept separately from the small runtime WebP files.

| Actual system | Material | Confirmed-transition feedback |
| --- | --- | --- |
| Frozen | Complete icy face and rim; layer medallion | Crack, six bounded edge fragments, old frost dissolves |
| Bound / scissors | Rope along both sides and across lower face; matching scissors | Rope separates into two falling halves, short cutting gesture |
| Puzzle halves | Complementary seam, upper/lower identity and actual cropped illustration | Seam closes; paired tabs meet; actual assembled card remains authoritative |
| Gold | Complete champagne/brass face, remaining-health mark | Small gold chips on actual activation/collection |
| Ordered | Restrained teal rim, side progression marks, actual rank | Existing committed placement/category settlement retained |
| Keys / locks | Matching brass/teal key and closed/open plum locks, actual count | Key travels to its typed lock, open shackle drops away; legacy column reveal retained |
| Magnet / hammer | Matching crafted icons and readable existing label | Short material impact on successful consumption |
| Manual / random Joker | Matching jester emblem | Existing Joker insertion/settlement retained; distinct rules and Undo are untouched |

`cardMaterialState` is a pure projection. Native Rules4 and historical modifiers are handled independently, including compound ice/bound/puzzle states and consumed keys. Native puzzle halves use their assembled card's own illustration where present. No dummy illustration replaces a word-only puzzle. A newly assembled native identity starts at its actual destination; snapshots of its physical halves meet there rather than the result flying in from a factory coordinate.

Effects are snapshots after durable commit, normally at visible contact. They have no hit areas or resource ownership, do not block the next move, and are cleared on Undo, resize/resync, screen change, scene restart and background cancellation. Reduced motion retains a brief stationary rim confirmation and actual state change. Sound remains independent from motion. A compound action chooses one leading material sound; key/unlock retain their original contact owner. Native draw/recycle changes also receive committed feedback, with an idempotent per-action presentation callback.

## Recorded audio

[Source, per-file hashes, offsets, layers and level measurements](../art/SPECIAL_AUDIO_V1.json); distributable attribution/license at `public/audio/LICENSE-specials.txt`. Kenney RPG Audio is CC0; ice is egomassive's CC0 edit of jwb4's recording. Eight small mono22050 PCM16 files total 110,604 bytes: two ice variants, cut/cloth, puzzle click, coins, booster impact, key and latch. Peak <= .48, onset and release fades, bounded material voice group. Buffers preload outside gestures; no decoder/network work on contact. Existing audio-focus, activity blocking, mute and voice limits remain in force.

## Verification and limits

- TypeScript and five pure projection/transition tests passed. The tests cover native compound state, exact prior state/Undo, consumed keys and native assembly art/cues.
- Ordinary eight-special UI250 touch scenario, four deck placements and real drag-to-victory passed locally; screenshots in `.recording/special-materials`, recording in `test-results/special-materials`. No pageerror or reported clipped controls. This is a browser observation, not phone performance evidence.
- Ordinary core regression: 138 tests passed in the correct release profile. Historical full unit suite uses its original default environment; the full suite must not be run with ordinary release env and then have incompatible historic contracts relabelled as regressions.
- Historical/default full unit suite: 622 passed, 97 intentionally skipped. Recorded-sound bounds and native projection tests are included. Local native Rules4 UI regression: six passed, two profile-specific skips. Both actual native cut/Undo/reload scenarios passed, including recorded WebAudio output when enabled and zero output with mute+reduced motion. A renderer-process crash during a concurrent heavy unit run did not reproduce in the isolated rerun; it is not classified as an engine defect.
- Representative real-input captures and GIF: [frozen](special-cards-v1/ice.png), [bound](special-cards-v1/bound.png), [puzzle](special-cards-v1/puzzle.png), [gold](special-cards-v1/gold.png), [recording](special-cards-v1/special-cards.gif). Browser capture, not a physical Android recording. GIF contains no audio.
- A first native-puzzle UI run exposed a legacy-only pair lookup after cropped art was enabled. Fixed by preserving the separate native assembly lifecycle; subsequent full eight-special scenario passed.
- Source parity statuses and all 115 source IDs /38 packets /15 commerce families /9 Unico candidates are retained. This change establishes neither original-runtime parity nor native SDK/device acceptance.
- Exact final CI, interruption tests, signed Android artifact and physical sound/feel acceptance are recorded in the delivery follow-up. Until that evidence exists, do not call this a fully accepted Android release.

KIT IMPACT: REUSE. Pinned OneShotPlayer, activity eligibility, scene text rendering and existing asset/export policy; no new exports or kit revision. The local pinned runtime was restored from the connected repository at the exact approved SHA, only under ignored node_modules. No private kit source is copied into this public consumer.
