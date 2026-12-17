# Справочник по конфигурации моделей

[English](../../en/model-selection/configuration.md)

## 1. Назначение

Справочник перечисляет все ключи трех конфигурационных файлов выбора моделей с типом, значением по умолчанию и
действием, файл кандидатов обнаружения моделей, блок `models` файла `bolt.md`, файлы замороженного назначения и записей
запуска, правила проверки, каждую команду `aidlc-models` с параметрами, выводом и кодами завершения, а также подключение
хуков. Понятия и порядок разрешения описаны в [Выбор моделей](guide.md).

## 2. Файлы

| Файл | Владелец | Схема | Содержимое |
|------|----------|-------|------------|
| `.specsmd/aidlc/model-catalog.yaml` | инструментарий (overlay-файл вендоренного потока) | `aidlc-models-catalog/v1` | Встроенные стадии и описания клиентов (раздел 4) |
| `memory-bank/model-selection.yaml` | проект | `aidlc-models/v1` | Правила проекта (раздел 5) |
| `memory-bank/model-selection.local.yaml` | разработчик, в git-ignore | `aidlc-models-local/v1` | Персональные настройки (раздел 6) |
| файл кандидатов, любой путь | разработчик | `aidlc-models-candidates/v1` | Подтвержденные кандидаты `discover` (раздел 7) |
| `memory-bank/bolts/<bolt-id>/bolt.md`, ключ `models` | bolt | нет | Уровень сложности и пин (раздел 8) |
| `memory-bank/bolts/<bolt-id>/models/assignment.json` | `aidlc-models freeze` | `aidlc-model-assignment/v1` | Замороженное назначение (раздел 9) |
| `memory-bank/bolts/<bolt-id>/model-runs.jsonl`, `memory-bank/intents/<intent-id>/model-runs.jsonl` | `aidlc-models record`, `aidlc-hook subagent-stop` | `aidlc-model-run/v1` | Записи запуска (раздел 10) |
| `memory-bank/bolts/<bolt-id>/model-runs.state.json` | `aidlc-hook subagent-stop`, игнорируется git | нет | Сообщения транскриптов, уже учтенные по транскрипту и идентификатору запуска, чтобы каждый запуск роли записывался один раз |
| `integrations/specsmd/src/schema/models-project.schema.json`, `models-local.schema.json`, `model-run.schema.json` | инструментарий | JSON Schema 2020-12 | Опубликованные схемы файла проекта, персонального файла и записи запуска |

Каталог обязателен; отсутствующий каталог является ошибкой конфигурации. Отсутствующий файл проекта или персональный файл
является пустым слоем. Файлы проверяются при каждом чтении командой или хуком (раздел 11).

## 3. Шкалы

| Шкала | Значения (по порядку) |
|-------|-----------------------|
| Уровень | `fast`, `standard`, `deep` |
| Усилие | `low`, `medium`, `high`, `max` |
| Сложность | `low`, `medium`, `high` |
| Флаг риска | `security`, `data-migration`, `public-interface` |

Идентификаторы моделей соответствуют `^[A-Za-z0-9._:/@-]+$`. Идентификатор модели в запуске или в пине не
должен начинаться с `-`.

## 4. Встроенный каталог

### 4.1 Ключи верхнего уровня

| Ключ | Тип | Обязателен | Действие |
|------|-----|------------|----------|
| `schema` | строка | да | Должен быть `aidlc-models-catalog/v1` |
| `tier_effort` | отображение уровень -> усилие | да, все три уровня | Усилие, когда его не задает ни слой, ни запись стадии, ни отображение `effort_by_complexity`; поставляется `{ fast: low, standard: medium, deep: high }` |
| `effort_by_complexity` | отображение `low`, `medium`, `high` -> усилие (все три) | нет | Усилие стадии без заданного усилия по уровню bolt; поставляется `{ low: medium, medium: medium, high: high }`; `tier_effort` применяется только при его отсутствии |
| `clients` | отображение идентификатор клиента -> описание | да | Описания возможностей (4.2); первая запись является клиентом последней инстанции |
| `stages` | отображение ключ стадии -> запись | да | Встроенные стадии (4.3); ключи `<phase>.<stage>` или `<phase>.<scope>.<stage>` из сегментов kebab-case в нижнем регистре |

### 4.2 Описание клиента

