# Каталог событий AppMetrica

Контракт живёт в `src/platform/analytics-contract.json`. Примеры ниже показывают форму параметров. Фактические записи выдаёт Android-приёмка.

## Общий контекст schema 2

| Поля | Смысл |
| --- | --- |
| schema, sessionId | Версия 2 и идентификатор процесса, созданный при старте. |
| mode, attemptId, dealId | campaign или daily, локальная попытка и каноническая раздача. |
| level, dayId | Числовой номер кампании из Deal. Для Daily передаётся дата, поле level отсутствует. |
| rulesVersion, contentVersion, balanceVersion, issuancePolicy | Реальные версии доски, выдачи и экономики. Поле issuancePolicy добавляется, если политика известна. Для поздней квитанции поля неизвестной попытки опускаются. |
| movesLeft, activeMs, difficulty | Остаток ходов, активное игровое время в миллисекундах без фона и окон, normal / hard / superhard. Значение movesLeft -1 означает отсутствие лимита. |
| channel, build, eventId | Android добавляет qa / rc / live, versionName+versionCode и стабильный ID сохранённого события. |

Общий пример для кампании

```json
{"schema":2,"mode":"campaign","attemptId":"attempt-1","dealId":"campaign-example-001","rulesVersion":4,"contentVersion":8,"balanceVersion":4,"movesLeft":13,"activeMs":2300,"sessionId":"session-1","level":1,"issuancePolicy":"rc255-v1","difficulty":"normal"}
```

## Каталог

Все события schema 2 используют общий контекст. Знак `?` означает опциональное поле. Проверяемые типы, закрытые перечисления и обязательность полей задаёт JSON-контракт. Для полей типа `token` значения из источников перечислены после таблицы.

