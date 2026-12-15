# Выбор моделей

[English](../../en/model-selection/guide.md)

## 1. Назначение

Выбор моделей назначает модель и уровень усилия каждой встроенной стадии AI-DLC и каждой роли проверки и применяет
назначение к рабочему bolt и его ролям. Назначение вычисляется из абстрактных уровней и уровней усилия, из
уровня сложности bolt и из трех слоев конфигурации: встроенного каталога из состава инструментария, правил проекта,
закоммиченных в `memory-bank/`, и персональных настроек разработчика в файле, исключенном из git. Конкретные модели не входят
в инструментарий: они обнаруживаются для каждого клиента при инициализации AI-DLC. Каждое делегирование записывается
вместе с расходом, чтобы стоимость и качество можно было сравнить с базовым вариантом.

Руководство объясняет понятия, слои и их приоритет, рубрику сложности, обнаружение моделей, выбор бэкенда исполнения с Orca
и без нее, записи запусков и диагностику. Каждый ключ файлов конфигурации и каждая опция и код завершения команды
`aidlc-models` перечислены в [Справочник по конфигурации](configuration.md); процедура проверки целей по стоимости и
качеству описана в [Измерение стоимости и качества](measurement.md). Цикл проверяемой разработки, роли которого здесь
назначаются, описан в [Цикл проверяемой разработки](../verification/loop.md).

## 2. Компоненты

| Компонент | Расположение | Роль |
|-----------|--------------|------|
| Встроенный каталог | `.specsmd/aidlc/model-catalog.yaml` | Ключи стадий с уровнем и усилием по умолчанию и описания возможностей поддерживаемых клиентов; не содержит id моделей; overlay-файл вендорного flow |
| Правила проекта | `memory-bank/model-selection.yaml` | Коммитится: обнаруженные профили клиентов, переопределения стадий, ограничения, политика недоступной модели, срок давности обнаружения, таблица цен |
| Персональные настройки | `memory-bank/model-selection.local.yaml` | Исключен из git: клиент, выбор исполнителя, доступность моделей, персональные переопределения |
| Команда | `integrations/specsmd/bin/aidlc-models` | `resolve`, `freeze`, `complexity`, `doctor`, `discover`, `record`, `summary`, `report` |
| Команда хука | `integrations/specsmd/bin/aidlc-hook` | `pre-tool-use`: защита модели для вызова `Agent` с ролями `aidlc-*`, отказ в `git add` персонального файла; `subagent-stop`: фиксация расхода ролей `aidlc-*` |
| Хук репозитория | `integrations/specsmd/githooks/pre-commit` | Отклоняет коммит, в индексе которого есть персональный файл |
| Определения ролей | `.claude/agents/aidlc-*.md` | Значение `model:` во frontmatter — резервное значение роли `verify.*` до обнаружения |
| Файлы bolt | `memory-bank/bolts/<bolt-id>/` | `bolt.md` (блок `models`: уровень сложности, пин), `models/assignment.json` (замороженное назначение), `model-runs.jsonl` (записи запусков), `model-runs.state.json` (игнорируется git: сообщения транскриптов, уже учтенные при сборе расхода) |
| Схемы | `integrations/specsmd/src/schema/` | `models-project.schema.json`, `models-local.schema.json`, `model-run.schema.json` |
| Подключение к AI-DLC | `third_party/specsmd/patches/model-selection.patch`, overlay `.specsmd/aidlc/skills/master/model-setup.md` и `tdd-verified-construction-bolt.md` | Шаг сложности при планировании bolt, заморозка, делегирование и записи запусков при старте bolt, модели ролей проверяемого типа bolt, обнаружение моделей при инициализации проекта, рекомендация модели при активации |
| Подключение хуков | `.claude/settings.json` | Запись `PreToolUse` для `aidlc-hook` срабатывает на `Edit\|Write\|MultiEdit\|NotebookEdit\|Bash\|Agent` |
| Исходники | `integrations/specsmd/src/models/` | `config`, `catalog`, `complexity`, `resolve`, `cli`, `discover`, `runs`, `report` |

Поток одного bolt:

```text
project init / model-setup -> aidlc-models discover            (clients.<client> in the project rules)
bolt planning              -> aidlc-models complexity          (models.complexity in bolt.md)
bolt start                 -> aidlc-models freeze              (models/assignment.json)
bolt run                   -> aidlc-run start                  (backend: orca | subagent | session)
                              the worker runs on the model of construction.worker
                              aidlc-models record / aidlc-hook subagent-stop   (model-runs.jsonl)
bolt completion            -> aidlc-models summary             (model usage table in bolt.md)
any time                   -> aidlc-models report, aidlc-models doctor
```

`aidlc-models` — скомпилированный TypeScript. `npm ci` в корне репозитория собирает `integrations/specsmd/dist/`; без
этого launcher печатает `run "npm ci" at the repository root` и завершается с кодом `5`. Команда ищет
`.specsmd/aidlc/model-catalog.yaml` в рабочем каталоге и его родителях и берет первый каталог, где он есть, за корень
проекта.

## 3. Понятия

### 3.1 Уровни, усилие и сложность

| Шкала | Значения, от низкого к высокому | Смысл |
|-------|---------------------------------|-------|
| Уровень | `fast`, `standard`, `deep` | Абстрактный класс возможностей модели; профиль клиента сопоставляет каждому уровню упорядоченный список кандидатов |
| Усилие | `low`, `medium`, `high`, `max` | Абстрактное усилие рассуждения; профиль клиента сопоставляет каждому значению значение усилия клиента |
| Сложность | `low`, `medium`, `high` | Уровень bolt, вычисленный по рубрике (раздел 5); выбирает столбец отображения стадии |

Значения — точные слова в нижнем регистре; любое другое значение является ошибкой конфигурации.

Усилие выбирается по сложности bolt так же, как уровень: обычные стадии по умолчанию получают `medium` при уровнях
сложности `low` и `medium` и `high` при `high`; стадия, которой по своей природе нужно больше (проверка безопасности,
опровержение, исследование spike, требования), сама задает `high`. Отображение `effort_by_complexity` каталога равно
`{ low: medium, medium: medium, high: high }`; `tier_effort` применяется только когда отображение не задано. Разрешение
сообщает, откуда взято усилие (раздел 4.2).