| Ключ | Тип | Обязателен | Действие |
|------|-----|------------|----------|
| `executor_kinds` | непустой список строк | да | Исполнители, которые поддерживает клиент: `subagent`, `orca` |
| `orca_agent` | строка | нет | Значение `--agent` рабочего процесса Orca; обязателен, когда выбран исполнитель `orca` |
| `native_model_kind` | строка | нет | Значения модели, которые принимает нативное делегирование; `alias` = `^[a-z]+$`; отсутствует или неизвестно = нет нативного делегирования |
| `list_command` | `null` или непустой список строк | да | Массив аргументов, который печатает модели клиента (таймаут 20 с) |
| `probe_command` | непустой список строк | нет | Массив аргументов одного минимального вызова; `{model}` заменяется идентификатором кандидата; обязателен для `discover --probe` |
| `list_filter` | строка (регулярное выражение) | нет | Обнаружение оставляет только перечисленные идентификаторы, подходящие под него |
| `list_tier` | уровень или `free` | нет | Уровень, в который попадают идентификаторы, оставленные `list_filter` |
| `probe_format` | `json-events` | нет | Проверка печатает строки JSON; событие `error` проваливает проверку даже при коде 0, записывается только имя его класса |

Ключи `models`, `tiers` и `effort` в описании отклоняются: данные о моделях принадлежат слоям проекта и разработчика.
Поставляемые описания:

```yaml
clients:
  claude-code:
    executor_kinds: [subagent, orca]
    orca_agent: claude
    native_model_kind: alias
    list_command: null
    probe_command: [claude, -p, --model, "{model}", --max-turns, "1", --output-format, json, "Reply with: ok"]
  codex:
    executor_kinds: [orca]
    orca_agent: codex
    list_command: null
    probe_command: [codex, exec, -m, "{model}", "Reply with: ok"]
  opencode:
    executor_kinds: [orca]
    orca_agent: opencode
    list_command: [opencode, models]
    list_filter: "^opencode/.+-free$"
    list_tier: free
    probe_command: [opencode, run, -m, "{model}", --format, json, "Reply with: ok"]
    probe_format: json-events
```

### 4.3 Запись стадии

| Ключ | Тип | Действие |
|------|-----|----------|
| `tier` | уровень | Фиксированный уровень стадии |
| `by_complexity` | отображение `low`, `medium`, `high` -> уровень (все три) | Уровень по сложности bolt |
| `effort` | усилие | Усилие стадии; по умолчанию `effort_by_complexity[level]` каталога, иначе `tier_effort` разрешенного уровня |
| `interactive` | булево | `true`: стадия выполняется в основной сессии (стадия не делегируется); по умолчанию `false` |