| Событие | Источник | Граница и частота | Дополнительные параметры | Пример дополнительных параметров |
| --- | --- | --- | --- | --- |
| `session_start` | main.ts start | process start, one per observed process session | — | `{}` |
| `session_end` | main.ts dispose | observed cleanup, zero or one per session | — | `{}` |
| `session_foreground` | main.ts activity block reasons | actual foreground after background, one per transition | — | `{}` |
| `session_background` | main.ts activity block reasons | Android background or WebView hidden, one per transition | — | `{}` |
| `level_start` | main.ts execute | first accepted ordinary action persisted, one per attempt | — | `{}` |
| `level_resume` | main.ts recordPresented | restored or reopened playing board, one per observed re-entry | — | `{}` |
| `level_presented` | main.ts recordPresented | Phaser POST_RENDER, playing surface visible, once per visible attempt in the process | — | `{}` |
| `daily_start` | main.ts execute | first accepted action on a Daily, one per attempt | — | `{}` |
| `daily_completion` | main.ts execute | real paid Daily completion, one per eligible date | — | `{}` |
| `level_win` | main.ts execute | terminal win staged in SaveStore, one per accepted win transition | `initialBudget`?, `transfers`, `draws`, `recycles`, `rejected`, `helpers`, `continues`, `restarts`, `partial`, `reason`, `firstWin`? | `{"initialBudget":14,"transfers":12,"draws":2,"recycles":0,"rejected":0,"helpers":0,"continues":0,"restarts":0,"partial":false,"reason":"first_win","firstWin":true}` |
| `level_fail` | main.ts execute | terminal exhaustion staged in SaveStore, one per accepted failure transition | `initialBudget`?, `transfers`, `draws`, `recycles`, `rejected`, `helpers`, `continues`, `restarts`, `partial`, `reason`, `firstWin`? | `{"initialBudget":14,"transfers":12,"draws":2,"recycles":0,"rejected":0,"helpers":0,"continues":0,"restarts":0,"partial":false,"reason":"exhaustion"}` |
| `level_exit` | main.ts goHome / recordProductTransaction | observed Home or committed change of attempt/mode, one per explicit exit | `initialBudget`?, `transfers`, `draws`, `recycles`, `rejected`, `helpers`, `continues`, `restarts`, `partial`, `reason`, `firstWin`? | `{"initialBudget":14,"transfers":12,"draws":2,"recycles":0,"rejected":0,"helpers":0,"continues":0,"restarts":0,"partial":false,"reason":"home","firstWin":true}` |
| `level_restart` | main.ts recordProductTransaction | commit of restart or redeal, one per new attempt | `initialBudget`?, `transfers`, `draws`, `recycles`, `rejected`, `helpers`, `continues`, `restarts`, `partial`, `reason`, `firstWin`? | `{"initialBudget":14,"transfers":12,"draws":2,"recycles":0,"rejected":0,"helpers":0,"continues":0,"restarts":0,"partial":false,"reason":"retry"}` |
| `level_continue` | main.ts recordProductTransaction | exhausted to playing by applied Continue, one per successful Continue | `initialBudget`?, `transfers`, `draws`, `recycles`, `rejected`, `helpers`, `continues`, `restarts`, `partial`, `reason`, `firstWin`? | `{"initialBudget":14,"transfers":12,"draws":2,"recycles":0,"rejected":0,"helpers":0,"continues":0,"restarts":0,"partial":false,"reason":"continue"}` |
| `move_rejected` | main.ts execute | observed rejection with bounded reason, one per reported rejection | `reason` | `{"reason":"invalid"}` |
| `no_useful_moves` | main.ts renderDeadEnd | existing board solver diagnosis and recovery, once per detected/cleared interval | `initialBudget`?, `transfers`, `draws`, `recycles`, `rejected`, `helpers`, `continues`, `restarts`, `partial`, `phase` | `{"initialBudget":14,"transfers":12,"draws":2,"recycles":0,"rejected":0,"helpers":0,"continues":0,"restarts":0,"partial":false,"phase":"detected"}` |
| `helper_used` | main.ts useHelper / execute / ads.commit | successful effect, consumed rights or actual free application, one per applied helper | `helper`, `method`? | `{"helper":"hint","method":"earned"}` |
| `helper_purchase` | main.ts buying callbacks / useHelper | committed coin debit, one per purchase | `helper`, `cost` | `{"helper":"hint","cost":40}` |
| `reward_granted` | main.ts recordCommandEconomy / ads.commit | committed grant, per confirmed grant | `reason`, `amount` | `{"reason":"win","amount":50}` |
| `ad_event` | main.ts onEvent / scheduleAdBreak | adapter callback or policy signal, per callback or changed policy state | `format`, `phase`, `placement` | `{"format":"banner","phase":"impression","placement":"campaign-banner"}` |
| `ad_funnel` | main.ts trackAdFunnel / tracePause / ads.commit | adapter/SDK observation, committed grant is separate, per opportunity and stage | `format`, `phase`, `placement`, `reason`, `opportunity`, `sdkMode`, `elapsedMs`?, `receiptId`?, `transactionId`?, `targetLevel`? | `{"format":"rewarded","phase":"grant","placement":"win-triple","reason":"receipt_committed","opportunity":"op-1","sdkMode":"test","receiptId":"native-receipt-1","transactionId":"native-receipt-1"}` |
| `ad_offer` | main.ts observeOffer / offerClick / showTrackedAd | visible CTA, trusted tap, readiness or accepted product request, per offer/stage | `placement`, `phase`, `opportunity`, `availability`, `reward`?, `amount`? | `{"placement":"win-triple","phase":"shown","opportunity":"op-1","availability":"ready","reward":"coins","amount":50}` |
| `tutorial_step` | main.ts observeTutorial / recordProductTransaction / dismissRule | actually visible instruction, new learning marker or real dismissal, once per visible marker per attempt, once per committed learning transition | `phase`, `lessonId`, `accepted`, `rejected` | `{"phase":"shown","lessonId":"learn:category","accepted":1,"rejected":0}` |
| `feature_unlocked` | main.ts recordProductTransaction | existing progression threshold changed, one per feature unlock | `feature`, `threshold` | `{"feature":"bonus","threshold":1}` |
| `deal_issued` | main.ts initialIssuance / recordProductTransaction | new issued deal saved under new attempt, one per issued attempt | `reason`, `baseId`?, `variant`, `source`?, `baseBudget`?, `effectiveBudget`?, `adaptation`?, `attemptIndex`? | `{"reason":"first","baseId":"campaign-example-001","variant":"campaign-example-001","source":"authored","baseBudget":15,"effectiveBudget":14,"adaptation":"budget_adjusted","attemptIndex":1}` |
| `resource_changed` | main.ts recordProductTransaction / ads.commit | before and after the same committed transaction, one per affected resource/source, can be several per transaction | `resource`, `source`, `method`, `delta`, `balanceBefore`, `balanceAfter`, `transactionId`, `periodId`? | `{"resource":"coins","source":"win","method":"earned","delta":50,"balanceBefore":100,"balanceAfter":150,"transactionId":"attempt-1:42","periodId":"2026-11-30"}` |
| `combo_stage` | main.ts recordCommandEconomy / execute | committed streak stage, reset or resolution, per transition | `phase`, `stage`, `count`, `pending`, `amount`? | `{"phase":"reached","stage":0,"count":4,"pending":2,"amount":50}` |
| `meta_event` | product-analytics.ts metaTransitions / main.ts observe surfaces | new claim/progress marker or actual panel open, per actual transition/visit | `feature`, `action`, `itemId`, `transactionId`? | `{"feature":"daily_task","action":"completed","itemId":"2026-12-02:DrawCards","transactionId":"attempt-1:42"}` |
| `engagement_event` | main.ts reminder callbacks / platform/engagement.ts | saved choice, Android observation or actual review step, per observed transition | `feature`, `action`, `result`? | `{"feature":"reminder","action":"permission","result":"granted"}` |
| `runtime_error` | main.ts trackRuntime | known save, ads, review, lifecycle or analytics transport failure, best effort | `operation`, `reason` | `{"operation":"save","reason":"write_failed"}` |
| `ad_impression_revenue` | SolitaireAdsPlugin → RevenueDelivery | actual native live ILRD input; local SDK call, per delivery identifier | `schema`, `deliveryId`, `format`, `placement`, `micros`, `currency`, `provider`, `sdk`, `sdkMode`, `build`, `policy` | `{"schema":1,"deliveryId":"native-1","format":"rewarded","placement":"win-triple","micros":3500,"currency":"RUB","provider":"yandex-mobile-ads","sdk":"8.6.0","sdkMode":"live","build":"0.22.4","policy":"m1"}` |
| `azur_victory_qa` | main.ts AZUR_VICTORY_QA | legacy isolated preview, per observed QA win only | `schema`, `mode`, `attemptId`, `dealId`, `rulesVersion`, `contentVersion`, `balanceVersion`, `movesLeft`, `activeMs`, `policy`, `sourceBuild`, `provenance`, `difficulty`, `base`, `bonus`, `amount` | `{"schema":1,"mode":"campaign","attemptId":"qa-1","dealId":"qa-deal","rulesVersion":4,"contentVersion":8,"balanceVersion":4,"movesLeft":2,"activeMs":900,"policy":"qa","sourceBuild":"reference","provenance":"fixture","difficulty":0,"base":15,"bonus":2,"amount":17}` |

