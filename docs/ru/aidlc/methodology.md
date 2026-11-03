# Методология AI-DLC в этом репозитории

[English](../../en/aidlc/methodology.md)

## 1. Назначение

Руководство объясняет, как методология AI-DLC из specs.md работает в этом репозитории: фазы, memory bank, иерархия
артефактов intent -> unit -> story -> bolt, типы bolt с их этапами и контрольными точками, скрипты завершения и
проверки, символьные идентификаторы и именование веток по Gitflow. Описываются материализованные (пропатченные) файлы
в `.specsmd/aidlc/`, а не сайт документации upstream; если формулировки upstream расходятся, действует поведение
пропатченных файлов. Как база закрепляется, патчится и обновляется, описано в
[Вендоринг и обновление](vendoring.md).

## 2. Компоненты

У AI-DLC нет исполняющего движка. Методология состоит из инструкций в Markdown и трех скриптов Node.js; состояние
проекта хранится в Markdown-файлах с YAML frontmatter в `memory-bank/`. Фаза продвигается только тогда, когда
выполнены ее инструкции и обновлен frontmatter затронутых артефактов.

| Компонент | Расположение | Роль |
|-----------|--------------|------|
| Командные файлы | `.claude/commands/specsmd-*.md` | Точки входа фаз; каждый загружает файл определения фазы |
| Копии определений ролей | `.claude/agents/specsmd-*.md` | Копии командных файлов с полем `name` во frontmatter |
| Файлы определения фаз | `.specsmd/aidlc/agents/` | Правила фаз, меню, рабочие процессы и контрольные точки |
| Файлы навыков (skills) | `.specsmd/aidlc/skills/` | Пошаговые процедуры, по одной операции фазы на файл |
| Шаблоны | `.specsmd/aidlc/templates/` | Шаблоны артефактов, определения типов bolt и руководства по стандартам |
| Схема memory bank | `.specsmd/aidlc/memory-bank.yaml` | Структура каталогов, именование, владение, формат отметок времени |
| Конфигурация контекста | `.specsmd/aidlc/context-config.yaml` | Файлы стандартов, загружаемые в начале каждой фазы |
| Скрипты | `.specsmd/aidlc/scripts/` | `bolt-complete.cjs`, `artifact-validator.cjs`, `status-integrity.cjs` |
| Состояние проекта | `memory-bank/` | Intents, units, stories, bolts, стандарты, журналы |

Все файлы в `.specsmd/aidlc/`, `.claude/commands/specsmd-*.md` и `.claude/agents/specsmd-*.md` генерируются из
закрепленной копии upstream и записанного набора патчей; они никогда не редактируются на месте (см.
[Вендоринг и обновление](vendoring.md)).

## 3. Фазы и точки входа

| Фаза | Командный файл | Вызов | Определение фазы | Навыки | Контрольные точки |
|------|----------------|-------|------------------|--------|-------------------|
| Маршрутизация | `.claude/commands/specsmd-master-agent.md` | `/specsmd-master-agent` | `.specsmd/aidlc/agents/master-agent.md` | `project-init`, `analyze-context`, `route-request`, `explain-flow`, `answer-question` | нет |
| Inception | `.claude/commands/specsmd-inception-agent.md` | `/specsmd-inception-agent` | `.specsmd/aidlc/agents/inception-agent.md` | `navigator`, `intent-create`, `intent-list`, `requirements`, `context`, `units`, `story-create`, `bolt-plan`, `review`, `vibe-to-spec` | `CP1`-`CP4` |
| Construction | `.claude/commands/specsmd-construction-agent.md` | `/specsmd-construction-agent --unit=<unit> [--bolt-id=<bolt>]` | `.specsmd/aidlc/agents/construction-agent.md` | `bolt-list`, `bolt-start`, `bolt-status`, `bolt-replan`, `navigator`, `prototype-apply` | задаются типом bolt |
| Operations | `.claude/commands/specsmd-operations-agent.md` | `/specsmd-operations-agent --unit=<unit>` | `.specsmd/aidlc/agents/operations-agent.md` | `navigator`, `build`, `deploy`, `verify`, `monitor` | 4 согласования |

