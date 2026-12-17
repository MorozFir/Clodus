# Настройки и первый запуск

[English](../../en/install/settings.md)

## 1. Настройки проекта и личные настройки

Файлы настроек в `memory-bank/` имеют два слоя:

- Файлы проекта `memory-bank/<name>.yaml` коммитятся и общие для команды: `git.yaml`, `execution.yaml`,
  `autonomy.yaml`, `model-selection.yaml`.
- Личные файлы `memory-bank/<name>.local.yaml` и `CLAUDE.local.md` принадлежат одному разработчику. Они игнорируются
  git управляемым блоком `.gitignore` и никогда не коммитятся.

Личный файл переопределяет файл проекта с тем же именем: отображения объединяются по ключам, скаляры и списки
заменяются, без личного файла файл проекта действует без изменений. Вложенные ключи получают класс своего ключа
верхнего уровня.

## 2. Классификация ключей

У каждого ключа верхнего уровня есть класс. Ключи `project` допустимы только в коммитимом файле, ключи `personal`
только в личном файле, ключи `both` в любом из них. Ключ `project` в личном файле отвергается загрузчиком настроек и
сообщается `clodus doctor` (`project.personal-settings`), как и неизвестный ключ.

| Файл | Класс | Ключи |
|------|-------|-------|
| `git` | project | `target_branch`, `base_branch`, `protected_branches`, `remote`, `bolt_branches`, `bolt_integration`, `merge_strategy`, `pr_tool`, `name_max_length`, `commit`, `merge_request`, `suite` |
| `git` | both | `schema`, `worktree_provider`, `worktree_root` |
| `execution` | project | `orca_required`, `accept_coordinator_prompts`, `audit_log`, `subagent_resume` |
| `execution` | both | `schema`, `backend`, `cost`, `max_parallel_bolts`, `verifiers_per_bolt`, `max_parallel_refuters`, `min_free_memory_mb`, `tests` |
| `autonomy` | project | `default_level`, `history` |
| `autonomy` | both | `schema`, `notify` |
| `model-selection` | project | `constraints`, `prices`, `on_unavailable`, `default_client`, `discovery`, `effort_by_complexity`, `free_routing` |
| `model-selection` | personal | `client`, `executor`, `available_models`, `unavailable_models` |
| `model-selection` | both | `schema`, `clients`, `stages`, `tiers` |

Ключи уровня автономности (`default_level` и `history` файла `memory-bank/autonomy.yaml`) относятся только к
проекту. Уровень никогда не записывается в личный файл и меняется только разработчиком из терминала командой
`aidlc-run autonomy set`.

Таблица задана в `integrations/specsmd/src/shared/settings-overlay.ts`; doctor повторяет ее в
`integrations/installer/src/doctor/settings-keys.ts`.

## 3. Первый запуск команды master

После установки первая активация команды `/specsmd-master-agent` выполняет `clodus-installer doctor --json`
(когда `clodus-installer` есть в `PATH`, иначе `npx --no-install clodus doctor --json`) и раздельно определяет два вида недостающей настройки. Пробел одного вида никогда не запускает вопросы
другого.

| Чего нет | Условие | Какой навык запускается |
|----------|---------|-------------------------|
| Настройка проекта | нет файлов в `memory-bank/standards/` или нет `memory-bank/project.yaml` | `project-init` |
| Личная настройка | нет строки `agent_language:` в `CLAUDE.local.md` или нет `memory-bank/model-selection.local.yaml` | `personal-setup` |

**project-init** (новый проект) знакомит с методологией и задает вопросы проекта: тип проекта и стандарты, правила
коммитов (`aidlc-git config init`), модели, доступные команде (`aidlc-models discover`), целевую ветку, политику тестов
и покрытия и верификаторы. Он пишет только коммитимые файлы: `memory-bank/*.yaml`, `memory-bank/standards/`,
`memory-bank/policies/`. Уровень автономности не спрашивается.