## Значения, которые передают источники

| Поле | Значения и источник |
| --- | --- |
| `resource_changed.resource` | `coins`, `hints`, `undos`, `jokers`, `lives`, `life_credits`, `continue_credits`, `foundation_credits`, `tableau_credits`, `definition`, `shuffle`, `chest_keys`, `random_joker_right`, `unlimited_right`, `medals`, `moves`. Для `medals` поле `periodId` содержит начало недели. `moves` используется при фактическом восстановлении ходов по рекламной квитанции. |
| `resource_changed.source`, `reward_granted.reason` | Источник списания или выдачи. Победные компоненты из `recordCommandEconomy` включают `win`, `remaining_moves`, `campaign_combo`, `core_streak` и `stock_refund`. Отдельные операции используют `wallet_free`, `daily_bonus`, `daily_task`, `weekly_milestone`, `weekly_chest`, `win_streak`, `monthly_track`, `life_loss`, `life_timer`, `life_refill`, `continue` или имя команды и помощника. Для выплаченной рекламной награды `source` равен placement, а `reward_granted.reason` имеет форму `rewarded_<placement>`. |
| `meta_event.feature` | `daily_bonus`, `daily_tasks`, `daily_task`, `weekly_milestone`, `weekly_chest`, `win_streak`, `win_cycle`, `campaign_milestone`, `daily_streak_milestone`, `campaign_win_cycle`, `monthly_track`, `picture`, `cosmetics`, `daily_level`. `itemId` берётся из маркера прогресса, призовой выдачи, даты, раунда, задачи, панели или настройки. |
| `engagement_event.action` при `reminder` | `prompt_shown`, `accepted`, `declined`, `permission`, `schedule`, `notification_open`. Для `permission` результат `granted`, `denied` или `unknown`. Для `schedule` результат `scheduled`, `already_scheduled`, `not_scheduled` или `failed`. |
| `engagement_event.action` при `review` | `eligible`, `requested`, `prepared`, `launch_requested`, `launch_result`, `foreground_return`, `failed`, `unsupported`. `result` передаёт ограниченные коды Android bridge из `SolitaireEngagementPlugin` или `prepare_pending`, `context_changed`, `review_error` из `platform/engagement.ts`. |
| `runtime_error.reason` | `write_failed`, `recovery_pending` для сохранений. `init_error`, `init_timeout`, `load_error`, `show_error` для рекламы. `review_error` для оценки. `state_subscription_failed`, `back_subscription_failed`, `state_read_failed` для lifecycle. `analytics_rpc_pending`, `analytics_rejected`, `analytics_error` для транспорта аналитики. |
| `ad_funnel.placement` | Добровольные предложения перечислены в `ad_offer`. Межстраничные переходы используют `menu`, `level-start`, `level-end`, `theme`, `continue` или `ads-break`. У баннера `campaign-banner`. Общая предварительная загрузка использует `shared-preload` или `unspecified`. |
| `ad_funnel.phase`, `ad_funnel.reason` | Код этапа и причина адаптера в `platform/ads.ts`, политики Coffee Break в `tracePause` или подтверждённой квитанции в `commitShown`/`commit`. `display_committed` → `native_journal`, `grant` → `receipt_committed`, `receipt_reconciled` → `no_effect`. Для исторической квитанции без исходного ID передаётся `unknown`. |
| `tutorial_step.lessonId`, `feature_unlocked.feature` | Стабильные маркеры `markTutorial`, `guidanceMarker`, `ruleIntroMarker` и реестр `unlockedBetween` из действующего обучения и прогрессии. Значения зависят от варианта игры и правила, которому обучает текущая раздача. |
| `deal_issued.adaptation`, `deal_issued.source` | `adaptation` берётся из `deal.adaptive.direction` или фиксирует `budget_adjusted` при известном отличии фактического бюджета. `source` берётся из сохранённого решения выдачи. |

