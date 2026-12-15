# Конфигурация исполнения и автономности

[English](../../en/execution/configuration.md)

## 1. Назначение

Справочник перечисляет все ключи файлов настроек, управляющих параллельным исполнением: `memory-bank/execution.yaml`,
`memory-bank/autonomy.yaml`, ключи намерения `execution.backend` и `autonomy:` и персональный ключ `executor`.
Поведение, стоящее за ключами, описано в [Параллельное исполнение болтов](guide.md) и
[Интерфейс разработчика](human-interface.md).

## 2. Файлы

| Файл | В репозитории | Схема | Читает |
|------|---------------|-------|--------|
| `memory-bank/execution.yaml` | да | `aidlc-execution/v1` (`integrations/specsmd/src/schema/execution.schema.json`) | `aidlc-run` |
| `memory-bank/autonomy.yaml` | да | `aidlc-autonomy/v1` | `aidlc-run`, `aidlc-gate`, `aidlc-hook` |
| `memory-bank/intents/<intent-id>/requirements.md` | да | ключи front matter `execution.backend`, `autonomy` | `aidlc-run` |
| `memory-bank/model-selection.local.yaml` | нет (в git-ignore) | `aidlc-models-local/v1` | `aidlc-run`, `aidlc-models` |

Отсутствующий файл или ключ принимает значение по умолчанию. Неизвестный ключ, значение неверного типа или значение
вне диапазона завершает работу с кодом `5` с указанием файла и ключа.

## 3. memory-bank/execution.yaml

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `schema` | строка | нет | `aidlc-execution/v1` |
| `backend` | `auto`, `orca`, `subagent`, `session` | `auto` | Предпочтение backend-а проекта; применяется, когда намерение не задает значения; `auto` оставляет выбор таблице решений |
| `max_parallel_bolts` | целое, не менее 1 | `5` | Наибольшее число болтов, запущенных и еще не интегрированных; `start` сверх лимита отклоняется |
| `verifiers_per_bolt` | целое, не менее 1 | `3` | Роли верификаторов одного болта, работающие одновременно |
| `max_parallel_refuters` | целое, не менее 1 | `4` | Запуски опровергателей одного болта, работающие одновременно |
| `min_free_memory_mb` | целое, не менее 0 | `1024` | Объем свободной памяти, ниже которого `start` отклоняется; `0` отключает проверку |
| `tests.max_parallel_runs` | целое, не менее 1 | `1` | Запуски тестов во всех worktree репозитория, работающие одновременно (слоты блокировки, общие для worktree) |
| `tests.max_workers` | целое, не менее 1 | `2` | Число рабочих процессов, передаваемое одному запуску тестов |
| `orca_required` | отображение id болта -> список, либо `null` | `{}` | Требования, которым отвечает только рабочий Orca; значения `visible-terminal`, `survive-restart`; болт из списка запускается на `orca` или отклоняется |
| `accept_coordinator_prompts` | булево | `false` | `true` разрешает рабочих `subagent`, пока координатор в режиме разрешений `acceptEdits` или `auto`, где они могут выдавать запросы |
| `audit_log` | `on` или `off` | `on` | `off` отключает записи аудита по действиям: события координатора, кроме состояния вопросов (решения, эскалации, смена автономности), не дописываются в `events.jsonl`, записи запусков не дописываются в `model-runs.jsonl`. Открытые вопросы продолжают работать по `events.jsonl`; метрики и проверки устаревания сообщают об отсутствии данных, а не завершаются ошибкой |
| `subagent_resume` | булево | `true` | `true` позволяет координатору продолжить рабочего `subagent` с ответом на его вопрос; `false` доставляет ответ через файл передачи новому запуску |

```yaml
schema: aidlc-execution/v1
backend: auto
max_parallel_bolts: 5
verifiers_per_bolt: 3
max_parallel_refuters: 4
min_free_memory_mb: 1024
tests:
  max_parallel_runs: 1
  max_workers: 2
orca_required:
  indexer-core-chunking-87d7fac1: [survive-restart]
accept_coordinator_prompts: false
subagent_resume: true
```