### 3.2 Профили клиентов

Клиент — программа, запускающая модель (`claude-code`, `codex`, другие клиенты, доступные через Orca). Его профиль
состоит из двух частей:

- Описание возможностей во встроенном каталоге: виды исполнителей, которые поддерживает клиент (`subagent`, `orca`),
  id клиента для рабочих процессов Orca (`orca_agent`), вид значения модели, принимаемого нативным делегированием
  (`native_model_kind: alias` принимает только алиасы в нижнем регистре), необязательная команда списка и шаблон
  команды проверки. Описание никогда не содержит id моделей и значений усилия.
- Данные о моделях в правилах проекта, записываемые обнаружением моделей (раздел 6): для каждого уровня упорядоченный
  список кандидатов или `unsupported: true`, отображение абстрактного усилия на значение клиента и источник каждой
  обнаруженной модели (`source`, `probe`, поддерживаемые уровни усилия).

Персональные настройки могут заменить список кандидатов уровня для одного клиента (`clients.<client>.tiers.<tier>`),
например чтобы поставить первой модель, доступную разработчику. Эффективный профиль — это описание, уровни профиля
проекта, замененные по одному персональными списками, и отображение усилия из профиля проекта. Значение, которого нет в
отображении усилия, разрешается в усилие клиента `null`; запуск тогда опускает аргумент усилия.

### 3.3 Ключи стадий и встроенный каталог

Ключ стадии имеет вид `<phase>.<stage>` или `<phase>.<scope>.<stage>` из сегментов kebab-case в нижнем регистре.
Каталог покрывает только встроенные стадии AI-DLC: маршрутизацию master, навыки inception, стадии каждого типа bolt
construction, шесть ролей проверки и operations. Запись каталога — фиксированный уровень или отображение
`by_complexity` с уровня bolt на уровень; усилие по умолчанию берется из `effort_by_complexity` каталога для уровня bolt, если запись не задает его сама. Интерактивная стадия выполняется в основной сессии
и только печатает рекомендацию (раздел 7.4).

| Ключ стадии | Уровень (low / medium / high) | Усилие | Интерактивная | Источник ключа |
|-------------|-------------------------------|--------|---------------|----------------|
| `master.route` | `fast` | `low` | да | skill `master/route-request` |
| `inception.requirements` | `deep` | `high` | да | skill `inception/requirements` |
| `inception.context` | `standard` | `medium` | нет | skill `inception/context` |
| `inception.units` | `standard` | `high` | нет | skill `inception/units` |
| `inception.stories` | `standard` | `medium` | нет | skill `inception/story-create` |
| `inception.bolt-plan` | `standard` | `high` | нет | skill `inception/bolt-plan` |
| `inception.review` | `standard` | `medium` | да | skill `inception/review` |
| `construction.worker` | `standard` | `medium` | нет | рабочий всего bolt, запускаемый `aidlc-run start` |
| `construction.simple.plan` | `standard` / `standard` / `deep` | отображение | нет | `simple-construction-bolt`, Plan |
| `construction.simple.implement` | `fast` / `standard` / `deep` | отображение | нет | `simple-construction-bolt`, Implement |
| `construction.simple.test` | `fast` / `standard` / `standard` | отображение | нет | `simple-construction-bolt`, Test |
| `construction.ddd.domain-model` | `standard` / `deep` / `deep` | отображение | нет | `ddd-construction-bolt`, Domain Model |
| `construction.ddd.technical-design` | `standard` / `deep` / `deep` | отображение | нет | `ddd-construction-bolt`, Technical Design |
| `construction.ddd.adr` | `standard` / `deep` / `deep` | отображение | нет | `ddd-construction-bolt`, ADR Analysis |
| `construction.ddd.implement` | `fast` / `standard` / `deep` | отображение | нет | `ddd-construction-bolt`, Implement |
| `construction.ddd.test` | `fast` / `standard` / `standard` | отображение | нет | `ddd-construction-bolt`, Test |
| `construction.spike.explore` | `deep` | `high` | нет | `spike-bolt`, explore |
| `construction.spike.document` | `standard` | `medium` | нет | `spike-bolt`, document |
| `construction.tdd.plan` | `standard` / `standard` / `deep` | отображение | нет | `tdd-verified-construction-bolt`, Plan |
| `construction.tdd.report` | `fast` | `low` | нет | `tdd-verified-construction-bolt`, Report |
| `verify.test-author` | `standard` / `deep` / `deep` | отображение | нет | роль `aidlc-test-author`, стадия Test |
| `verify.implementer` | `fast` / `standard` / `deep` | отображение | нет | роль `aidlc-implementer`, стадия Implement |
| `verify.security-verifier` | `deep` | `high` | нет | роль `aidlc-security-verifier` |
| `verify.functional-verifier` | `standard` / `deep` / `deep` | отображение | нет | роль `aidlc-functional-verifier`, стадия Verify |
| `verify.edge-case-auditor` | `standard` / `deep` / `deep` | отображение | нет | роль `aidlc-edge-case-auditor` |
| `verify.finding-refuter` | `deep` | `high` | нет | роль `aidlc-finding-refuter` |
| `operations.build` | `fast` | `low` | нет | skill `operations/build` |
| `operations.deploy` | `standard` | `medium` | да | skill `operations/deploy` |
| `operations.verify` | `standard` | `medium` | нет | skill `operations/verify` |
| `operations.monitor` | `fast` | `low` | нет | skill `operations/monitor` |

«Отображение» в столбце усилия означает усилие из `effort_by_complexity` для уровня bolt. Тест инструментария сканирует
определения типов bolt, skills и определения ролей и падает, если у стадии, skill или роли нет ключа каталога или у
ключа нет источника. Правила проекта и персональные правила могут задавать только эти ключи; любой другой ключ под `stages`
является ошибкой.