Обязателен ровно один из ключей `tier` и `by_complexity`. Поставляемая таблица приведена в
[Выбор моделей, раздел 3.3](guide.md#33-ключи-стадий-и-встроенный-каталог). Каталог является overlay-файлом вендоренного
потока AI-DLC (перечислен в `third_party/specsmd/UPSTREAM.yaml`); проекты переопределяют его через свои правила, а не
правкой каталога.

## 5. Правила проекта

### 5.1 Ключи верхнего уровня

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `schema` | строка | обязателен | Должен быть `aidlc-models/v1` |
| `default_client` | непустая строка | первый клиент каталога | Клиент, когда не заданы ни `--client`, ни персональный `client` |
| `on_unavailable` | `nearest-higher`, `nearest-lower`, `fail` | `nearest-higher` | Обход уровней, когда нет пригодного кандидата разрешенного уровня |
| `discovery.max_age_days` | целое >= 1 | `30` | Возраст `discovered_at`, после которого `doctor` выдает предупреждение; обязателен, когда присутствует `discovery` |
| `effort_by_complexity` | отображение, любое подмножество `low`, `medium`, `high` -> усилие | нет | Усилие по уровню bolt для стадий без заданного усилия; переопределяет отображение каталога |
| `clients` | отображение идентификатор клиента -> профиль | `{}` | Профили клиентов, найденные при обнаружении (5.2); записываются `discover`, допускают ручную правку |
| `stages` | отображение ключ стадии -> правило | `{}` | Переопределения стадий (5.3); ключи должны быть ключами каталога |
| `constraints` | отображение | нет границ, нет списков | Границы уровней и списки моделей (5.4) |
| `prices` | отображение идентификатор модели -> цена | `{}` | USD за миллион токенов (5.5) |

### 5.2 Профиль клиента

| Ключ | Тип | Обязателен | Действие |
|------|-----|------------|----------|
| `discovered_at` | строка, ISO 8601 UTC | нет | Время последнего обнаружения; читается `doctor` |
| `tiers` | отображение с тремя уровнями | да, каждый уровень | Для уровня `{ models: [<id>, ...] }` (упорядоченный список без дублей) или `{ unsupported: true }`; пустой список требует `unsupported: true` |
| `effort` | отображение усилие -> непустая строка | нет | Значение клиента для каждого абстрактного уровня усилия; отсутствующий уровень дает усилие клиента `null` |
| `models` | отображение идентификатор модели -> источник | нет | `source` (`list`, `docs`, `manual`), `probe` (`ok`, `skipped`, `failed:<code or reason>`), `effort` (список поддерживаемых уровней) |

### 5.3 Правило стадии (проект и разработчик)

| Ключ | Тип | Действие |
|------|-----|----------|
| `tier` | уровень | Уровень стадии при любой сложности |
| `by_complexity` | отображение `low`, `medium`, `high` -> уровень (все три) | Уровень по сложности bolt |
| `effort` | усилие | Усилие стадии; имеет приоритет над обоими отображениями `effort_by_complexity` и над усилием, заданным каталогом |
| `model` | идентификатор модели | Явная модель; по-прежнему подчиняется ограничениям и доступности |
| `interactive` | булево | Принимается; выбор исполнителя читает только флаг каталога |

`tier` и `by_complexity` взаимоисключающие в одном правиле; правило может не задавать ни одного из них (например, только
`effort`).

### 5.4 Ограничения

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `constraints.stages.<key>.min_tier` | уровень | `fast` | Нижняя граница уровня стадии |
| `constraints.stages.<key>.max_tier` | уровень | `deep` | Верхняя граница; `min_tier` выше `max_tier` является ошибкой |
| `constraints.forbidden_models` | список идентификаторов моделей | `[]` | Никогда не выбираются |
| `constraints.allowed_models` | список идентификаторов моделей или `null` | `null` (все) | Выбираются только они |

### 5.5 Цены

| Ключ | Тип | Действие |
|------|-----|----------|
| `prices.<model>.input` | число >= 0 | USD за миллион входных токенов |
| `prices.<model>.output` | число >= 0 | USD за миллион выходных токенов |

Для модели без цены стоимость в сводках и отчетах равна `unknown`.

### 5.6 Пример

```yaml
schema: aidlc-models/v1
default_client: claude-code
on_unavailable: nearest-higher
discovery: { max_age_days: 30 }
clients:
  claude-code:
    discovered_at: 2026-10-16T09:00:00Z
    tiers:
      fast: { models: [haiku] }
      standard: { models: [sonnet] }
      deep: { models: [opus, sonnet] }
    effort: { low: low, medium: medium, high: high, max: max }
    models:
      opus: { source: docs, probe: ok, effort: [low, medium, high, max] }
      sonnet: { source: docs, probe: ok, effort: [low, medium, high, max] }
      haiku: { source: manual, probe: ok, effort: [low, medium, high] }
  codex:
    tiers:
      fast: { unsupported: true }
      standard: { models: [model-standard-id] }
      deep: { models: [model-deep-id] }
stages:
  verify.implementer: { by_complexity: { low: standard, medium: standard, high: deep } }
  inception.units: { tier: deep, effort: high }
constraints:
  stages:
    verify.security-verifier: { min_tier: deep }
  forbidden_models: []
  allowed_models: null
prices:
  opus: { input: 15, output: 75 }
  sonnet: { input: 3, output: 15 }
  haiku: { input: 1, output: 5 }
```

## 6. Персональные настройки

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `schema` | строка | обязателен | Должен быть `aidlc-models-local/v1` |
| `client` | непустая строка | `default_client` проекта | Клиент разработчика |
| `executor` | `auto`, `orca`, `subagent` | `auto` | `auto`: таблица решений `aidlc-run start`; `orca`, `subagent`: персональное переопределение бэкенда исполнения (правило `personal-override`), отказ с кодом завершения `3`, если он недоступен |
| `available_models` | список идентификаторов моделей или `null` | `null` (все) | Модели, доступные разработчику; один список для всех клиентов |
| `unavailable_models` | список идентификаторов моделей | `[]` | Модели, недоступные разработчику; идентификатор в обоих списках является ошибкой |
| `clients.<client>.tiers.<tier>` | `{ models: [...] }` или `{ unsupported: true }` | нет | Заменяет список кандидатов уровня из профиля проекта |
| `tiers.<tier>.effort` | усилие | нет | Усилие уровня, когда ни один слой не задает усилие стадии |
| `stages` | отображение ключ стадии -> правило | `{}` | Персональные переопределения стадий, те же ключи, что в 5.3 |

Отклоняемые ключи: `constraints`, `prices`, `on_unavailable`, `default_client` (сообщение
`allowed only in memory-bank/model-selection.yaml, not in the personal file`) и любой ключ, имя которого соответствует
`/(key|token|secret|password)/i` на любой глубине (значение никогда не печатается).

```yaml
schema: aidlc-models-local/v1
client: claude-code
executor: auto
available_models: null
unavailable_models: [opus]
clients:
  claude-code:
    tiers:
      deep: { models: [sonnet] }
tiers:
  deep: { effort: max }
stages:
  construction.ddd.technical-design: { tier: standard, effort: high }
```

Одна модель для всех уровней (разработчик, которому доступна единственная модель): указать ее единственным кандидатом каждого уровня.

```yaml
schema: aidlc-models-local/v1
clients:
  claude-code:
    tiers:
      fast: { models: [sonnet] }
      standard: { models: [sonnet] }
      deep: { models: [sonnet] }
```

С этим файлом каждая стадия разрешается в `sonnet`; уровни и усилия по-прежнему разрешаются, поэтому `doctor` показывает усилие
каждой стадии. Защита `Agent` в хуке продолжает принуждать назначенную модель для ролей верификации.

## 7. Файл кандидатов

| Ключ | Тип | Обязателен | Действие |
|------|-----|------------|----------|
| `schema` | строка | да | Должен быть `aidlc-models-candidates/v1` |
| `client` | строка | нет | Должен совпадать с `--client`, если присутствует |
| `effort` | отображение усилие -> непустая строка | нет | Отображение усилий клиента, записываемое в профиль; без него отображение тождественно по поддерживаемым уровням кандидатов |
| `models` | список записей | да | Кандидаты |
| `models[].id` | идентификатор модели | да | Идентификатор модели или алиас |
| `models[].tier` | уровень или непустой список уровней | да | Уровни, в список кандидатов которых попадает модель, в порядке файла |
| `models[].effort` | список уровней усилия | нет | Поддерживаемые уровни усилия |
| `models[].doc_url` | URL `http` или `https` | нет | Документация, из которой взята запись |
| `models[].source` | `docs`, `manual` | нет, по умолчанию `docs` | Источник, записываемый в профиль |

Повторный идентификатор добавляет новые уровни к более ранней записи; повторный уровень сообщается как
`duplicate: <id>`. Файл может быть в формате YAML или JSON.

```yaml
schema: aidlc-models-candidates/v1
client: claude-code
effort: { low: low, medium: medium, high: high, max: max }
models:
  - id: opus
    tier: deep
    effort: [low, medium, high, max]
    doc_url: https://docs.example.com/models
  - id: sonnet
    tier: [standard, deep]
    effort: [low, medium, high, max]
    doc_url: https://docs.example.com/models
  - id: haiku
    tier: fast
    effort: [low, medium, high]
    source: manual
```

Вывод `list_command`: JSON-массив идентификаторов или объектов `{ id, tier?, effort? }` либо один идентификатор в строке
(пустые строки и строки, начинающиеся с `#`, пропускаются). Модели из списка получают источник `list`.

## 8. Блок models в bolt.md

| Ключ | Тип | Кто записывает | Действие |
|------|-----|----------------|----------|
| `models.complexity.level` | сложность | `complexity` | Уровень, используемый при разрешении; по умолчанию `medium` |
| `models.complexity.source` | `rubric`, `override`, `defaulted` | `complexity` | Как получен уровень |
| `models.complexity.score` | целое 4..12 или `null` | `complexity` | Сумма четырех исходных оценок; `null` без блока `complexity` |
| `models.complexity.risk` | список флагов риска | `complexity --risk` | Флаги рубрики |
| `models.complexity.rationale` | строка | `complexity` | Например, `score 6 (2+1+1+2), risk public-interface -> low+1` |
| `models.complexity.override_reason` | строка или `null` | `complexity --set --reason` | Причина переопределения человеком |
| `models.pin` | отображение или `null` | владелец bolt | `tier` и/или `model` (обязателен один из них), необязательные `effort`, необязательные `stages` (непустой список ключей каталога) |
| `executor` | идентификатор модели | устаревший | Читается как `models.pin: { model }`, когда пин не задан и модель есть в профиле клиента |

Исходный блок `complexity` (`avg_complexity`, `avg_uncertainty`, `max_dependencies`, `testing_scope`, каждое — целое
в `1..3`) является входом рубрики.

## 9. Замороженное назначение

`memory-bank/bolts/<bolt-id>/models/assignment.json`, записывается `freeze`, читается `resolve` и хуком:

| Ключ | Содержимое |
|------|------------|
| `schema` | `aidlc-model-assignment/v1` |
| `bolt` | Идентификатор bolt; файл другого bolt является ошибкой |
| `created` | Время заморозки в ISO 8601 |
| `stages.<key>` | Назначение стадии (поля ниже) с `source` равным `resolved` или `definition` |

Поля назначения (также вывод `resolve --json`, ключи отсортированы):

| Поле | Содержимое |
|------|------------|
| `stage`, `client` | Ключ стадии и клиент |
| `tier`, `model`, `effort` | Разрешенные уровень, модель и абстрактное усилие |
| `client_effort` | Значение усилия клиента или `null` |
| `complexity.level`, `complexity.source` | Уровень bolt и его источник |
| `provenance.tier` | `catalogue`, `project`, `pin`, `personal` |
| `provenance.effort` | четыре слоя, `personal-tier`, `tier_effort` |
| `provenance.model` | `project`, `pin`, `pin(legacy)`, `personal`, `profile`, `definition` |
| `notes` | `clamped: ...`, `dropped: ...`, `fallback: ...`, `ignored: executor ...` |
| `source` | `resolved`, `definition` или `frozen` при чтении из файла |

## 10. Записи запуска

Один JSON-объект в строке с ключами в порядке таблицы, не более 4096 байт на строку (UTF-8, вместе с переводом
строки), только добавление; пустые строки при чтении файла пропускаются:

| Поле | Тип | Содержимое |
|------|-----|------------|
| `ts` | строка | Время UTC `YYYY-MM-DDTHH:MM:SSZ` |
| `stage` | ключ стадии | Делегированная стадия |
| `bolt`, `intent` | строка или `null` | Задан ровно один |
| `client` | строка или `null` | Клиент назначения |
| `executor` | `orca`, `subagent`, `session` | Исполнитель запуска |
| `tier`, `model` | строка или `null` | Назначение стадии (как в `resolve`, сначала замороженная запись); `null`, когда разрешить не удалось (примечание `unresolved: <message>`) |
| `observed_model` | идентификатор модели или `null` | Модель, сообщенная исполнителем |
| `effort` | усилие или `null` | Абстрактное усилие назначения |
| `complexity`, `provenance` | отображение или `null` | Как в назначении |
| `notes` | список не более 20 строк не более 200 символов | Примечания назначения, `model-mismatch: ...`, `usage: ...`, `observed models: ...`, примечания вызывающего |
| `outcome` | `completed`, `failed` | Итог запуска |
| `gate` | `passed`, `failed` или `null` | Результат последовавшего шлюза |
| `failure` | `unknown-model`, `other` или `null` | Только при `outcome: failed` |
| `usage.input_tokens`, `usage.output_tokens` | целое >= 0 или `null` | `null`, когда не сообщено |
| `usage.cache_creation_input_tokens`, `usage.cache_read_input_tokens` | целое >= 0, необязательно | Записывается только когда известно |
| `cost_usd` | число >= 0 или `null` | Стоимость на момент записи по таблице цен ([руководство, раздел 8](guide.md#8-записи-запусков-и-отчет)) |

Любое другое поле, любой ключ с именем `prompt` и любой ключ, соответствующий `/(key|token|secret|password|credential|auth)/i`
(кроме четырех величин `usage`), отклоняется с сообщением `forbidden field <path>: run records hold metadata only`.

## 11. Проверка

- Файлы читаются как YAML с базовой схемой; дублирующиеся ключи, неразрешенные теги и более 100 раскрытий алиасов
  являются ошибками; синтаксическая ошибка называет строку и столбец.
- Ключи `__proto__`, `constructor` и `prototype` отклоняются на любой глубине; неизвестные ключи являются ошибками на
  любом уровне.
- Ключи стадий в `stages`, `constraints.stages` и `models.pin.stages` должны быть ключами каталога.
- Все ошибки файла сообщаются сразу, каждая с путем ключа; файл называется абсолютным путем, например:

```text
error: <root>/memory-bank/model-selection.yaml: invalid model configuration
  stages.verify.implementer.tier: must be one of: fast, standard, deep
  constraints.stages.verify.security-verifier: stage "verify.security-verifier": min_tier deep is above max_tier standard
```

- Ключи, похожие на секреты, и прототипные ключи проверяются первыми: пока один из них присутствует, остальные ошибки
  файла не перечисляются.
- Невалидный файл завершает любую команду с кодом `5`; защита `Agent` отклоняет вызов роли.

## 12. aidlc-models

### 12.1 Вызов

```sh
integrations/specsmd/bin/aidlc-models <command> [options] [--json] [--log-level debug|info|warn|error]
```

`--json` печатает в stdout один объект результата: `{"schema":"aidlc-models-result/v1","command":...,"ok":...,"exit_code":...}`
плюс поля команды или `"error":{"code":...,"message":...}` при сбое. Исключение — `resolve --json`: при успехе он
печатает само назначение (раздел 9), а при сбое только строку ошибки в stderr. Сообщения и предупреждения
идут в stderr с префиксами `error:` и `warn:`. `-h` или `--help` печатает справку команды.

### 12.2 Коды завершения

| Код | Значение |
|-----|----------|
| `0` | Успех; `doctor`: все стадии разрешаются |
| `1` | Внутренняя ошибка |
| `2` | Неверная командная строка (неизвестная команда или параметр, отсутствует обязательный параметр) |
| `3` | Нет возможной модели для стадии (`resolve`, `freeze`); `doctor`: хотя бы одна стадия не разрешается |
| `4` | `discover`: файл записан и хотя бы одна проверка не пройдена |
| `5` | Ошибка конфигурации или ввода: невалидный файл, неизвестный ключ стадии, bolt или клиент, неверное значение параметра, отказ в записи |

### 12.3 resolve

```sh
aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>] [--json]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--stage <key>` | да | Ключ каталога; неизвестный ключ выводит до пяти близких совпадений |
| `--bolt <id>` | нет | Применяет уровень, пин (или устаревший `executor`) и замороженное назначение bolt |
| `--client <id>` | нет | Клиент каталога |

Текстовый вывод, одно поле в строке с определяющим слоем:

```text
stage          verify.implementer
client         claude-code
tier           standard (project)
model          sonnet (profile)
effort         medium (tier_effort)
client effort  medium
complexity     medium (defaulted)
source         resolved
```

`resolve --json` добавляет `provenance` со слоем, определившим `tier`, `model` и `effort` (`catalogue`, `project`, `pin`, `personal`, `profile`, `personal-tier`, `tier_effort`).

Коды завершения: `0`, `3`, `5`.

### 12.4 freeze

```sh
aidlc-models freeze --bolt <id> [--force] [--client <id>] [--json]
```

Разрешает каждую стадию типа bolt из `bolt.md` (плюс шесть ролей `verify.*` для `tdd-verified-construction-bolt`) и
атомарно записывает `models/assignment.json`; при сбое любой стадии ничего не записывается (код завершения `3`,
перечислены все непройденные стадии). Существующий файл заменяется только с `--force` (иначе код завершения `5`). Поля
результата: `bolt`, `file`, `stages`. Коды завершения: `0`, `3`, `5`.

### 12.5 complexity

```sh
aidlc-models complexity --bolt <id> [--risk <flags>] [--set <level> --reason <text>] [--json]
```

| Параметр | Действие |
|----------|----------|
| `--risk <flags>` | Флаги риска через запятую; заменяет сохраненные флаги (`--risk ""` очищает их) |
| `--set <level>` | Сохраняет уровень как переопределение; требует непустой `--reason` |
| `--reason <text>` | Причина переопределения; только вместе с `--set` |

Записывает `models.complexity` и сохраняет остальные ключи `models` (новый блок получает `pin: null`). Отклоняется для
bolt с замороженным назначением. Поля результата: `bolt`, `complexity`. Коды завершения: `0`, `5`.

### 12.6 doctor

```sh
aidlc-models doctor [--client <id>] [--json]
```

Печатает по строке на каждую стадию и уровень сложности: стадия, уровень сложности, уровень, модель, усилие, определяющие
слои (`tier:<layer> effort:<layer> model:<layer>`) и флаги `fallback`, `clamped` или `failed` с сообщением, затем
предупреждения: уровни без пригодных кандидатов, отсутствующее или устаревшее обнаружение, устаревшие поля `executor`
запланированных и выполняемых bolt, сбои запуска из-за неизвестной модели по записям запуска, нечитаемые файлы записей
запуска. До обнаружения столбец модели равен `-`, и ни одна стадия не помечается. Поля результата: `rows`, `warnings`.
Коды завершения: `0` (все стадии разрешаются), `3` (хотя бы одна стадия не разрешается), `5`.

Примечание о замене усилия (усилие заменено ближайшим поддерживаемым усилием модели или клиента, если решало отображение
клиента) показывается в ячейке флагов каждой строки, где оно есть, и в примечаниях строк с ошибкой. Строка слоя в
`doctor` вычисляется до выбора модели, поэтому использует только отображение клиента, а её примечание гласит `not
supported by client <id>`. Проверка покрытия каталога сообщает устаревшее исключение сирот (исключённый ключ, которого нет
в каталоге или который теперь сопоставляется источником) как `stale orphan exemption: <key>`; поставляемый список
исключений пуст.

### 12.7 discover

```sh
aidlc-models discover --client <id> [--candidates <file>] [--probe] [--personal] [--available <ids>] [--json]
```

| Параметр | Действие |
|----------|----------|
| `--client <id>` | Обязателен; клиент каталога |
| `--candidates <file>` | Подтвержденный файл кандидатов (раздел 7) |
| `--probe` | Запускает команду проверки один раз на кандидата (таймаут 60 с); требует `probe_command` с `{model}` |
| `--personal` | Записывает `available_models` и `unavailable_models` персонального файла вместо `clients.<client>` файла проекта; требует `--probe` или `--available` |
| `--available <ids>` | Модели, доступные разработчику, через запятую; только с `--personal`, не с `--probe` |

Текстовый вывод: строка на кандидата (`<id>  <tiers>  <source>  <probe>`), примечания, `wrote <file>` и непройденные
проверки. Поля результата: `client`, `mode` (`project` или `personal`), `file`, `candidates`, `failed`, `notes`. Коды
завершения: `0`, `4` (сбои проверки), `5`.

### 12.8 record

```sh
aidlc-models record (--bolt <id> | --intent <id>) --stage <key> --executor orca|subagent|session \
  --outcome completed|failed [--gate passed|failed] [--failure unknown-model|other] \
  [--input-tokens <n> --output-tokens <n>] [--cache-creation-tokens <n>] [--cache-read-tokens <n>] \
  [--observed-model <id>] [--orca-dispatch <id>] [--note <text>]... [--input <file>] [--client <id>] [--json]
```

| Параметр | Действие |
|----------|----------|
| `--bolt <id>` или `--intent <id>` | Ровно один; целевой файл `memory-bank/bolts/<id>/model-runs.jsonl` или `memory-bank/intents/<id>/model-runs.jsonl` (каталог должен существовать) |
| `--stage`, `--executor`, `--outcome` | Обязательны |
| `--gate`, `--failure` | Результат шлюза; вид сбоя (только с `--outcome failed`) |
| `--input-tokens`, `--output-tokens` | Неотрицательные целые; имеют приоритет над другими источниками расхода |
| `--cache-creation-tokens`, `--cache-read-tokens` | Неотрицательные целые; кэш-члены `usage`, записываются, только когда заданы или сообщены Orca |
| `--observed-model <id>` | Модель, сообщенная исполнителем |
| `--orca-dispatch <id>` | Читает расход (с величинами кэша) и наблюдаемую модель из `orca orchestration worker-show --dispatch <id> --json` (таймаут 20 с); при сбое или выводе без расхода расход остается `null` с примечанием `usage:`, код завершения не меняется |
| `--note <text>` | Повторяемый |
| `--input <file>` | JSON-объект с необязательными полями `usage`, `observed_model`, `notes`, `gate`, `failure`, `outcome`; параметры имеют приоритет над файлом |

Поля назначения берутся из того же разрешения, что и в `resolve`; стадия, которую не удается разрешить, дает поля
`null` и примечание `unresolved: <message>`. Текстовый вывод: `recorded <stage> (<outcome>) in <file>`. Поля
результата: `file`, `record`. Коды завершения: `0`, `2` (также отрицательное число токенов отдельным аргументом,
`--input-tokens -1`), `5` (запись отклонена, ничего не добавлено).

### 12.9 summary

```sh
aidlc-models summary --bolt <id> [--json]
```

Записывает в `bolt.md` таблицу использования моделей по записям запуска (раздел `### Model Usage` между маркерами
`<!-- aidlc-models:summary:start -->` и `<!-- aidlc-models:summary:end -->`). Одна строка на стадию, исполнителя,
уровень, модель (наблюдаемую, иначе назначенную) и усилие; Tokens — сумма входных токенов, токенов кэша и выходных
токенов запусков с известным расходом (`unknown`, если ни один не известен); Cost — с четырьмя знаками после запятой
(`unknown`, если стоимость хотя бы одного запуска строки неизвестна). Без записей в таблице одна строка
`no delegations`. Непарные или повторные маркеры удаляются, и записывается один раздел. Frontmatter и остальной текст
сохраняются. Текстовый вывод: `summary of <n> run(s) written to <file>`. Поля результата: `file`, `runs`. Коды
завершения: `0`, `2`, `5`.

### 12.10 report

```sh
aidlc-models report (--bolt <id> | --intent <id>) [--baseline <tier>] [--client <id>] [--json]
```

| Параметр | Действие |
|----------|----------|
| `--bolt <id>` | Записи bolt и его сигналы `verification/` |
| `--intent <id>` | Записи `memory-bank/intents/<id>/model-runs.jsonl` и каждого bolt, у которого в `bolt.md` указано `intent: <id>` |
| `--baseline <tier>` | Пересчитывает токены каждой записи с известной стоимостью по первому кандидату уровня клиента |

Текстовый вывод ([руководство, раздел 8](guide.md#8-записи-запусков-и-отчет)): итоги (запуски, входные токены с кэшем,
выходные токены, стоимость, записи с неизвестной ценой), таблицы по стадиям, уровням и моделям (запуски, входные,
запись в кэш, чтение из кэша, выходные, стоимость), блок базового варианта (`baseline cost`, `actual cost`, `difference <usd> (<percent>%)`, где процент
равен `(actual - baseline) / baseline * 100`), записи с неизвестным расходом и по одной строке качества на bolt (результаты
шлюзов, раунды, эскалации, подтвержденные замечания, замечания по статусам). Поле результата: `report`. Коды
завершения: `0`, `2`, `5` (в том числе когда у клиента нет кандидата для уровня базового варианта); модель базового варианта без
цены печатает `baseline cost unknown` с кодом `0`.

## 13. Хуки

| Хук | Запись в `.claude/settings.json` | Правило выбора моделей |
|-----|----------------------------------|------------------------|
| `aidlc-hook pre-tool-use` | `PreToolUse`, matcher `Edit\|Write\|MultiEdit\|NotebookEdit\|Bash\|Agent` | `Agent`: модель и усилие ролей `aidlc-*` при активном проверяемом bolt ([руководство, 7.3](guide.md#73-без-orca)); `Bash`: отклоняет `git add` файла `memory-bank/model-selection.local.yaml` |
| `aidlc-hook subagent-stop` | `SubagentStop` | При разрешенной остановке роли `aidlc-*` записывает расход из `agent_transcript_path` для ее стадии `verify.*` и первого активного bolt (`outcome: failed`, если остановка пометила роль как неудачную); записываются только сообщения, не учтенные ранее (`model-runs.state.json`), остановка без нового расхода ничего не записывает; ошибка сбора расхода выводится в stderr и никогда не меняет решение об остановке |
| `integrations/specsmd/githooks/pre-commit` | хук репозитория (`aidlc-git hooks install`) | Отклоняет коммит, в индексе которого есть персональный файл |

Остальные правила хуков цикла проверяемой разработки описаны в
[Конфигурация проверки, раздел 6](../verification/configuration.md#6-хуки).

## 14. Связанные документы

- [Выбор моделей](guide.md)
- [Измерение стоимости и качества](measurement.md)
- [Конфигурация проверки](../verification/configuration.md)
- [Правила защиты и хуки репозитория](../git/hooks.md)