Маршрутизация: если `memory-bank/standards/` отсутствует, выполняются `explain-flow`, затем `project-init`, который
создает `memory-bank/standards/*.md` по `.specsmd/aidlc/templates/standards/catalog.yaml` и записывает
`memory-bank/project.yaml`. Иначе выполняются `analyze-context` (состояние проекта выводится из артефактов memory
bank) и `route-request` (предлагается следующая фаза).

Construction никогда не выбирает bolt самостоятельно: без `--bolt-id` выполняется `bolt-list` с вопросом, какой bolt
запустить. Несуществующий bolt сначала планируется навыком inception `bolt-plan`.

## 4. Структура memory bank

Структура задается файлом `.specsmd/aidlc/memory-bank.yaml` (ключи `structure`, `schema`, `naming`, `conventions`).

```text
memory-bank/
├── project.yaml
├── story-index.md
├── standards/
│   ├── tech-stack.md
│   ├── coding-standards.md
│   ├── system-architecture.md
│   ├── data-stack.md
│   └── decision-index.md
├── intents/
│   └── {intent-slug}/
│       ├── requirements.md
│       ├── system-context.md
│       ├── units.md
│       ├── inception-log.md
│       └── units/
│           └── {unit-slug}/
│               ├── unit-brief.md
│               ├── construction-log.md
│               └── stories/
│                   └── {story-slug}.md
├── bolts/
│   └── {unit-slug}-{bolt-slug}/
│       ├── bolt.md
│       └── <stage artifacts>
└── operations/
```

| Путь | Кто создает | Содержимое |
|------|-------------|------------|
| `project.yaml` | `project-init` | `project_type`, `initialized_at` |
| `standards/` | `project-init` | Технологический стек, стандарты кода, архитектура, стек данных; `decision-index.md` перечисляет ADR из DDD bolt |
| `story-index.md` | inception | Общий индекс stories проекта (режим `single-file`) |
| `intents/{intent-slug}/` | inception | Требования, системный контекст, список units, журнал inception |
| `units/{unit-slug}/` | inception, construction | Unit brief, журнал construction, stories |
| `bolts/{unit-slug}-{bolt-slug}/` | inception (план), construction (выполнение) | `bolt.md` и артефакты этапов типа bolt |
| `operations/` | operations | Контекст развертывания и мониторинга |

Владение (`schema.ownership`): `inception` пишет intents, units, stories, индекс stories и bolts; `construction` пишет
units, bolts и индекс решений; `operations` пишет operations. Каждая отметка времени во frontmatter и журналах имеет
вид `YYYY-MM-DDTHH:MM:SSZ` (`conventions.timestamps`): дата и время.

Загрузка контекста (`.specsmd/aidlc/context-config.yaml`): construction требует `standards/tech-stack.md` и
`standards/coding-standards.md` (предупреждение при отсутствии) и загружает `standards/system-architecture.md`,
`standards/api-conventions.md` и `standards/ux-guide.md`, если они есть; inception читает `project.yaml` и
`standards/tech-stack.md`, если они есть.

## 5. Intent -> unit -> story -> bolt

```mermaid
flowchart LR
  I[Intent] -->|декомпозируется на| U[Unit]
  U -->|описывается| S[Story]
  U -->|выполняется в| B[Bolt]
  B -->|реализует| S
  B -->|requires_bolts| B2[Bolt]
```

| Артефакт | Файл | Ключевой frontmatter | Статусы |
|----------|------|----------------------|---------|
| Intent | `intents/{intent-slug}/requirements.md` | `intent`, `phase`, `status` | `draft`, `units-defined`, `construction`, `complete` |
| Unit | `units/{unit-slug}/unit-brief.md` | `unit`, `intent`, `unit_type`, `default_bolt_type`, `status` | `draft`, `stories-defined`, `in-progress`, `complete` |
| Story | `stories/{story-slug}.md` | `id`, `unit`, `intent`, `priority`, `assigned_bolt`, `implemented`, `status` | `draft`, `ready`, `complete` |
| Bolt | `bolts/{unit-slug}-{bolt-slug}/bolt.md` | `id`, `unit`, `intent`, `type`, `stories`, `requires_bolts`, `enables_bolts`, `requires_units`, `blocks`, `complexity`, `current_stage`, `stages_completed` | `planned`, `in-progress`, `blocked`, `complete` |