Если обнаруженные профили сопоставляют `deep` модели текущих определений ролей с `model: opus`, а `standard` — модели
`aidlc-implementer` (`model: sonnet`), то шесть ролей `verify.*` при сложности `medium` разрешаются в те же модели, что
и во frontmatter их определений.

### 3.4 Исполнители и рабочий bolt

| Исполнитель | Где выполняется bolt | Когда выбирается |
|-------------|----------------------|------------------|
| `orca` | Рабочий процесс Orca, запущенный с разрешенными клиентом, моделью и усилием `construction.worker`, в worktree bolt | `aidlc-run start` выбирает его по таблице решений из [Параллельное выполнение bolt](../execution/guide.md), раздел 3.3 |
| `subagent` | Нативный делегированный запуск текущего клиента, для `claude-code` — вызов инструмента `Agent` с разрешенными `model` и `effort` | Выбирается той же таблицей; клиент поддерживает `subagent` и принимает значение модели нативно |
| `session` | Основная сессия | Только по `--backend session` или явной настройке `session`; также исполнитель интерактивных стадий |

Bolt — единица, передаваемая рабочему. Стадии bolt выполняются внутри рабочего, поэтому `construction.worker` — единственная
стадия, чьи модель и усилие применяются ко всему bolt: стандартный уровень (`sonnet`) с усилием `medium` при любой
сложности, поскольку рабочий лишь ведет шаги методологии и записывает состояние. Роли, которые порождает рабочий
(`verify.*`), сохраняют собственное разрешение. Работающая сессия не может сменить собственную модель, поэтому для стадий
`session` результат разрешения является рекомендацией. Уровень никогда не повышается после неудачной попытки: сбой
записывается и сообщается, решение принимает владелец bolt.

## 4. Слои и приоритет

### 4.1 Файлы

| Слой | Файл | Коммитится | Может задавать |
|------|------|------------|----------------|
| Встроенный | `.specsmd/aidlc/model-catalog.yaml` | да (overlay вендорного flow) | уровень стадии, `by_complexity`, усилие, признак интерактивности; `tier_effort`; описания клиентов |
| Проект | `memory-bank/model-selection.yaml` | да | клиент по умолчанию, `on_unavailable`, срок давности обнаружения, профили клиентов, правила стадий с явной моделью, ограничения, цены |
| Bolt | `memory-bank/bolts/<bolt-id>/bolt.md`, ключ `models.pin` (или устаревший `executor`) | да | уровень или модель, усилие, стадии, к которым применяется пин |
| Персональный | `memory-bank/model-selection.local.yaml` | нет (исключен из git) | клиент, выбор исполнителя, доступные и недоступные модели, списки уровней для клиента, усилие для уровня, правила стадий с явной моделью |

Отсутствующий файл проекта или персональный файл — пустой слой. Персональный файл отклоняет ключи, допустимые только в проекте:
`constraints`, `prices`, `on_unavailable` и `default_client`, а также любой ключ, имя которого совпадает с `key`,
`token`, `secret` или `password` (в любом регистре, на любой глубине); учетные данные провайдеров остаются в
конфигурации клиента. Файл внесен в `.gitignore`; Bash-защита `aidlc-hook` отклоняет `git add`, который его
проиндексирует, а хук `pre-commit` репозитория отклоняет коммит, в индексе которого он есть.

### 4.2 Слияние по полям

Для одной стадии при одном уровне сложности слои читаются от низшего приоритета к высшему:

```text
catalogue  <  project  <  bolt pin  <  personal
```

Каждое поле принимает значение последнего слоя, который его задает, и слой записывается как источник поля:

- `tier`: собственное значение `tier` слоя, иначе его значение `by_complexity` для уровня bolt. Правило проекта или
  персональное правило не может задавать оба.
- `model`: явная модель из правила проекта, пина bolt или персонального правила. Каталог никогда не называет модель. Без
  явной модели модель берется из профиля клиента (источник `profile`).
- `effort`: последний слой, задающий усилие для стадии (`stages.<key>.effort` слоя или усилие, заданное записью
  каталога); иначе персональное усилие для разрешенного уровня (`tiers.<tier>.effort` персонального файла, источник
  `personal-tier`); иначе `effort_by_complexity[level]` правил проекта (источник `project`); иначе
  `effort_by_complexity[level]` каталога (источник `catalogue`); иначе `tier_effort` каталога (источник `tier_effort`).
  Отображение проекта может содержать любое подмножество `low`, `medium`, `high`. Усилие выбирается после определения
  итогового уровня, поэтому переход на другой уровень меняет и значение по умолчанию из `tier_effort`. `resolve` печатает
  источник уровня, модели и усилия (`resolve --json`: `provenance`).
  Поддержка усилия определяется для каждой модели: если у разрешённой модели в слое проекта есть непустой список
  `effort` (`clients.<client>.models.<id>.effort`), только этот список решает, какие усилия модель принимает; пустой
  список считается отсутствующим, и решает общее отображение усилия клиента. Усилие вне поддерживаемых заменяется
  ближайшим поддерживаемым (при равном расстоянии берётся большее, если проект не задал `on_unavailable: nearest-lower`),
  а примечание называет модель или клиент, если решало отображение клиента. Отображение клиента по-прежнему даёт
  `client_effort` для выбранного усилия, поэтому `client_effort` равно `null`, если у заменяющего усилия нет записи в
  отображении. Правило — одна общая функция для обоих списков. Персональный слой не содержит списков для моделей.

Пин bolt без `stages` применяется ко всем стадиям; с `stages` — только к перечисленным ключам. Уровень bolt берется из
`models.complexity.level` в `bolt.md`; без него уровень равен `medium` с источником `defaulted`.

### 4.3 Ограничения

Ограничения — правила проекта, применяемые после слияния; персональные настройки не могут их обойти:

- `constraints.stages.<key>.min_tier` и `max_tier` зажимают слитый уровень в границы (по умолчанию `fast` и `deep`).
  Назначение сохраняет источник слоя, задавшего уровень, и добавляет примечание
  `clamped: <from> -> <to> (min_tier|max_tier)`.