**personal-setup** сохраняет предпочтения одного разработчика: язык (`agent_language` в `CLAUDE.local.md`), клиенты и
доступные модели (`memory-bank/model-selection.local.yaml`), личные ключи `execution`, `autonomy` и `model-selection`
и `worktree_provider` в `memory-bank/git.local.yaml`. Он пишет только `CLAUDE.local.md` и `memory-bank/*.local.yaml`,
только ключи, на которые ответил разработчик, и никогда ключ `project`, и никогда не добавляет в индекс и не коммитит
личный файл. Если личный файл не игнорируется git, он сообщает об отсутствующей записи `.gitignore` и прекращает запись.

Новый проект запускает `project-init`, затем `personal-setup`. Клон инициализированного проекта получает только
`personal-setup`: коммитимые файлы проекта уже есть, вопросы проекта не задаются. Когда ничего не отсутствует,
команда анализирует состояние проекта и маршрутизирует запрос.

### 3.1 Изменение настроек: `/aidlc-configure`

Навык `/aidlc-configure` (`.claude/skills/aidlc-configure/SKILL.md`) настраивает методологию вопросами в любой момент;
команда master также направляет к нему запросы "configure" и "settings". Он показывает текущие значения тринадцати
разделов и спрашивает только выбранные; секреты никогда не вводятся в диалоге:

| Раздел | Файлы |
|--------|-------|
| 1. Личное: язык, клиенты и модели, провайдер worktree | `CLAUDE.local.md`, `memory-bank/*.local.yaml` |
| 2. Стандарты проекта: тип проекта, стек, стандарты кода, архитектура | `memory-bank/project.yaml`, `memory-bank/standards/` |
| 3. Git и доставка: целевая ветка, защищенные ветки, инструмент MR/PR, ветки и интеграция bolt, правила коммитов | `memory-bank/git.yaml` |
| 4. Выполнение: бэкенд, параллельные bolt, верификаторы на bolt, свободная память, журнал аудита | `memory-bank/execution.yaml` или его личный файл |
| 5. Верификация и тесты: профиль тестов, пороги покрытия, роли проверки, режим валидации | `memory-bank/verification.yaml`, `memory-bank/policies/test-execution.md` |
| 6. Модели: клиенты и уровни команды, модели разработчика | `memory-bank/model-selection.yaml`, `memory-bank/model-selection.local.yaml` |
| 7. Уровень автономности | не записывается: навык выводит `aidlc-run autonomy set ...` для разработчика |
| 8. Любой другой ключ, включая вложенные; запросы своими словами и сброс к значению по умолчанию | пять файлов выше или их личные файлы |
| 9. Поиск и MCP: провайдеры, SearXNG, клиенты, источники ключей | `.clodus/config.yaml`, `.mcp.json` через `clodus setup` |
| 10. Правила проекта (упоминания ассистентов, текст коммитов и MR/PR, git-процесс, языки документации и комментариев, документация на intent, типы bolt) и личные инструкции | `CLAUDE.md`, `AGENTS.md`, `CLAUDE.local.md` |
| 11. Правила разрешений клиента; хуки инструментария сохраняются | `.claude/settings.json`, `.claude/settings.local.json` |
| 12. Загрузка контекста агентами | `.specsmd/aidlc/context-config.yaml` |
| 13. Установленные компоненты: клиенты, SearXNG, gitleaks | команды установщика выводятся для разработчика |

Каждый ответ пишется в файл проекта или в личный файл по классу ключа из раздела 2; для ключа `both` навык спрашивает,
для команды значение или только для разработчика. Затем он запускает `clodus-installer doctor`, показывает изменения
как `ключ: старое -> новое` и предлагает коммит файлов проекта в тематической ветке; личные файлы никогда не
добавляются в индекс.

## 4. Примеры

Личное переопределение параллелизма одного разработчика, `memory-bank/execution.local.yaml`:

```yaml
max_parallel_bolts: 2
min_free_memory_mb: 2048
```

Тот же файл с ключом проекта отвергается:

```yaml
audit_log: false   # ключ project: допустим только в memory-bank/execution.yaml
```

Повышение уровня автономности, выполняется разработчиком в терминале:

```sh
aidlc-run autonomy set --project --level <level> --set-by <name>
```
