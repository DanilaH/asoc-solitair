# №267 · база разработки и приёмка

4 декабря 2026 владелец разрешил начать F00–F08 от подписанного code84 и перенести оставшиеся нативные проверки в приёмку следующего RC. Статусы №235, №266 и сценариев Android остаются открытыми. Выпуск принадлежит №233.

## F00 · исходная сборка

| Поле | Значение |
| --- | --- |
| Product SHA | `8f18e4b3b6cae708e076e4c81bd24199cb65b784`. Включает `cd8e45665c09e6a77a15ed9555bd98bf892ecdda` из PR №265 и runtime №266. |
| APK | 0.22.4 / code84, `com.danilah.asocsolitair.debug.rc`, demo Yandex SDK. |
| SHA-256 APK | `b9935b416d4cfac98b07bfc4d1d66f98169941d04876072415eba33b1efda056`. Сверен по скачанному APK. |
| SHA-256 сертификата | `0335b87262e17f94803da322f0b8a0ca6ad04101246d0e701f3fc7d358a8b64e` по артефакту CI. |
| Профиль и банк | `c8-release-v1` / `rc255-v1` / `campaign-core-stage1-v1` / `hitapps-r4-bank-v1`. L1–200, 400 Daily. Допуск банка `cc46d73a2a50900b2674a9a309d96523a40fdc826fb5400d130d7c63a0294d32`. |
| Runtime mini-games-kit | `a9325265e87583a4872cf6a158e1e881a0d7508e`. |

[Предварительная сверка F00](https://chatgpt.com/library?file_id=libfile_fde3_f-60aa0abb8fec8191be13ea11113be1bb_2841ca9da26c8191b7a266fa9b41a810&account_id=personal) · [Ancestry](https://github.com/DanilaH/asoc-solitair/compare/cd8e45665c09e6a77a15ed9555bd98bf892ecdda...8f18e4b3b6cae708e076e4c81bd24199cb65b784) · [APK, подпись и манифест](https://github.com/DanilaH/asoc-solitair/actions/runs/47310230414/artifacts/15828641995) · [CI code84](https://github.com/DanilaH/asoc-solitair/actions/runs/47310230414)

## Проверки следующего RC

- №235. Повторы code83 прошли для обычного профиля и Azur A/B. Физическая приёмка остаётся отдельной. [PR №265](https://github.com/DanilaH/asoc-solitair/pull/265)
- №266. Реальное касание записало открытие «Пути сокровищ» в SaveStore. Завершение эмулятора оставило открытыми нативную выдачу за видео и уведомления. Проверить на точном подписанном кандидате следующего RC и отдельно зафиксировать результаты или блокер. [Отчёт code84](https://github.com/DanilaH/asoc-solitair/blob/f4e28baf3b5cef9457fadf4efc99aa026f47899b/docs/qa/issue266/DELIVERY_2026-12-04.md)
- №267. Вести один F00–F08 пакет. Адресные CI-проверки перед полным прогоном на стабилизированном кандидате. Нужны обновление с code84, миграция активной и отложенной партии, Undo, начисленные права и неизменность прежних квитанций. IAP и боевые объявления выключены.