- `constraints.forbidden_models` и `constraints.allowed_models` (`null` разрешает любую модель) удаляют модели из
  списков кандидатов и отбрасывают явную модель с примечанием `dropped: <model> (forbidden_models|allowed_models)`.
- Явная модель, которую эффективный профиль перечисляет только в уровнях вне границ стадии, отбрасывается с примечанием
  `dropped: <model> (min_tier|max_tier)`; тогда модель выбирается из профиля.

### 4.4 Недоступные модели

Кандидат недоступен человеку, если он входит в персональный список `unavailable_models` или находится вне непустого (не
`null`) персонального списка `available_models`. Явная модель, которая недоступна, отбрасывается с примечанием
`dropped: <model> (unavailable_models|available_models)`.

Модель — первый пригодный кандидат разрешенного уровня в порядке эффективного профиля. Если в уровне таких нет,
решает политика проекта `on_unavailable`:

| Политика | Поведение |
|----------|-----------|
| `nearest-higher` (по умолчанию) | Пробовать следующие более высокие уровни до `max_tier` стадии |
| `nearest-lower` | Пробовать следующие более низкие уровни до `min_tier` стадии |
| `fail` | Не пробовать другие уровни |

Переход на другой уровень добавляет примечание `fallback: <from-tier> -> <to-tier>`. Если ни один уровень не дает
модель, команда завершается с кодом `3` и сообщением
`stage <key>: no available model for tier <tier> (unavailable: <models>)`. Это выбор запасного уровня во время
разрешения; он никогда не является эскалацией после неудачной попытки.

### 4.5 Клиент

Клиент — это опция `--client`, иначе персональное `client`, иначе `default_client` проекта, иначе первый клиент каталога
(`claude-code`). Клиент, которого нет в каталоге, является ошибкой конфигурации.

### 4.6 Замороженное назначение

`aidlc-models freeze --bolt <id>` разрешает каждую стадию типа bolt (и шесть ролей `verify.*` для
`tdd-verified-construction-bolt`) и записывает `memory-bank/bolts/<id>/models/assignment.json`. Если хотя бы одна
стадия завершается ошибкой, ничего не записывается. С этого момента `resolve --bolt <id>` возвращает замороженную
запись стадии с `source: frozen`, поэтому правки правил или персональных настроек не меняют bolt в работе; стадии вне типа
bolt по-прежнему разрешаются из слоев. Существующий файл заменяется только с `--force`, а `complexity` отказывается
менять уровень замороженного bolt.

### 4.7 Пин bolt и устаревшее поле `executor`

`models.pin` в `bolt.md` переопределяет правила проекта для одного bolt:

```yaml
models:
  complexity:
    level: medium
    source: rubric
    score: 8
    risk: [public-interface]
    rationale: "score 8 (2+2+2+2), risk public-interface -> medium+1"
    override_reason: null
  pin: { tier: deep, effort: high, stages: [construction.ddd.technical-design] }
```

Пин задает `tier` или `model` (или оба), необязательно `effort` и `stages`. Старые bolt могут содержать неформальное
поле `executor: <model>`. Правило чтения: если `models.pin` отсутствует и значение — модель эффективного профиля
клиента, оно читается как `models.pin: { model: <model> }` для каждой стадии, а источник модели — `pin(legacy)`;
другое значение игнорируется с примечанием `ignored: executor <value> (not a model of client <client>)`; если есть оба
поля, побеждает `models.pin` и печатается предупреждение. `bolt.md` по этому правилу никогда не переписывается.
`doctor` предупреждает о каждом запланированном или выполняемом bolt, в котором поле сохранилось.

### 4.8 Разрешение до обнаружения

Клиент считается обнаруженным, если хотя бы у одного уровня его эффективного профиля есть кандидаты. До этого:

- роли `verify.*` разрешаются в значение `model:` их определения роли `.claude/agents/aidlc-<role>.md` (источник
  модели и источник назначения `definition`); уровень и усилие по-прежнему берутся из слоев. Поведение до обнаружения
  поэтому совпадает с поведением при фиксированном frontmatter.
- Любая другая стадия завершается с кодом `3`:
  `stage <key>: no discovered models for client <client>; run model discovery (model-setup)`.

### 4.9 Одна модель для всех уровней

Разработчик, которому доступна только одна модель, перечисляет ее единственным кандидатом каждого уровня в персональном
файле; правила проекта не меняются. Пример приведен в [Справочник по конфигурации](configuration.md), раздел 6. Уровни и
усилия по-прежнему разрешаются, одинакова только модель, а хук по-прежнему обеспечивает назначение ролей проверки.

## 5. Рубрика сложности

Уровень bolt вычисляется из блока `complexity` в `bolt.md` из upstream (четыре целых числа в `1..3`) и флагов риска
`security`, `data-migration` и `public-interface`:

```text
score = avg_complexity + avg_uncertainty + max_dependencies + testing_scope        # 4..12
base  = low if score <= 6; medium if score <= 9; high otherwise
level = base raised by one step with one risk flag (at most high); high with two or more flags
no complexity block -> level medium, source defaulted
```

| Пример | Входные данные | Уровень |
|--------|----------------|---------|
| `verification-gates-ledger` | 3+1+1+2 = 7, без флагов | `medium` |
| `verification-gates-review-fixes` | 3+2+3+3 = 11, без флагов | `high` |
| Bolt с 2+1+1+2 = 6 | флаг `public-interface` | `medium` (`low+1`) |
| Тот же bolt | флаги `public-interface`, `security` | `high` |

`aidlc-models complexity --bolt <id>` записывает результат в `models.complexity` файла `bolt.md`: `level`, `source`
(`rubric`, `override` или `defaulted`), `score`, `risk`, `rationale` и `override_reason`. `--risk <flags>` заменяет
сохраненные флаги; без него сохраненные флаги используются снова. `--set <level> --reason <text>` сохраняет ручное
переопределение с причиной (источник `override`). Следующий запуск без `--set` пересчитывает уровень по рубрике и
заменяет переопределение. Уровень bolt с замороженным назначением не меняется. Уровень и его источник присутствуют в
каждом назначении и каждой записи запуска.

## 6. Обнаружение моделей