- Intent — функция или возможность с функциональными и нефункциональными требованиями.
- Unit — независимо поставляемая часть intent. `unit_type` и `default_bolt_type` выбирают тип bolt.
- Story содержит разделы User Story, Acceptance Criteria, Technical Notes, Dependencies, Edge Cases и Out of Scope;
  критерии приемки и граничные случаи — входные данные construction и тестов.
- Bolt — один сеанс выполнения над небольшой группой stories (обычно до пяти-шести) одного unit. Порядок между bolt
  выражается через `requires_bolts` и `enables_bolts`, а не нумерацией.

Пример frontmatter `bolt.md` во время выполнения:

```yaml
---
id: indexer-core-chunking
unit: indexer-core
intent: rag-indexing
type: simple-construction-bolt
status: in-progress
stories: [chunk-markdown-files]
created: 2026-10-05T13:50:00Z
started: 2026-10-06T09:00:00Z
completed: null
current_stage: implement
stages_completed:
  - name: plan
    completed: 2026-10-06T09:30:00Z
    artifact: implementation-plan.md
requires_bolts: [indexer-core-foundation]
enables_bolts: []
requires_units: []
blocks: false
complexity:
  avg_complexity: 2
  avg_uncertainty: 1
  max_dependencies: 1
  testing_scope: 2
---
```

## 6. Inception и ее контрольные точки

Inception проходит четыре контрольные точки с участием человека; между `CP2` и `CP3` навыки выполняются без вопросов.

| Контрольная точка | Навык | Решение |
|-------------------|-------|---------|
| `CP1` | `requirements` | Ответы на уточняющие вопросы |
| `CP2` | `requirements` | Утверждение `requirements.md` |
| `CP3` | `review` | Утверждение всех артефактов: системный контекст, units, stories, план bolt |
| `CP4` | `review` | Готовность к construction |

Порядок навыков: `intent-create` -> `requirements` (`CP1`, `CP2`) -> `context` -> `units` -> `story-create` ->
`bolt-plan` -> `review` (`CP3`, `CP4`).

Выбор типа bolt в `bolt-plan`:

1. `default_bolt_type` из frontmatter `unit-brief.md`, если задан.
2. Иначе по `unit_type`: `frontend` и `cli` -> `simple-construction-bolt`; `backend` или не задан ->
   `ddd-construction-bolt`.
3. Для story с неопределенностью 3 сначала создается `spike-bolt`.
4. Правило проекта (`CLAUDE.md`, раздел 7): units, создающие исходный код, задают
   `default_bolt_type: tdd-verified-construction-bolt`; работа только с документацией и исследования сохраняют
   `simple-construction-bolt` и `spike-bolt`. Bolt может переопределить `type` в своем `bolt.md`.

## 7. Construction: типы bolt, этапы и контрольные точки

Тип bolt — файл определения в `.specsmd/aidlc/templates/construction/bolt-types/`. Навык `bolt-start` загружает файл,
указанный в поле `type` файла `bolt.md`, и следует его этапам, действиям, артефактам и контрольным точкам.

| Тип bolt | Этапы | Артефакты этапов | Происхождение |
|----------|-------|------------------|---------------|
| `ddd-construction-bolt` | `Domain Model` -> `Technical Design` -> `ADR Analysis (Optional)` -> `Implement` -> `Test` | `ddd-01-domain-model.md`, `ddd-02-technical-design.md`, `adr-{n}-{slug}.md`, исходный код, тесты, `ddd-03-test-report.md` | upstream |
| `simple-construction-bolt` | `Plan` -> `Implement` -> `Test` | `implementation-plan.md`, исходный код, `implementation-walkthrough.md`, тесты, `test-walkthrough.md` | upstream |
| `spike-bolt` | `explore` -> `document` | `spike-exploration.md`, `spike-report.md` | upstream |
| `tdd-verified-construction-bolt` | `Plan` -> `Test` -> `Implement` -> `Verify` -> `Report` | `vc-01-plan.md`, `vc-02-test-plan.md`, `vc-03-implementation-notes.md`, `vc-04-verification-report.md` | overlay проекта |

- `ddd-construction-bolt`: этапы `Domain Model` и `Technical Design` запрещают чтение и изменение исходного кода; перед
  каждым этапом сверяются ADR из `decision-index.md`; `Test` нацелен на покрытие выше 80%.
