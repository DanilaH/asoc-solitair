# Повтор Android-проверки на подписанном RC

Сначала проверьте скрипты записи локально. Для команды достаточно Node из `.nvmrc`.

```bash
node --check tools/qa/issue261-native-opening.mjs
node --check tools/qa/pf253-android-webview.mjs
node --test tests/infrastructure/signed-android-retry.test.mjs tests/infrastructure/pf253-native-controls.test.mjs
```

В Actions откройте **Retry signed Android scenario**, выберите сценарий и укажите `build_run` и `apk_sha256`. Используйте SHA-256 файла `app-debug.apk` из артефакта `android-builds-rc255-v1`. Для `upgrade` укажите также `baseline_run` и `baseline_sha256`. Нужные артефакты должны быть доступны в исходных прогонах. Подготовка проверит хэш, сертификат подписи и манифест RC до старта эмулятора.

| Сценарий | Проверка |
| --- | --- |
| `window` | Старт с L1, Android-навигация, ввод, insets и измерения Home |
| `opening` | Обычное прохождение с L1 до проверки переходной рекламы и награды |
| `rewarded` | Первая доступная награда за победу, выход из SDK, следующая загрузка и сохранение награды после перезапуска |
| `sdk` | Баннер, Coffee Break и rewarded из штатного тестового сохранения |
| `offline` | Отказ SDK без сети, сохранение кошелька и прав, восстановление после возврата сети |
| `upgrade` | Обновление с предыдущего подписанного APK с сохранением прогресса, Undo и наград |

До появления workflow в основной ветке используйте push ветки `qa/android-retry/<scenario>/<build-run>/<apk-sha256>` с коммитом инструментов проверки. Для `upgrade` добавьте `/<baseline-run>/<baseline-sha256>`. Push этой ветки запускает только выбранный сценарий. Общая приёмка по PR или обычной ветке запускается по прежним правилам.

Если в артефакте подписанной сборки отсутствует `issue261-opening.js`, укажите `opening_route_run` или используйте ветку `qa/android-retry/<opening-or-rewarded>/<build-run>/<route-run>/<apk-sha256>`. Скрипт сверит ревизию, код версии, пакет, режим SDK и политику выдачи в манифесте артефакта маршрута с подписанным APK перед запуском эмулятора.

Артефакт `signed-android-replay-<scenario>` содержит `replay.json` с SHA-256, сертификатом и ревизией установленного APK, а также логи и материалы выбранного сценария. Успешный повтор подтверждает этот сценарий для указанного APK.