## 4. memory-bank/autonomy.yaml

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `schema` | строка | нет | `aidlc-autonomy/v1` |
| `default_level` | `supervised`, `assisted`, `autonomous` | `supervised` без файла; `assisted` в поставляемом файле | Уровень каждого намерения без собственного ключа `autonomy:` |
| `history` | список | `[]` | Записи `{from, to, set_by, reason, at}`, добавляемые командой `aidlc-run autonomy set --project`; комментарии файла сохраняются |
| `notify` | отображение | уведомления включены, канал по умолчанию | Уведомление об ожидающих вопросах к разработчику (раздел 6) |

```yaml
schema: aidlc-autonomy/v1
default_level: assisted
```

## 5. Backend и уровень намерения

| Ключ | Расположение | Значения | Действие |
|------|--------------|----------|----------|
| `execution.backend` | front matter `requirements.md` | `auto`, `orca`, `subagent`, `session` | Backend намерения; явное значение приоритетнее персонального и проектного; `auto` пропускает строки настройки намерения и проекта |
| `autonomy` | front matter `requirements.md` | `supervised`, `assisted`, `autonomous` | Уровень намерения; приоритетнее `default_level` |
| `executor` | `memory-bank/model-selection.local.yaml` | `auto`, `orca`, `subagent` | Персональный backend; применяется после флага и значения намерения и до значения проекта |

```yaml
---
id: rag-indexing-87d7fac1
execution:
  backend: auto
autonomy: autonomous
---
```

## 6. Блок notify

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `notify.enabled` | булево | `true` | `false` отключает уведомления об ожидающих вопросах к разработчику |
| `notify.command` | непустой список строк | нет (`notify-send`, иначе сигнал терминала) | Программа и аргументы, запускаются без оболочки с тайм-аутом 5 секунд; заполнители `{id}`, `{kind}`, `{bolt}`, `{stage}`, `{question}`, `{intent}` заменяются в каждом аргументе |
| `notify.repeat_after_s` | целое, не менее 0 | `1800` | Секунды до повторного уведомления об ожидающем вопросе; `0` уведомляет один раз |

```yaml
notify:
  enabled: true
  command: [notify-send, "{kind}", "{bolt}: {question}"]
  repeat_after_s: 1800
```

## 7. Параметры aidlc-run

| Команда | Параметр | Действие |
|---------|----------|----------|
| `start <bolt-id>` | `--backend <orca\|subagent\|session>` | Принудительно задает backend |
| `start <bolt-id>` | `--dry-run` | Выводит результат и ничего не создает |
| `start <bolt-id>` | `--coordinator-mode <mode>` | Режим разрешений сессии координатора |
| `finish <bolt-id>` | `--outcome <completed\|failed>` | Итог запуска (обязателен) |
| `finish <bolt-id>` | `--orca-dispatch <id>` | Диспетчеризация Orca, по которой читается расход рабочего |
| `finish <bolt-id>` | `--observed-model <model>` | Модель, сообщенная рабочим |
| `mcp grant` | `--tool <name>` | Только для человека: разрешает один вызов отклоненного MCP-инструмента записи в основной сессии на 15 минут ([Конфигурация верификации](../verification/configuration.md), раздел 6.6) |
| все команды | `--json` | Выводит объект результата JSON в stdout |
| все команды | `--log-level <level>` | Уровень журнала в stderr (по умолчанию `warn`) |

Коды завершения: `0` — успех, `1` — внутренняя ошибка или сбой транспорта, `2` — неверные аргументы, `3` — отказ
(backend недоступен, отказ планировщика, команда только для разработчика от рабочего, тайм-аут ожидания), `5` —
неверная конфигурация или поврежденное состояние.

Запуск рабочего Orca. `start` устанавливает зависимости изолированного worktree bolt, где есть `package-lock.json`, командой
`npm ci`; сбой отклоняет запуск (код `3`) и называет команду, а `--resume` повторяет установку, если прежняя была прервана.
Запуск ждет через `orca terminal wait --for tui-idle`, пока агент не будет готов, и только затем отправляет задание; тайм-аут
сообщается координатору, а не игнорируется. Тестовые процессы рабочего не наследуют `AIDLC_ROLE` и настройки рабочего,
поэтому зеленый gate дает один результат в терминале рабочего и у координатора.

## 8. Связанные документы

- [Параллельное исполнение болтов](guide.md)
- [Интерфейс разработчика](human-interface.md)
- [Git-процесс](../git/workflow.md)
- [Конфигурация выбора моделей](../model-selection/configuration.md)