- `simple-construction-bolt`: легкая работа (команды CLI, интеграции, утилиты, документация).
- `spike-bolt`: ограниченное по времени исследование без production-кода.
- `tdd-verified-construction-bolt`: construction с тестами вперед, детерминированными шлюзами и независимым циклом
  проверки; описан в [Цикл проверяемой разработки](../verification/loop.md). Это overlay-файл проекта, который
  инструмент синхронизации никогда не записывает.

Типы bolt из upstream завершают каждый этап контрольной точкой с участием человека и никогда не переходят дальше
автоматически. Контрольная точка показывает сводку и варианты `1 - Approve and continue` и
`2 - Need changes (specify)`.

Как продвигается этап (`.specsmd/aidlc/skills/construction/bolt-start.md`):

1. Загрузить `bolt.md` и убедиться, что он не завершен.
2. Полностью загрузить определение типа bolt, затем `unit-brief.md` и контекст из `context-config.yaml`.
3. Определить этап: `planned` начинает первый этап, `in-progress` продолжает `current_stage`, `blocked` спрашивает,
   как устранить блокировку.
4. До любой работы нового bolt установить `status: in-progress`, `started` и `current_stage` и добавить
   `<bolt-id> started - Stage 1: <stage>` в `construction-log.md` unit (создается по
   `.specsmd/aidlc/templates/construction/construction-log-template.md` при первом bolt unit).
5. Выполнить действия этапа и записать артефакты этапа.
6. Показать контрольную точку и дождаться утверждения.
7. Добавить `{name, completed, artifact}` в `stages_completed`, установить `current_stage` на следующий этап и
   добавить `stage-complete` в журнал construction.
8. После последнего этапа выполнить `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`; этот шаг — жесткий
   шлюз, завершение bolt никогда не записывается вручную.

Bolts intent выполняются параллельно циклом координатора `aidlc-run plan` -> `next` -> `start` -> `finish` -> `cleanup`:
каждый bolt выполняется рабочим на бэкенде `orca`, `subagent` или `session` (бэкенд исполнения — способ запуска рабочего),
вопросы доходят только до терминала координатора, а уровень автономности intent (`supervised`, `assisted`, `autonomous`)
определяет, какие решения координатор принимает без разработчика. Уровень запрашивается при создании intent и, для intent
без собственного уровня (например, написанного вручную), при активации агента инициации и агента конструирования.
Рабочий завершает и фиксирует запись bolt командой `bolt-complete.cjs` в собственном worktree; координатор интегрирует
bolt командой `aidlc-run finish`. См. [Параллельное выполнение bolt](../execution/guide.md)
и [Человеческий интерфейс](../execution/human-interface.md).

## 8. Operations

Operations развертывает завершенные units с четырьмя согласованиями: сборка, развертывание в staging, развертывание в
production, настройка мониторинга. Навыки: `navigator` (состояние развертывания и варианты), `build`, `deploy`,
`verify` (проверки работоспособности и приемки после развертывания) и `monitor`. Operations владеет
`memory-bank/operations/` и при наличии читает `standards/system-architecture.md`.

## 9. Скрипты

Скриптам нужны `fs-extra` и `js-yaml`. Они объявлены в корневом `package.json` и разрешаются из
`.specsmd/aidlc/scripts/` через `node_modules/` в корне репозитория после `npm ci`. Скрипты запускаются из корня
репозитория.

```sh
npm ci
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking
node .specsmd/aidlc/scripts/artifact-validator.cjs
node .specsmd/aidlc/scripts/artifact-validator.cjs --json
node .specsmd/aidlc/scripts/status-integrity.cjs
node .specsmd/aidlc/scripts/status-integrity.cjs --fix
```

