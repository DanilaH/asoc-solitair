# №261 · Game-kit → Solitaire

База продукта b4ecac9292197c0044dcf518cf8ae2d78f9387d0, 0.22.1/65. Ветка включает QA-исправления ac4fb96. Донор Seeds 204145f, баннер PR35 head 6ca28961. Проверенный срез документации kit a994dc7910fd50f198f892e64a8203b764a921c1. Runtime pin a9325265 сохранён: нужные placement, activity, receipt и startup API уже входят в него. Добавленный в актуальном kit режим выравнивания по нижнему краю здесь не требуется: сам слот задаёт геометрию, а измерение компенсирует native safe area.

| Код | Решение | Донор → kit → потребитель |
| --- | --- | --- |
| K00 | EQUIVALENT_KEEP | SaveStore, AtomicFile, immutable Deal/Undo, GameplayActivityCoordinator, DurableReceiptQueue, native insets, OneShotPlayer и отрисовка сохраняют свою ответственность. |
| K01 | REQUIRED_ADOPTION | Seeds `preloadAds/showOnMain/finish` → Ads and Lifecycle / Native Banner Placement → существующий SolitaireAdsPlugin и NativeBanner. Coffee lease, cadence, identity и journal сохраняются. Политика видимости Q10 применяется независимо от внутренних окон. |
| K02 | REQUIRED_ADOPTION | Seeds readiness / kit Foreground Transition → существующие bridge flights и подтверждение foreground, без второго владельца fullscreen. |
| K03 | REQUIRED_ADOPTION | Seeds `CommittedAnalytics` → kit Committed Analytics → существующий подтверждённый снимок SaveStore и отдельный native ILRD. |
| K04 | REQUIRED_ADOPTION | Seeds `configure/pulse` → kit Haptics → существующие профили Solitaire и отдельный audio focus. |
| K05 | REQUIRED_ADOPTION | Seeds `prepareReview/launchReview` → kit In-app Review → нативный RuStore adapter. Store-authorized review остаётся внешней приёмкой #233. |
| K06 | REQUIRED_ADOPTION | SeedsDailyReminder → kit Local Reminders → текущий Daily и локальные opt-in настройки. |
| K07 | REQUIRED_ADOPTION | StartupTimeline, ResourceDiagnostics, copyOrExposeText и critical-actions-check → существующая загрузка и цельные UI-проверки. |
| K08 | EXTERNAL_ACCEPTANCE_PENDING | Android Release Acceptance → сохранение текущего RC канала, проверка обновления, подписи и actual SDK. |

Yandex Games, web cloud/account — NOT_APPLICABLE для Android-host. IAP, расширение кампании и исходные метасистемы — ROADMAP_WITH_REASON, вне технического пакета. Реестр 115/38/15/9 сохраняет исходные решения.

## Реализация и открытые проверки

| Код | Реализация | Доказательства |
| --- | --- | --- |
| K00 | Действующий pin сохранён, решения привязаны к фактическим API. AGENTS, README, реестр и комплект приёмки обновлены. | Локальный реестр 115/115 без исключений. Исторические идентификаторы и данные нормативной игры не менялись. |
| K01 | Два независимых preload/ready/refill в существующем SDK, единая точка показа, баннер L2+ вне внутренних панелей, точные Deal ID до 160 символов, диагностический экспорт на тестовом SDK. | Локальный браузерный мост фиксирует ноль лишних переустановок на Home/игре/уроке и настройки без пересечения со слотом. Actual native шаги clean L1–8, Coffee и offline вынесены в регрессию кандидата. Причина на физическом устройстве остаётся неизвестной. |
| K02 | Ответ из JS с ограниченным временем ожидания, сохранение занятого слота RPC до его завершения, защита от устаревшей навигации и безопасный монотонный clock для timed rights. | Vitest покрывает зависшие и поздние ответы, независимый фон, восстановление и повторные native журналы. |
| K03 | Подтверждённые milestone-события пишутся вместе с игровым состоянием. Отправка после сохранения, ответ AppMetrica, dedup по ID, ограничение очереди и реклама с причинами. Native ILRD остаётся отдельным. | Vitest проверяет отказ записи, повтор с тем же ID и overflow. Приёмка реального AppMetrica ключа и доставки в dashboard — #233. |
| K04 | Перед pulse нужен подтверждённый configure epoch, pause инвалидирует epoch, высокоприоритетный сигнал сохраняется при приземлении монет. Audio focus независимо проверяет поколение. | Unit и Android compile. Субъективная вибрация и системные прерывания на конкретном телефоне остаются открыты. |
| K05 | RuStore Review 10.5.2, подготовка с TTL, запись разрешения на запуск в SaveStore, простой безопасный исход при неподдерживаемом канале. | Официальный Maven и Java API подтверждены, нативная компиляция прошла. Отображение store-authorized формы — #233. |
| K06 | Напоминания выключены по умолчанию. После явного согласия одно в день, 19:00 по умолчанию и редактируемое время. Текущий Daily открывается через обычный переход с сохранением кампании. | Проверены параметры и нативная компиляция. Доставку inexact alarm и открытие из уведомления требуется наблюдать на Android. |
| K07 | Профиль первого кадра и ресурсов, размеры backing store, проверка клика до прокрутки с фактическим тапом. Исходные настройки AA и художественные файлы сохранены. | Локальный аудит 171 изображения и лицензии Nunito. Проверка 320×480, 360×640, 393×851 подтверждает границу баннера и доступность критической кнопки настроек. |
| K08 | Code66, RC-конфигурация L1 с прежним приложением и подписанным предком code65. Проверка обновления сохраняет активную/отложенную партию, Undo, права и завершает доставку одного старого pending receipt. | Для выпуска нужен подписанный результат exact-head CI, проверка SHA и сертификата на полученном APK. |

Внутренние браузерные тесты рекламы используют управляемый мост. Доказательства загрузки и показа SDK нужно брать из Android-логов с точным APK. APK RC не используется для проверки боевых рекламных идентификаторов или опубликованной карточки RuStore. Для диагностической копии на телефоне воспользуйтесь «Настройки → Диагностика рекламы». Системный путь при необходимости: `adb logcat -v threadtime SolitaireAds:D Ads:D Capacitor:D '*:S'`.