Схема 1 остаётся в [машиночитаемом контракте](../../../src/platform/analytics-contract.json) со всеми 18 исходными типами и точными полями. [Исходный аудит](BASELINE.md) связывает их с производителями и границами записи.

## Правила анализа

- **FTUE и прохождение.** По `sessionId` и `attemptId` соединяйте session_start, level_presented, level_start, tutorial_step и результат. Home и фон оставляют право вернуться. Для fail → continue → win используйте все три перехода по попытке. Не выводите причину ухода из одного отсутствующего события.
- **Экономика.** Суммируйте `resource_changed.delta` по resource/source/method. Стабильный eventId исключает повтор строки при анализе выгрузки. transactionId группирует составную операцию. Подсчёт по `reward_granted` ведите отдельно. pending в combo_stage отражает ещё не выплаченные монеты.
- **Сложность.** Стройте срезы по canonical level или Daily и variant из deal_issued, issuancePolicy, difficulty, effectiveBudget и initialBudget. Сравнивайте долю побед, Continue, перезапуски и применение помощников. partial отмечает неполные счётчики старых попыток.
- **Реклама.** Группируйте показ предложения, тап, запрос, show, impression, dismiss, earned и grant по opportunity. Для выплаты объединяйте receiptId с transactionId в resource_changed. Preload и показ баннера учитывайте отдельно. display_committed подтверждает обработку нативной квитанции показа после восстановления. receipt_reconciled с причиной no_effect означает, что квитанция обработана без выплаты. Доход берите только из нативного ad_impression_revenue в live.
- **Удержание.** D1/D7/D30 берите из когорт AppMetrica. meta_event помогает анализировать открытие панелей и полученные награды. Запуск RuStore Review означает попытку, а не оценку.

## Коллекция №235

| Запись | Дополнение к schema 2 |
| --- | --- |
| `feature_unlocked` | `feature=collection`, `threshold=10`. Одно пересечение порога по подтверждённым победам. |
| `resource_changed` | Ресурс `puzzles`. `source=collection_first_clear` даёт +2, `collection_migration` с `method=legacy` отражает перенос, `collection_fragment` — подтверждённую стоимость части. `collection_picture` и `collection_album` отражают реальные `coins` и `hints`. |
| `meta_event` | `collection / album / picture / fragment / final`. Устойчивый `itemId` по каталогу рисунков, у фрагмента — рисунок и порядковый номер. `opened` только при реальном посещении, `started` при покупке первой части, `completed` при подтверждённом завершении, `claimed` при выдаче, `selected` при просмотре галереи. |
| `reward_granted` | `reason=collection_picture / collection_album`, `amount=100 / 200` для подтверждённых отдельных наград. При расчёте баланса используйте `resource_changed`. |

## Доставка и конфиденциальность

Схема сохранения и журнала остаётся 1. Сохранённые строки schema 1 проходят прежний контракт. Очередь schema 2 ограничена 192 строками, в первую очередь вытесняются дополнительные события. Счётчик dropped остаётся в журнале и диагностике. Нативная дедупликация хранит до 768 последних ID. Очистка подтверждённых ID проходит через SaveStore без смены игровой ревизии. Обрыв между SDK и фиксацией ID может повторить доставку. Принятие SDK подтверждает локальную постановку в очередь.

Тестовые APK используют только отдельный ключ `APPMETRICA_DEBUG_API_KEY`. В Android остаётся независимый нативный live-транспорт ILRD. Отчёт о приёмке различает проверенный Android payload, enqueue SDK и доставку в AppMetrica. Для публикации по №233 в декларации данных указать собственные события игры, локальные ID попыток/сессий, взаимодействие с рекламой и фактические награды. Политика приложения должна описывать цели аналитики, операторов и применимые сроки хранения. Диагностика Android lifecycle передаёт ограниченные коды отказа подписки на активность или Back, а также отказ чтения начального состояния. В продуктовые payload не входят содержимое карт, ключи, персональные данные, полные сохранения и тексты исключений.

KIT IMPACT · REUSE. Применён рецепт Committed Analytics существующего runtime pin.