| Скрипт | Когда | Поведение | Код завершения |
|--------|-------|-----------|----------------|
| `bolt-complete.cjs <bolt-id> [--last-stage <stage>]` | Последний шаг `bolt-start` | Принимается только bolt со статусом `in-progress`. Переводит bolt в `complete` (`completed`, `current_stage: null`); переводит каждую story из `stories` в `status: complete`, `implemented: true`; переводит `unit-brief.md` в `complete`, когда завершены все bolt unit; переводит `requirements.md` в `complete`, когда завершены все units intent. `--last-stage` принимается, но игнорируется (известная проблема upstream) | `1` при ошибке |
| `artifact-validator.cjs [--json] [--fix]` | Вручную, перед merge request | Проверяет именование каталогов и файлов, соответствие id и имени файла, перекрестные ссылки и формат отметок времени | `1` при найденных ошибках |
| `status-integrity.cjs [--fix]` | Вручную, перед merge request | Проверяет каскад статусов bolt -> story -> unit -> intent; `--fix` исправляет статусы и дописывает изменения в `memory-bank/maintenance-log.md` | `1`, если несоответствия остались |

Ожидаемый статус unit (`status-integrity.cjs`): `complete`, когда завершены все bolt unit, `in-progress`, когда любой
bolt выполняется, иначе `stories-defined`. Ожидаемый статус intent: `complete`, когда завершены все units,
`construction`, когда любой unit выполняется, иначе `units-defined`.

## 10. Символьные идентификаторы

Идентификаторы — slug в kebab-case, никогда не порядковые номера (`CLAUDE.md`, раздел 4, патч `symbolic-ids`). Это
позволяет создавать intents, units и bolts независимо в параллельных ветках без коллизий.

| Артефакт | Формат | Пример |
|----------|--------|--------|
| Intent | `{intent-slug}` | `rag-indexing` |
| Unit | `{unit-slug}` | `indexer-core` |
| Story | `{story-slug}.md` | `chunk-markdown-files.md` |
| Bolt | `{unit-slug}-{bolt-slug}` | `indexer-core-chunking` |

- `artifact-validator.cjs` проверяет имена intent, unit, story и bolt выражением `^[a-z0-9]+(?:-[a-z0-9]+)*$`; старые
  имена вида `001-name` по-прежнему проходят.
- Slug units уникальны во всем репозитории, потому что `bolt-complete.cjs` сопоставляет bolt и unit только по slug
  unit.
- Перед созданием идентификатора нужно проверить, что он не используется в `memory-bank/` и ни в одной ветке:

```sh
grep -rn "indexer-core-chunking" memory-bank/
git branch -a
git ls-tree -r --name-only dev memory-bank/bolts/
```

- Порядок выполнения выражается зависимостями bolt (`requires_bolts`, `enables_bolts`), а не нумерацией.

## 11. Git workflow и именование веток

Репозиторий следует Gitflow (`CLAUDE.md`, раздел 3). Прямые коммиты в `main` (релизы) и `dev` (интеграция)
запрещены; изменения попадают туда только через merge request.

| Ветка | Создается от | Имя | Сливается в |
|-------|--------------|-----|-------------|
| Тематическая ветка | `dev` (`main` для `hotfix`) или уже выбранная ветка | `<type>/<name>` | Целевая ветка (`target_branch`, по умолчанию `dev`); `release/*` и `hotfix/*` в `main` и `dev` |
| Ветка bolt (только изолированные bolts) | Тематической ветки, в отдельном worktree | `bolt/<bolt-id>` | Тематическую ветку, одним коммитом слияния `--no-ff` с трейлерами `Bolt:` и `Intent:` |

- `<type>` — одно из `feature | fix | hotfix | release`; `<name>` в kebab-case, например `feature/rag-indexer`.
- Inception, operations и session bolts коммитятся в тематической ветке; веток по стадиям нет. Изолированный bolt
  (`aidlc-git bolt start --isolated` или каждый bolt при `bolt_branches: always`) работает в `bolt/<bolt-id>`.
- Целевая ветка сливается в тематическую командой `aidlc-git sync`, только пока ни один bolt intent не находится в цикле
  проверки; ветка bolt никогда не получает слияния тематической или целевой ветки.

Жизненный цикл, политика синхронизации и преобразование старых блоков git описаны в [Процесс работы с git](../git/workflow.md).

```sh
git switch dev
aidlc-git intent start --intent rag-indexing-87d7fac1 --type feature --name rag-indexer
aidlc-git bolt start indexer-core-chunking-87d7fac1 --isolated
```

```mermaid
flowchart LR
  I[коммиты inception и operations] --> T[тематическая ветка]
  S[коммиты session bolt] --> T
  B[bolt/bolt-id, один коммит слияния] --> T
  D[целевая ветка] -->|aidlc-git sync| T
  T -->|merge request| D
  D -->|ветка релиза| M[main]
```