Инструментарий не содержит id моделей: тест сканирует `integrations/specsmd/src/**` и каталог на наличие id из
фикстур тестов. Модели клиента обнаруживаются при инициализации AI-DLC и повторно при их изменении.

Кандидаты берутся из:

1. команды списка профиля клиента (`list_command`, запускается как массив аргументов с таймаутом 20 с; вывод — массив
   JSON или один id в строке), если профиль ее определяет; поставляемые профили `claude-code` и `codex` ее не
   определяют;
2. файла кандидатов (`aidlc-models-candidates/v1`), который шаг инициализации составляет по актуальной официальной
   документации по моделям клиента и который подтверждает разработчик: id, уровень или уровни, поддерживаемые уровни
   усилия, URL документации, источник `docs` или `manual` и необязательное отображение усилия клиента;
3. в персональном режиме без обоих источников — кандидатов из профиля проекта для клиента.

Если есть и команда списка, и файл, перечисленные id образуют набор, а файл добавляет уровни, значения усилия и URL;
примечания `not listed: <id>`, `untiered: <id>` и `duplicate: <id>` сообщают о расхождениях. Каждый id должен
соответствовать `^[A-Za-z0-9._:/@-]+$`.

```sh
aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml
aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml --probe
aidlc-models discover --client claude-code --personal --probe
aidlc-models discover --client claude-code --personal --available sonnet,haiku
```

- Режим проекта записывает `clients.<client>` в `memory-bank/model-selection.yaml`: `discovered_at`, список кандидатов
  каждого уровня (`unsupported: true` для уровня без кандидатов), отображение усилия и источник каждой модели
  (`source`, `probe`, `effort`). Остальные ключи и комментарии файла сохраняются.
- `--probe` запускает команду проверки профиля один раз на кандидата, с `{model}`, замененным на id, и таймаутом 60 с.
  Вывод отбрасывается; записывается только `ok` или `failed:<exit code or reason>`. Неудачная проверка заставляет
  команду завершиться с кодом `4` после записи файла; в режиме проекта модель остается в списках своих уровней с
  записанным результатом, и ее удаляет сопровождающий проекта либо исключает персональная доступность. Проверка никогда не выполняется
  без этой опции.
- Персональный режим (`--personal` с `--probe` или с явным списком `--available`) записывает `available_models` и
  `unavailable_models` персонального файла; id других клиентов, уже присутствующие в списках, сохраняются. `available_models`
  — один список для всех клиентов, поэтому запускайте его для каждого используемого клиента.

`doctor` предупреждает, если обнаружение для клиента не запускалось, если `discovered_at` старше
`discovery.max_age_days` (по умолчанию 30), некорректно или находится в будущем, а также если запись запуска сообщает
о запуске, завершившемся ошибкой из-за неизвестной модели после последнего обнаружения.

AI-DLC запускает обнаружение на шаге «Model discovery» инициализации проекта и в повторно запускаемом skill
`model-setup` потока master: шаг спрашивает, какие клиенты использует команда, составляет файл кандидатов по
официальной документации каждого клиента, показывает предлагаемые уровни и значения усилия для подтверждения,
предлагает проверку и вызывает `discover`, затем `doctor`. На машине без сети разработчик пишет файл кандидатов вручную.
Пропущенный шаг оставляет выбор моделей выключенным, пока не запущен `model-setup`. Если правила проекта есть, а
персонального файла нет, поток master один раз предлагает персональное обнаружение (`discover --personal --probe` для
каждого используемого клиента); при отказе записывается персональный файл из одной строки
`schema: aidlc-models-local/v1`, и предложение больше не повторяется.

## 7. Выбор бэкенда исполнения с Orca и без него

### 7.1 Выбор бэкенда

Бэкенд исполнения bolt (способ запуска рабочего) выбирает `aidlc-run start <bolt-id>`, а не `aidlc-models`. Команда
`aidlc-models delegate`, выбиравшая исполнителя для каждой стадии, удалена: bolt — единица, передаваемая рабочему, стадии
выполняются внутри рабочего, а один зонд, одна функция выбора и один построитель запуска обслуживают каждый старт. Порядок
строк, настройки (`--backend`, `execution.backend` intent, `executor` персонального файла, `backend` файла
`memory-bank/execution.yaml`) и правило, записываемое для каждого запуска, описаны в
[Параллельное выполнение bolt](../execution/guide.md), раздел 3.3. Персональный `executor` (`orca` или `subagent`, `auto`
оставляет выбор таблице) действует как персональное переопределение этой таблицы и сообщается правилом
`personal-override`.

Интерактивная стадия или стадия, чья разрешенная модель равна модели сессии, выполняется в основной сессии; skills
печатают рекомендацию `run stage <key> in the main session on model <model> (effort <effort>)`.

### 7.2 С Orca

С бэкендом `orca` рабочий — это рабочий процесс Orca в worktree bolt, запущенный с клиентом, моделью и усилием замороженной
записи `construction.worker`. Orca доступен, когда `status --json` найденного бинарного файла Orca сообщает о доступной
среде выполнения, а вызывающий сам не является рабочим процессом Orca. Принудительный `orca` при недоступном Orca
отклоняется с кодом завершения `3`. Клиент без нативного делегирования (например `codex`) или значение модели, которое
нативное делегирование не принимает (полный id модели провайдера там, где принимаются только алиасы), могут выполняться
только через Orca.

### 7.3 Без Orca

С бэкендом `subagent` сессия-координатор порождает нативный делегированный запуск с разрешенными моделью и усилием
`construction.worker`; запуск использует worktree bolt и тип агента `aidlc-bolt-worker`.

Для ролей проверки модель обеспечивается хуком `pre-tool-use` на инструменте `Agent` клиента `claude-code`
(matcher хука `Agent` в `.claude/settings.json`). Для вызова с `subagent_type` равным `aidlc-<role>`, пока активен
проверяемый bolt (его `verification/state.json` не в финальном состоянии), хук разрешает `verify.<role>` для каждого
активного bolt и:

| Ситуация | Решение хука |
|----------|--------------|
| `model` и `effort` вызова равны назначению | разрешить |
| `model` или `effort` отсутствует | разрешить с `updatedInput`, заполняющим назначенные значения |
| `model` или `effort` отличается от назначения | отказ: `<type> must run on model <model> (bolt <id>, stage <key>); got <value>` |
| Назначенная модель не принимается нативно | отказ: `... which a native subagent cannot use; run the stage in an Orca worker` |
| Активные bolt разрешают роль в разные модели | отказ с указанием обоих назначений |
| Назначение не удается разрешить или хук завершается ошибкой | отказ |

Вызовы других типов и вызовы, пока нет активного проверяемого bolt, разрешаются без изменений.

### 7.4 Стадии сессии

Интерактивные стадии (`master.route`, `inception.requirements`, `inception.review`, `operations.deploy`) и стадии,
чья модель равна модели сессии, выполняются в основной сессии. При активации, если правила проекта есть, поток master
разрешает `master.route`, поток inception — `inception.requirements` (и `inception.review` для skill review), поток
operations — `operations.deploy`, и печатают одну строку, когда разрешенная модель отличается от модели сессии:

```text
Recommended model for inception.requirements: opus (effort high); this session runs on sonnet.
```

Если модель сессии неизвестна, строка выводится без сравнения; неудачное разрешение печатает
`Model recommendation unavailable: <first line of the message>`, и работа продолжается. Смена модели сессии — ручное
действие разработчика.

### 7.5 Подключение к AI-DLC

Патч `model-selection` и overlay связывают команды с потоком AI-DLC. Выбор моделей настроен, когда существует
`memory-bank/model-selection.yaml`; без него skills пропускают заморозку, делегирование, записи запусков и
рекомендации, выполняют каждую стадию в сессии, как раньше, и печатают
`Model selection is not set up; run the model-setup skill of the master agent to enable it.`

- Планирование bolt (`inception/bolt-plan`, шаг 8): задает флаги риска каждого bolt по его stories (`security`:
  изменения аутентификации, авторизации, работы с секретами или проверки входных данных на границе доверия;
  `data-migration`: изменения хранимых данных или их схемы на месте; `public-interface`: изменения публичного API,
  командной строки, формата файла или другого интерфейса, используемого вне unit), запускает
  `aidlc-models complexity --bolt <id> [--risk <flags>]` и показывает `level <level>` в сводке bolt. Если команда
  завершается ошибкой, `models.complexity` остается незаданным, и уровень разрешается как `medium` (`defaulted`).
  `construction/bolt-replan` выполняет тот же шаг для добавленных и разделенных bolt; начатый bolt сохраняет
  замороженное назначение. Шаблон bolt содержит блок `models`.
- Контрольная точка 3 (`inception/review`): перечисляет уровень и обоснование каждого bolt и предлагает вариант 3 —
  переопределение уровня с причиной (`complexity --set <level> --reason <text>`).
- Старт bolt (`construction/bolt-start`): шаг 6 запускает `aidlc-models freeze --bolt <id>` перед стадией 1 (bolt,
  работа над которым возобновляется, сохраняет свой файл). Шаг 7 запускает `aidlc-run start <bolt-id>`, который выбирает
  бэкенд, запускает рабочего на модели `construction.worker` и печатает бэкенд и правило; после запуска `aidlc-run finish`
  добавляет запись (`executor` — бэкенд, с примечанием `backend-rule:<rule>`). Стадии bolt выполняются внутри рабочего;
  контрольные точки поднимаются координатору как вопросы. Ненулевой код завершения `freeze` или `start` останавливает bolt
  с сообщением; ни одна стадия не выполняется на другой модели без разработчика. Шаг 10 запускает
  `aidlc-models summary --bolt <id>` перед `bolt-complete.cjs`, поэтому коммит завершения содержит таблицу расхода
  моделей.
- `tdd-verified-construction-bolt` (раздел «Role Models»): перед каждым порождением сессия запускает
  `resolve --stage verify.<role> --bolt <id> --json` и передает `model` и, когда `client_effort` не равен `null`,
  `effort`; защита `Agent` из раздела 7.3 это обеспечивает. Роли выполняются как нативные делегированные запуски рабочего; запуски ролей
  через Orca записываются командой `record --executor orca --orca-dispatch <id>`. Нативные запуски ролей записывает
  `aidlc-hook subagent-stop`. Значение `model:` во frontmatter определений ролей остается резервным до обнаружения.
- Инициализация проекта (`master/project-init`, шаг 8) и skill `master/model-setup`: шаг обнаружения из раздела 6.
  Поток master перечисляет `model-setup` среди своих skills.

## 8. Записи запусков и отчет

Каждое делегирование добавляет одну строку JSON в `memory-bank/bolts/<bolt-id>/model-runs.jsonl` (стадии вне bolt:
`memory-bank/intents/<intent-id>/model-runs.jsonl`), схема `aidlc-model-run/v1`. Запись стадии implement из примера
раздела 9, сделанная `aidlc-models record` с числом токенов, которое сообщил исполнитель:

```json
{"ts":"2026-10-15T22:50:25Z","stage":"construction.simple.implement","bolt":"indexer-core-chunking-87d7fac1","intent":null,"client":"claude-code","executor":"subagent","tier":"standard","model":"sonnet","observed_model":"sonnet","effort":"medium","complexity":{"level":"low","source":"rubric"},"provenance":{"tier":"catalogue","effort":"tier_effort","model":"profile"},"notes":["fallback: fast -> standard"],"outcome":"completed","gate":null,"failure":null,"usage":{"input_tokens":182340,"output_tokens":12410},"cost_usd":0.7331700000000001}
```

- Запись содержит назначение (клиент, уровень, модель, усилие, сложность, источник, примечания; то же разрешение, что
  у `resolve`, сначала замороженная запись), исполнителя, наблюдаемую модель, результат (`completed` или `failed`),
  результат шлюза, вид сбоя (`unknown-model` или `other`) и расход. `usage` содержит `input_tokens` и `output_tokens`
  и, когда известны, `cache_creation_input_tokens` и `cache_read_input_tokens`. Величина, которую исполнитель не
  сообщает, равна `null` или отсутствует и никогда не оценивается; стоимость равна `null`, если неизвестна величина или
  цена. Если стадию не удается разрешить, поля назначения равны `null`, и добавляется примечание
  `unresolved: <message>`.
