# Реальная модель — Actual Model Banner for BB

Показывает предупреждение над полем ввода в треде `bb-harness`, когда фактически
отвечает модель из автопереброса, а не выбранная в треде. Ничего не меняет: только
читает и предупреждает.

## Что делает

- Настройка `enabled` (boolean, по умолчанию `true`) — выключает баннер, сохраняя
  остальные данные.
- Серверный RPC-метод `actualModel.get` (`{ threadId, selectedModel? }`):
  - через `bb.sdk.threads.get` проверяет провайдера (`providerId === "bb-harness"`);
  - через `bb.sdk.threads.events.list` берёт последнее событие `thread/identity`
    и строго проверяет `providerThreadId` вида `pi-conversation:<целое число>`;
  - выбранную модель берёт из подсказки компоновщика, иначе из
    `bb.sdk.threads.defaultExecutionOptions` (закреплённый выбор → прошлый ход →
    умолчание проекта);
  - в строго read-only режиме (`node:sqlite` `DatabaseSync(path, { readOnly: true })`)
    ищет `harness.sqlite` в `BB_DATA_DIR/plugins/ai-harness-provider/files/` и
    `BB_DATA_DIR/plugins/bb--harness/files/` (в этом порядке приоритета; если в
    первом файле нет нужного `conversationId` или он пуст/нечитаем, пробует
    следующий), читает таблицу `entries` по `conversation_id`, берёт последнее
    сообщение ассистента (`role: "assistant"`) с `stopReason`, отличным от
    `aborted` и `error`, и возвращает `provider`, `model`, `id`, `timestamp`;
  - при отсутствии файла, ошибке чтения, невалидном ID, другом провайдере или
    ином несоответствии возвращает неактивный ответ без падения и без записи.
- Клиентская часть регистрирует официальный слот баннера над полем ввода
  (`app.composer.customize` с `scopes: ["thread"]` и `banners` с `chrome: "bare"`).
  Плашка показывается только при `enabled !== false`, провайдере `bb-harness`,
  известной фактической модели и отличии от выбранной. Текст:
  `Переброс модели · выбрана Astra → отвечает Hydrogen`.
- Кнопка `×` скрывает плашку для текущей пары `(threadId, фактическая модель)` до
  следующей смены фактической модели. При возврате к выбранной модели плашка
  исчезает автоматически.
- Обновление: при открытии/смене треда, смене статуса хода и опросом раз в 4 с,
  только пока тред активен; в простое опроса нет.

## Короткие имена моделей

| ID | Подпись |
| --- | --- |
| `openai-codex/gpt-6.3-astra` | Astra |
| `openai-codex/gpt-6.2-sol` | Sol |
| `openai-codex/gpt-6.2-astra` | Astra 6.2 |
| `google-ai-ultra/gemini-4-hydrogen` | Hydrogen |
| `google-ai-ultra/gemini-4-neon` | Neon |
| `bb-opencode-go-pool/opencode-go/deepseek-v4.1-flash` | DeepSeek |
| `bb-refuseless/deepseek-v4.1-flash-abliterated` | deepseek abl |
| `bb-refuseless/kimi-k3.1-pro-abliterated` | kimi abl |

Для прочих ID берётся последний сегмент пути.

## Офлайн-сборка и проверки

Из этого каталога:

```bash
python3 -B build.py          # сборочный bwrap без сети, артефакты в dist/ и SHA256SUMS
sha256sum -c SHA256SUMS
```

`build.py` использует закреплённый сборочный набор BB 0.52.0 в
`release/mcp-052-staged` и кэш `node_modules` из `runtime/home/bb-plugins/i18n-v0.12.3`.
Типы тестового кэша — 0.6.216 (штатная сборка — 0.6.255).

Для `tsc --noEmit` и `vitest run` скопируйте `*.ts`, `*.tsx`, `app.css`,
`package.json`, `tsconfig.json` и `vitest.config.ts` во временный каталог под
`/tmp/opencode`, слинкуйте туда `node_modules` из кэша (кроме `.vite*`/`.cache`).
Исполняемый файл esbuild в кэше не помечен на запуск: скопируйте
`@esbuild/linux-x64/bin/esbuild` с режимом `0700` и задайте
`ESBUILD_BINARY_PATH` на эту копию.

## Установка и откат

Плагин ничего не пишет в `bb.db` и `harness.sqlite` и не меняет код BB. Установка,
выпуск и перезапуск живого BB выполняются корнем отдельно:

```bash
bb plugin install path:/path/to/actual-model-banner --yes
```

Откат — `bb plugin disable actual-model-banner` или
`bb plugin remove actual-model-banner` (удаляет только настройку `enabled`).