Коммиты следуют Conventional Commits на английском (`<type>(<scope>): <summary>`) с техническим телом; merge request
описывает изменения по модулям, несовместимые изменения и шаги проверки.

## 12. Конфигурация

| Настройка | Файл | Действие |
|-----------|------|----------|
| Тип bolt для unit | `unit-brief.md`, поле `default_bolt_type` | Используется `bolt-plan` для новых bolt unit |
| Тип bolt для bolt | `bolt.md`, поле `type` | Выбирает файл определения, загружаемый `bolt-start` |
| Тип unit | `unit-brief.md`, поле `unit_type` | Запасной вариант выбора типа bolt без `default_bolt_type` |
| Именование, структура, владение | `.specsmd/aidlc/memory-bank.yaml` | Пропатченный файл; меняется только через записанный патч |
| Контекст фаз | `.specsmd/aidlc/context-config.yaml` | Файлы стандартов, загружаемые по фазам |
| Правила проекта | `CLAUDE.md` | Символьные id, именование веток, правило типа bolt, двуязычная документация |
| Стандарты проекта | `memory-bank/standards/` | Технологический стек, стандарты кода, архитектура, стек данных |

## 13. Пример использования

От пустого intent до завершенного bolt в тематической ветке `feature/rag-indexer`:

1. В тематической ветке `feature/rag-indexer` (создана командой `aidlc-git intent start`) выполнить
   `/specsmd-inception-agent`, создать intent `rag-indexing`, ответить на вопросы (`CP1`), утвердить требования (`CP2`),
   проверить созданные units, stories и bolts (`CP3`) и подтвердить готовность (`CP4`). Артефакты inception коммитятся в
   тематической ветке.
2. Запустить первый bolt. Изолированный bolt получает свою ветку и worktree от тематической ветки:

```sh
aidlc-git bolt start indexer-core-chunking-87d7fac1 --isolated
cd <worktree printed by bolt start>
npm ci
```

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking-87d7fac1
```

3. Утвердить каждый этап в его контрольной точке. После последнего этапа выполняется `bolt-complete.cjs`:

```sh
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking-87d7fac1
node .specsmd/aidlc/scripts/status-integrity.cjs
node .specsmd/aidlc/scripts/artifact-validator.cjs
```

4. Коммит завершения в `bolt/indexer-core-chunking-87d7fac1` выполняет скрипт; слияние в `feature/rag-indexer` выполняет
   координатор командой `aidlc-run finish`. Когда все
   bolts интегрированы и документация intent есть в `docs/en/` и `docs/ru/`, выполнить `aidlc-git intent finish` и открыть
   merge request из `feature/rag-indexer` в целевую ветку.

## 14. Эксплуатационные замечания и известные ограничения

- Никогда не редактировать `.specsmd/aidlc/**`, `.claude/commands/specsmd-*.md` и `.claude/agents/specsmd-*.md` на
  месте и никогда не запускать установщик upstream; `aidlc-sync verify` обнаруживает такие изменения (см.
  [Вендоринг и обновление](vendoring.md)).
- `bolt-complete.cjs` игнорирует `--last-stage`; при запуске скрипта bolt должен быть в статусе `in-progress`.
- `bolt-complete.cjs` и `status-integrity.cjs` сопоставляют bolt и unit только по slug unit; slug units должны быть
  уникальны между intents.
- `bolt-plan.md` и `construction-agent.md` перечисляют только типы bolt из upstream; тип bolt проекта выбирается через
  `default_bolt_type` или `type`.
- Панель мониторинга и расширение редактора из upstream пропускают каталоги intent без числового префикса; intents
  этого репозитория в них не отображаются.
- Intent завершен только после того, как его документация есть на английском и русском (`CLAUDE.md`, раздел 6).

## 15. Связанные документы

- [Вендоринг и обновление](vendoring.md)
- [Цикл проверяемой разработки](../verification/loop.md)
- [Параллельное выполнение bolt](../execution/guide.md)
- [Человеческий интерфейс и уровни автономности](../execution/human-interface.md)
- [Правила проекта](../../../CLAUDE.md)