- Запись никогда не содержит содержимого промптов или учетных данных: любое поле вне схемы, любой ключ с именем
  `prompt` и любой ключ, похожий на секрет, отклоняется (код завершения `5`, ничего не добавляется). Строка не длиннее
  4096 байт; файл только дополняется.
- Записывающие: `aidlc-models record`, который вызывает оркестрирующая сессия после каждого запуска исполнителя
  (`bolt-start`, шаг 7), и `aidlc-hook subagent-stop`. Для рабочего процесса Orca `record --orca-dispatch <id>` читает
  расход из `orca orchestration worker-show`; если в выводе нет расхода, расход остается `null` с примечанием
  `usage:`. Хук записывает каждую разрешенную остановку роли `aidlc-*` для ее стадии `verify.*` и первого активного
  bolt: он суммирует `message.usage` транскрипта роли (сообщения ответов модели без повторов по `message.id`), берет модель
  последнего учтенного сообщения как наблюдаемую модель и хранит учтенные сообщения в `model-runs.state.json`, поэтому
  следующая остановка того же транскрипта записывает только новые сообщения и каждый запуск учитывается один раз.
- Если наблюдаемая модель не совпадает с назначенной, запись получает примечание
  `model-mismatch: assigned <a>, observed <o>`. Алиас совпадает с наблюдаемым id провайдера, который содержит его как
  сегмент, отделенный `-` (`sonnet` совпадает с `claude-sonnet-5-5`).
- `aidlc-models summary --bolt <id>` записывает таблицу `Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost`
  под `### Model Usage` в `bolt.md` между маркерами `<!-- aidlc-models:summary:start -->` и
  `<!-- aidlc-models:summary:end -->`; повторный запуск заменяет таблицу. Для примера:

```text
### Model Usage

<!-- aidlc-models:summary:start -->
| Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| construction.simple.implement | subagent | standard | sonnet | medium | 1 | 194750 | 0.7332 |
| construction.simple.test | subagent | standard | sonnet | medium | 1 | unknown | unknown |
<!-- aidlc-models:summary:end -->
```

- `aidlc-models report --bolt <id>` или `--intent <id>` печатает итоги, стоимость по стадиям, уровням и моделям,
  записи с неизвестным расходом (исключаются из итогов) и сигналы качества каждого bolt из `verification/` (результаты
  шлюзов, раунды, эскалации, подтвержденные замечания). `--baseline <tier>` пересчитывает записанные токены по цене
  первой модели-кандидата уровня и печатает стоимость базового варианта, фактическую стоимость и разницу в USD и
  процентах:

```text
$ aidlc-models report --bolt indexer-core-chunking-87d7fac1 --baseline deep
totals: runs 1 | input 182340 | output 12410 | cost 0.7332 | price unknown 0

by stage
  construction.simple.implement | runs 1 | input 182340 | cache write 0 | cache read 0 | output 12410 | cost 0.7332

by tier
  standard | runs 1 | input 182340 | cache write 0 | cache read 0 | output 12410 | cost 0.7332

by model
  sonnet | runs 1 | input 182340 | cache write 0 | cache read 0 | output 12410 | cost 0.7332

baseline: tier deep, model opus
  baseline cost 3.6658
  actual cost 0.7332
  difference -2.9327 (-80.00%)

usage unknown (1), excluded from totals
  2026-10-15T22:50:25Z construction.simple.test subagent

quality
  indexer-core-chunking-87d7fac1: no verification data
```

Цены задаются в USD за миллион токенов в `prices` правил проекта. Стоимость запуска равна
`input / 1e6 * in + cache_creation / 1e6 * in * 1.25 + cache_read / 1e6 * in * 0.1 + output / 1e6 * out`, где `in`
и `out` — цены наблюдаемой модели; без наблюдаемой модели или когда у наблюдаемой модели нет цены и она совпадает с
назначенной — цены назначенной модели; неизвестные величины кэша считаются `0`. Сводки и отчеты вычисляют стоимость по
токенам и текущей таблице цен, поэтому отчет воспроизводим по записям и ценам.

## 9. Пример

Проект использует `claude-code`. Сопровождающий проекта подтверждает файл кандидатов, подготовленный по документации клиента, и
запускает обнаружение:

```sh
$ aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml
opus  deep  docs  skipped
sonnet  standard,deep  docs  skipped
haiku  fast  manual  skipped
wrote memory-bank/model-selection.yaml
```

Правила проекта тогда содержат профиль и правила команды (часть с профилем записывает `discover`):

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
      opus: { source: docs, probe: skipped, effort: [low, medium, high, max] }
      sonnet: { source: docs, probe: skipped, effort: [low, medium, high, max] }
      haiku: { source: manual, probe: skipped, effort: [low, medium, high] }
stages:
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

Разработчик без доступа к `haiku` пишет персональные настройки:

```yaml
schema: aidlc-models-local/v1
client: claude-code
executor: auto
unavailable_models: [haiku]
```

У bolt `indexer-core-chunking-87d7fac1` оценки из upstream равны 2+1+1+2. Планирование сохраняет уровень, старт bolt
замораживает назначение, а стадия implement для этого разработчика переходит с `fast` на `standard`:

```sh
$ aidlc-models complexity --bolt indexer-core-chunking-87d7fac1
bolt indexer-core-chunking-87d7fac1: complexity low (rubric); score 6 (2+1+1+2) -> low
$ aidlc-models freeze --bolt indexer-core-chunking-87d7fac1
froze bolt indexer-core-chunking-87d7fac1: memory-bank/bolts/indexer-core-chunking-87d7fac1/models/assignment.json (3 stages)
$ aidlc-models resolve --stage construction.simple.implement --bolt indexer-core-chunking-87d7fac1
stage          construction.simple.implement
client         claude-code
tier           standard (catalogue)
model          sonnet (profile)
effort         medium (tier_effort)
client effort  medium
complexity     low (rubric)
source         frozen
note           fallback: fast -> standard
```

Затем `aidlc-run start` выбирает бэкенд (раздел 7), рабочий выполняется на `construction.worker`, запуск записывается, а при
завершении `summary` записывает таблицу расхода в `bolt.md`.

## 10. Диагностика

| Сообщение | Причина | Действие |
|-----------|---------|----------|
| `Model selection is not set up; run the model-setup skill of the master agent to enable it.` | `memory-bank/model-selection.yaml` не существует; стадии выполняются в сессии | Запустить skill `model-setup` |
| `stage <key>: no discovered models for client <client>; run model discovery (model-setup)` | В профиле проекта для клиента нет кандидатов | Запустить skill `model-setup` или `aidlc-models discover` |
| `stage <key>: no available model for tier <tier> (unavailable: ...)` | Каждый кандидат уровня и уровней, которые может попробовать политика, запрещен, не разрешен или недоступен | Проверить `unavailable_models` и `available_models`, списки проекта, `on_unavailable` и границы уровней стадии; `doctor` показывает каждую затронутую стадию |
| `unknown stage key "<key>"; close matches: ...` | Ключ стадии, которого нет в каталоге (опция команды или ключ под `stages`) | Использовать один из перечисленных ключей |
| `client "<client>" is not defined in the catalogue` | `--client`, персональный `client` или `default_client` называет неизвестного клиента | Использовать `claude-code`, `codex` или клиента, добавленного в каталог |
| `<file>: invalid model configuration`, затем `<path>: <message>` | Ошибка схемы файла конфигурации с путем ключа и допустимыми значениями | Исправить названные ключи; синтаксическая ошибка YAML также печатает строку и столбец |
| `allowed only in memory-bank/model-selection.yaml, not in the personal file` | Ключ, допустимый только в проекте, в персональном файле | Перенести ключ в правила проекта или удалить его |
| `secret-like key is not allowed in this file; the value is not shown` | Ключ с `key`, `token`, `secret` или `password` в персональном файле | Удалить ключ; учетные данные хранить в конфигурации клиента |
| `the bolt assignment is already frozen; use force to replace it` | `freeze` для начатого bolt | Оставить замороженное назначение или запустить `freeze --force` для осознанного повторного разрешения |
| `bolt <id> has a frozen assignment; the level of a started bolt is not changed` | `complexity` для замороженного bolt | Задать уровень до старта bolt; осознанное изменение начатого bolt требует удаления `models/assignment.json`, затем `complexity` и `freeze` |
| `--set requires a non-empty --reason` | Переопределение без причины | Передать `--reason <text>` |
| Отказ вызова `Agent`: `<type> must run on model <model> (bolt <id>, stage <key>); got <value>` | Вызов `Agent` роли проверки запрашивает другую модель или усилие | Породить роль без `model` и `effort` или с назначенными значениями |
| `personal availability needs --probe or an explicit --available list` | `discover --personal` без источника доступности | Добавить `--probe` или `--available <ids>` |
| `no candidates for client <client>: the client has no list command and no candidate file was given; run the model-setup skill` | `discover` без файла кандидатов для клиента без команды списка | Подготовить файл кандидатов и передать `--candidates` |
| `client <client>: discovery is <n> days old` (`doctor`) | `discovered_at` старше `discovery.max_age_days` | Запустить `model-setup` снова |
| `bolt <id>: legacy executor field; use models.pin` (`doctor`) | Запланированный или выполняемый bolt с `executor:` | Заменить поле на `models.pin` |

`aidlc-models doctor` — первая диагностика: он проверяет три слоя и печатает уровень, модель, усилие и определяющие
слои каждой стадии при каждом уровне сложности для текущего человека и клиента, с флагами `fallback`, `clamped` и
`failed`, затем предупреждения.

## 11. Эксплуатационные заметки

- Правила репозитория: `memory-bank/model-selection.yaml` этого репозитория содержит обнаруженный профиль `claude-code`
  (`fast: [haiku]`, `standard: [sonnet]`, `deep: [opus, fable]`, усилие отображено один к одному), `min_tier: deep` для
  `verify.security-verifier`, `discovery.max_age_days: 30` и таблицу цен. С ним шесть ролей при сложности `medium`
  разрешаются в модели из frontmatter своих определений.
- Детерминизм: одни и те же входные данные дают одно и то же назначение; `resolve --json` печатает его с ключами,
  отсортированными на каждом уровне, поэтому выводы можно сравнивать побайтно.
- Доступность моделей различается между людьми. Разработчик отмечает в персональном файле модели, которыми не может
  пользоваться; разрешение затем дает допустимое назначение или явный отказ, но никогда не вызов недоступной модели.
- Обнаружение повторяется, когда модели клиента меняются или когда `doctor` сообщает о его давности. Проверка делает
  один минимальный вызов на кандидата и может стоить небольшую сумму; она выполняется только с `--probe`.
- Bolt в работе сохраняет замороженное назначение. Чтобы перевести начатый bolt на новые правила, владелец bolt
  осознанно запускает `freeze --force`; записи запусков прежних стадий сохраняют старое назначение.
- Файлы читаются и записываются без следования символическим ссылкам: ссылка на файл bolt, на замороженное назначение
  или на файл настроек, записываемый `discover`, отклоняется.
- Подпроцессы (`orca`, команды списка и проверки) запускаются из массивов аргументов с таймаутами, никогда через shell;
  id моделей проверяются до того, как становятся аргументами.
- Стоимость и качество проверяются относительно базового варианта «все `deep`» по процедуре из
  [Измерение стоимости и качества](measurement.md).

## 12. Связанные документы

- [Справочник по конфигурации](configuration.md)
- [Измерение стоимости и качества](measurement.md)
- [Маршрутизация на бесплатные модели](free-routing.md)
- [Параллельное выполнение bolt](../execution/guide.md)
- [Цикл проверяемой разработки](../verification/loop.md)
- [Роли верификаторов и исполнителей](../verification/roles.md)
- [Методология AI-DLC](../aidlc/methodology.md)
- [Вендоринг и обновление](../aidlc/vendoring.md)
