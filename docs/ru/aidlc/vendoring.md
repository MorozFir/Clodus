# Вендоринг и обновление базы AI-DLC

[English](../../en/aidlc/vendoring.md)

## 1. Назначение

Поток AI-DLC из specs.md не устанавливается установщиком upstream. Репозиторий хранит закрепленную, никогда не
редактируемую копию потока upstream, управляемое данными отображение на установленную структуру и упорядоченный набор
записанных патчей. Утилита командной строки `aidlc-sync` доказывает, что установленные файлы равны "закрепленная копия
+ отображение + патчи", восстанавливает их, записывает новые локальные изменения как патчи и обновляет базу до новой
версии upstream трехсторонним слиянием по каждому патчу. Руководство описывает структуру, манифест, отображение, каждый
патч, все команды, коды завершения, процедуру обновления, режимы отказов и известные проблемы upstream. Как работает
сама методология, описано в [Методология AI-DLC](methodology.md).

## 2. Термины

| Термин | Значение |
|--------|----------|
| Pristine `P(ref)` | Дерево upstream `src/flows/aidlc` на `ref`, хранится побайтно идентичным в `third_party/specsmd/aidlc/` |
| Отображение `map()` | Список правил из путей pristine в один или несколько целевых путей |
| Материализованная база `M(ref)` | `map(P(ref))`: целевое дерево без патчей |
| Патч `p_i` | Unified diff относительно `M(ref)` с предшествующими патчами, хранится в `third_party/specsmd/patches/<patch-id>.patch` |
| Цель `T(ref)` | `M(ref)` плюс все патчи по порядку: ожидаемое содержимое установленных файлов |
| Рабочий файл `W` | Фактический файл в рабочем дереве |
| Дрейф | `W` отличается от `T(ref)` для отображенного целевого пути (`missing` или `modified`) |
| Overlay | Файлы проекта внутри установленных каталогов; `aidlc-sync` их никогда не записывает |

```mermaid
flowchart LR
  P[копия pristine] -->|отображение| M[материализованная база]
  M -->|патчи по порядку| T[ожидаемые цели]
  T -->|verify сравнивает| W[файлы рабочего дерева]
  O[файлы overlay] -.->|не записываются| W
```

## 3. Структура

```text
third_party/specsmd/
├── aidlc/
├── UPSTREAM.yaml
├── patches/
│   ├── symbolic-ids.patch
│   ├── stale-paths.patch
│   └── agent-frontmatter.patch
└── .lock
.specsmd/
├── manifest.yaml
└── aidlc/
.claude/
├── commands/specsmd-*.md
└── agents/specsmd-*.md
.aidlc-sync/
integrations/specsmd/
├── bin/aidlc-sync
└── src/vendor/
```

| Путь | Содержимое | Кто записывает |
|------|------------|----------------|
| `third_party/specsmd/aidlc` | Pristine-поток upstream, 66 файлов на `v0.1.74` | только `aidlc-sync upgrade` |
| `third_party/specsmd/UPSTREAM.yaml` | Происхождение, перечень файлов, отображение, список патчей, overlay, требования | `aidlc-sync patch`, `aidlc-sync upgrade` |
| `third_party/specsmd/patches` | Один unified diff на патч | `aidlc-sync patch`, `aidlc-sync upgrade` |
| `third_party/specsmd/.lock` | Эксклюзивная блокировка выполняющейся команды (id процесса и возраст) | каждая команда, удаляется при выходе |
| `.specsmd/aidlc/` | Установленный поток (отображенный и пропатченный) плюс файлы overlay | `aidlc-sync materialize`, `aidlc-sync upgrade` |
| `.claude/commands/specsmd-*.md`, `.claude/agents/specsmd-*.md` | Установленные командные файлы и их копии | `aidlc-sync materialize`, `aidlc-sync upgrade` |
| `.specsmd/manifest.yaml` | Установочный манифест в формате upstream (`flow`, `version`, `installed_at`, `tools`) | `aidlc-sync materialize`, `aidlc-sync upgrade` |
| `.aidlc-sync` | Подготовка, откат, резервные копии и состояние прерванного обновления; игнорируется git | каждая записывающая команда |
| `integrations/specsmd/bin/aidlc-sync` | Лаунчер собранной утилиты | сборка (`npm ci`) |

`third_party/` лежит вне `.specsmd/`, поэтому удаление `.specsmd/` не может уничтожить закрепленную копию или патчи. Каталог не называется `vendor/`, потому что инструментарий Go считает корневой `vendor/` каталогом vendor модуля.
`.gitattributes` задает `third_party/specsmd/** -text`, поэтому git никогда не преобразует переводы строк закрепленной
копии.

## 4. Манифест `third_party/specsmd/UPSTREAM.yaml`

Фрагмент текущего манифеста (`pristine.files`, `patches` и `installed_manifest.tools` сокращены):

```yaml
schema: specsmd-vendor/v1
upstream:
  repository: https://github.com/fabriqaai/specs.md
  package: specsmd
  version: 0.1.74
  ref: v0.1.74
  commit: 3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6
  subdir: src/flows/aidlc
  tree: f668567c50ee8a072de711bc4b239e97fcb359df
  npm:
    tarball_shasum: eae47a4c616d25b360dce8915521148a67ff5925
    git_head: 3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6
  fetched_at: 2026-10-05T14:15:14Z
pristine:
  path: third_party/specsmd/aidlc
  files:
    "README.md": { sha256: "a417cd87132188017eca837e63a73aea8805faed7f0a5958fa0dcd8bea7b150b", mode: "100644" }
mapping:
  - from: "commands/{name}.md"
    to:
      - ".claude/commands/specsmd-{name}.md"
      - ".claude/agents/specsmd-{name}.md"
  - from: "{path}"
    to:
      - ".specsmd/aidlc/{path}"
patches:
  - id: symbolic-ids
    file: third_party/specsmd/patches/symbolic-ids.patch
    summary: "Replace ordinal {NNN}/{UUU}/{SSS}/{BBB} naming with symbolic slugs: ..."
    rationale: CLAUDE.md section 4
    targets:
      - .specsmd/aidlc/memory-bank.yaml
    base_sha256: { ".specsmd/aidlc/memory-bank.yaml": "1a9f5586..." }
    result_sha256: { ".specsmd/aidlc/memory-bank.yaml": "8031223e..." }
    upstreamable: false
overlay:
  - ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md"
  - ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/**"
installed_manifest:
  path: .specsmd/manifest.yaml
requirements:
  node: ">=20.19"
  script_dependencies:
    - fs-extra
    - js-yaml
```

| Поле | Значение |
|------|----------|
| `schema` | Формат манифеста, `specsmd-vendor/v1` |
| `upstream.repository` | Git-репозиторий upstream |
| `upstream.package` | npm-пакет upstream |
| `upstream.version` | Версия upstream |
| `upstream.ref` | Тег или коммит, из которого взята копия pristine |
| `upstream.commit` | Разрешенный id коммита |
| `upstream.subdir` | Каталог потока в upstream, `src/flows/aidlc` |
| `upstream.tree` | Git tree id каталога `upstream.subdir` на `upstream.commit`; копия pristine должна давать этот хеш |
| `upstream.npm` | npm-происхождение той же версии |
| `upstream.npm.tarball_shasum` | sha1 npm-архива |
| `upstream.npm.git_head` | `gitHead` npm-пакета; равен `upstream.commit` |
| `upstream.fetched_at` | Время получения копии pristine |
| `pristine.path` | Расположение копии pristine, `third_party/specsmd/aidlc` |
| `pristine.files` | Перечень: sha256 и режим git каждого файла pristine, отсортированы по пути |
| `mapping` | Упорядоченные правила `from` -> `to`; для каждого файла pristine применяется первое подходящее правило |
| `patches` | Упорядоченный список патчей; патчи применяются в порядке списка |
| `patches[].id` | Id патча в kebab-case, уникальный |
| `patches[].file` | Путь к файлу патча |
| `patches[].summary` | Что меняет патч |
| `patches[].rationale` | Зачем нужен патч |
| `patches[].targets` | Целевые файлы, которыми владеет патч |
| `patches[].base_sha256` | sha256 каждой цели до патча; несовпадение означает устаревший патч |
| `patches[].result_sha256` | sha256 каждой цели после патча |
| `patches[].upstreamable` | Можно ли предложить изменение в upstream |
| `overlay` | Glob по целевым путям, которые `aidlc-sync` никогда не записывает |
| `installed_manifest.path` | Расположение установочного манифеста, `.specsmd/manifest.yaml` |
| `installed_manifest.tools` | Ключи инструментов для `tools` установочного манифеста; единственный ключ выбирает структуру `.claude/` |
| `requirements.node` | Минимальная версия Node.js |
| `requirements.script_dependencies` | Пакеты, которые должны разрешаться из `.specsmd/aidlc/scripts/` |

Правила проверки: `schema` известна; каждая запись `pristine.files` существует с записанными sha256 и режимом, и других
файлов нет; id патчей в kebab-case и уникальны; `targets` — отображенные пути; ни один glob overlay не совпадает с
отображенным целевым путем; отображение тотально (каждый файл pristine отображается хотя бы в одну цель) и инъективно
(никакие два файла pristine не отображаются в одну цель). Нарушение останавливает любую команду с кодом 5 (или 6 при
коллизии overlay).

## 5. Отображение

Отображение воспроизводит установщик upstream для структуры `.claude/`:

| Правило | Путь pristine | Целевые пути |
|---------|---------------|--------------|
| 1 | `commands/{name}.md` | `.claude/commands/specsmd-{name}.md` и `.claude/agents/specsmd-{name}.md` |
| 2 | `{path}` | `.specsmd/aidlc/{path}` |

`{name}` совпадает с одним сегментом пути, `{path}` — с любой глубиной; применяется первое подходящее правило.
Отображение — это данные: изменение структуры upstream обрабатывается правкой `UPSTREAM.yaml`, а не кода. Файлы в
установленных каталогах, которые не являются ни отображенными целями, ни overlay, сообщаются как сироты (только
предупреждение).

## 6. Набор патчей

### 6.1 Формат и правила

- Патч — unified diff с путями относительно корня репозитория (`a/<target>`, `b/<target>`), 3 строками контекста,
  переводами строк LF и без строк `index`.
- Каждый патч владеет объявленным набором целевых файлов (`targets`). Два патча могут менять один файл; порядок в
  списке манифеста — порядок применения.
- Применение строгое: каждая строка контекста и удаляемая строка должна совпасть на своей позиции, без смещения и
  нечеткости. `base_sha256` и `result_sha256` обнаруживают устаревший патч до и после применения.
- Изменение файла, который затрагивает и более поздний патч, записывается в последний патч, затрагивающий этот файл.

| Порядок | Патч | Файл | Цели |
|---------|------|------|------|
| 1 | `symbolic-ids` | `third_party/specsmd/patches/symbolic-ids.patch` | 30 файлов в `.specsmd/aidlc/` |
| 2 | `stale-paths` | `third_party/specsmd/patches/stale-paths.patch` | 9 файлов: `.claude/commands/specsmd-*.md`, `.claude/agents/specsmd-*.md`, `.specsmd/aidlc/agents/operations-agent.md` |
| 3 | `agent-frontmatter` | `third_party/specsmd/patches/agent-frontmatter.patch` | 4 файла: `.claude/agents/specsmd-*.md` |

### 6.2 `symbolic-ids`

Заменяет порядковое именование `{NNN}/{UUU}/{SSS}/{BBB}` символьными slug.

- `memory-bank.yaml`: блок именования `{intent-slug}`, `{unit-slug}`, `{story-slug}.md`, `{unit-slug}-{bolt-slug}/`
  и комментарии структуры (фиксирует локальную правку, существовавшую до вендоринга).
- `skills/inception/bolt-plan.md`, раздел 7.2: символьный id bolt с проверкой коллизий по `memory-bank/`,
  `git branch -a` и `git ls-tree` ветки `dev`; правила id в `bolt-replan.md` и `intent-create.md`.
- `scripts/artifact-validator.cjs`: регулярное выражение именования `^[a-z0-9]+(?:-[a-z0-9]+)*$` (старые имена вида
  `001-name` по-прежнему проходят) и его сообщения; `scripts/bolt-complete.cjs`: только комментарии.
- Путь bolt в `inception-agent.md` и id в `bolt-template.md`; числовые примеры имен в навыках и шаблонах заменены
  символьными; `analyze-context.md` находит bolt по полю frontmatter `unit` вместо glob `bolt-{unit}-*`. Нумерация ADR
  (`adr-001-*`) сохранена.

Обоснование: `CLAUDE.md`, раздел 4 требует символьных идентификаторов, которые можно создавать в параллельных ветках
без коллизий.

### 6.3 `stale-paths`

Направляет командные файлы и их копии на установленную структуру:

- `src/flows/aidlc/agents/` -> `.specsmd/aidlc/agents/`
- `.specsmd/skills/` -> `.specsmd/aidlc/skills/`
- `.specsmd/bolt-types/` -> `.specsmd/aidlc/templates/construction/bolt-types/`
- пункт construction "Plan Bolts" -> навык inception `bolt-plan`
- `.specsmd/aidlc/agents/operations-agent.md`: пункт меню -> `navigator.md`; строка rollback удалена, потому что
  навыка rollback не существует

Обе копии (`.claude/commands/` и `.claude/agents/`) патчатся одинаково. Обоснование: упомянутые пути upstream не
существуют в установленной структуре, поэтому командные файлы не могут загрузить определения фаз, навыки и типы bolt.

### 6.4 `agent-frontmatter`

Добавляет поле `name: specsmd-<x>-agent` над существующим `description` в `.claude/agents/specsmd-*.md`; командные
файлы не меняются. Обоснование: загрузчик файлов определений в `.claude/agents/` требует `name`, а копии upstream —
побайтные копии командных файлов без него. `aidlc-sync doctor` проверяет `name` и `description` в каждом
`.claude/agents/*.md`.

### 6.5 `autonomy-check-on-activation`

Зарегистрирован после `coordinator-loop-skills`; цели — `.specsmd/aidlc/agents/inception-agent.md` и
`.specsmd/aidlc/agents/construction-agent.md`. В оба определения агентов добавлен шаг в разделе «On Activation»: он
выполняет `aidlc-run autonomy get --intent <intent-id>` для intent, с которым идёт работа, и, если выведенный источник не
`intent` (у intent нет собственного ключа `autonomy:`, как у `requirements.md`, написанного вручную), спрашивает
разработчика об уровне `supervised`, `assisted` или `autonomous` до любой работы с артефактами или bolt и записывает
ответ командой `aidlc-run autonomy set --intent`. Формы `.claude/agents/` и `.claude/commands/` лишь ссылаются на эти
определения и не изменяются патчем. Обоснование: уровень спрашивал только шаг 0a навыка `create-intent`, поэтому intent,
созданный вручную, выполнялся на уровне проекта по умолчанию без вопроса ([Интерфейс разработчика](../execution/human-interface.md),
раздел 4.1). После изменения патча `aidlc-sync verify` должен сообщать об отсутствии дрейфа.

### 6.6 Известные проблемы upstream, не исправленные патчами

| Проблема | Последствие | Обработка |
|----------|-------------|-----------|
| `bolt-complete.cjs` читает `--last-stage` как `process.argv['--last-stage']` | Параметр всегда игнорируется | Не полагаться на него; перед завершением bolt должен быть в `in-progress` |
| `updateUnitStatus` в `bolt-complete.cjs` сопоставляет bolt только по `unit`, без учета intent | Неверный статус unit, если два intent используют один slug unit | Slug units уникальны во всем репозитории (проверка id перед созданием) |
| Жестко заданные списки типов bolt в `bolt-plan.md` и `construction-agent.md` | `tdd-verified-construction-bolt` не предлагается без явного указания | Выбирается через `default_bolt_type` в `unit-brief.md` или `type` в `bolt.md` (`CLAUDE.md`, раздел 7) |
| Панель мониторинга и расширение редактора из upstream разбирают каталоги intent выражением `^(\d{3})-(.+)$` | Символьные каталоги intent пропускаются | Задокументированное ограничение; memory bank читается напрямую |

### 6.6 Overlay

Файлы overlay находятся внутри установленных каталогов, но принадлежат проекту:
`.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` и каталог
`.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/`. `aidlc-sync` их никогда не
записывает; они восстанавливаются из git. Файл overlay не должен называться `specsmd-*`, потому что установщик upstream
удаляет такие файлы (`aidlc-sync doctor` сообщает об этом).

## 7. Справочник команд `aidlc-sync`

### 7.1 Вызов

Утилита собирается командой `npm ci` в корне репозитория (`prepare` компилирует `integrations/specsmd/dist/`). Лаунчер
`integrations/specsmd/bin/aidlc-sync` определяет корень репозитория через `git rev-parse --show-toplevel` и запускает
собранный файл; если сборки нет, он выводит `run "npm ci" at the repository root` и завершается с кодом 5.

```sh
npm ci
export PATH="$PWD/integrations/specsmd/bin:$PATH"
aidlc-sync --help
```

```text
$ aidlc-sync --help
Usage: aidlc-sync <command> [options]

Verify, materialize and upgrade the vendored AI-DLC flow

Commands:
  status       Show the pinned upstream version, patches, drift summary and pending upgrade
  verify       Verify pristine integrity, patch applicability, drift and overlay collisions
  doctor       Run verify plus environment checks
  materialize  Write all mapped targets from pristine + patches and the installed manifest
  patch        List, record or drop recorded patches
  upgrade      Rebase every recorded patch onto a new upstream with a three-way merge

Global options:
  --json               Print a JSON result object on stdout
  --log-level <level>  Log level on stderr (default warn)
  -h, --help           Show help
```

Глобальные параметры каждой команды и подкоманды: `--json` выводит в stdout один JSON-объект с
`schema: aidlc-sync/v1`, `command`, `ok`, `exit_code` и результатом команды; `--log-level <level>` (`debug`, `info`,
`warn`, `error`, также `AIDLC_LOG_LEVEL`) управляет журналом в stderr; `-h`, `--help` выводит справку команды.
Результаты идут в stdout, журнал и ошибки — в stderr.

Каждая команда берет блокировку `third_party/specsmd/.lock`. Записывающие команды готовят файлы в `.aidlc-sync/` и
перемещают их на место только при успехе всей команды; при любой ошибке исходные файлы восстанавливаются. Устаревшая
блокировка (процесс завершен) удаляется автоматически.

### 7.2 `aidlc-sync status`

Показывает закрепленную версию, коммит и дерево, патчи с числом целей, число дрейфующих файлов, overlay и незавершенное
обновление. Только чтение.

```text
$ aidlc-sync status
version: 0.1.74 (v0.1.74)
commit: 3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6
tree: f668567c50ee8a072de711bc4b239e97fcb359df
patches:
  1. symbolic-ids (30 targets)
  2. stale-paths (9 targets)
  3. agent-frontmatter (4 targets)
drift: 0
overlay: 2 globs, 5 files
pending upgrade: none
```

```sh
aidlc-sync status --json
```

### 7.3 `aidlc-sync verify`

Проверка только на чтение для CI, выполняется в `npm run check`:

1. Проверяет манифест.
2. Проверяет копию pristine: sha256 и режим каждого файла, набор файлов и git tree id (вычисляется через временный
   индекс) относительно `upstream.tree`. Несовпадение завершает команду с кодом 5.
3. Строит `T` в памяти; патч, который не применяется точно, завершает команду с кодом 4 и называет патч.
4. Сравнивает каждую отображенную цель с `T`; отсутствующий или измененный файл — дрейф (код 4) с патчами-владельцами
   файла в качестве кандидатов.
5. Проверяет, что ни один glob overlay не совпадает с отображенной целью (код 6).
6. Проверяет, что зависимости скриптов разрешаются из `.specsmd/aidlc/scripts/` (только предупреждение).

```text
$ aidlc-sync verify
pristine: 66 files, tree matches
patch symbolic-ids: ok
patch stale-paths: ok
patch agent-frontmatter: ok
drift: 0
result: OK
```

Пример дрейфа после ручной правки и удаления файла:

```text
$ aidlc-sync verify
pristine: 66 files, tree matches
patch symbolic-ids: ok
patch stale-paths: ok
patch agent-frontmatter: ok
drift: 2
  missing .claude/commands/specsmd-master-agent.md (patch candidates: stale-paths)
  modified .specsmd/aidlc/skills/construction/bolt-start.md (patch candidates: symbolic-ids)
result: exit 4
```

Без `node_modules/` проверка зависимостей добавляет строку
`warning: dependency: fs-extra is not resolvable from .specsmd/aidlc/scripts/ (run "npm ci" at the repository root)`.

### 7.4 `aidlc-sync doctor`

Выполняет `verify` и проверяет окружение: версию Node.js (`requirements.node`), версию git (2.40 или новее, нужна для
`git merge-file -p --diff3`), зависимости скриптов (здесь это ошибка, код 5), frontmatter `name` и `description` в
каждом `.claude/agents/*.md` (код 4) и отсутствие файлов overlay с именем `specsmd-*` (код 4). Код завершения — самая
серьезная проблема: 5 важнее 6, 6 важнее 4.

```text
$ aidlc-sync doctor
node: X.Y.Z (required 20.19)
git: X.Y.Z (required 2.40)
dependency fs-extra: resolvable
dependency js-yaml: resolvable
result: OK
```

`X.Y.Z` обозначает установленные версии.

### 7.5 `aidlc-sync materialize`

Записывает каждую отображенную цель как `T` и записывает `.specsmd/manifest.yaml` (`flow: aidlc`, `version`,
`installed_at`, `tools`; перезаписывается только при изменении содержимого). Файлы overlay и неотображенные файлы
никогда не затрагиваются; сироты сообщаются как предупреждения.

| Параметр | Действие |
|----------|----------|
| `--dry-run` | Выводит запланированные записи и ничего не меняет |
| `--force` | Перезаписывает дрейфующие цели после сохранения резервной копии в `.aidlc-sync/backup/` |

Без `--force` измененная цель останавливает команду с кодом 4 до какой-либо записи.

```text
$ aidlc-sync materialize --dry-run
dry run: nothing written
installed manifest: unchanged
```

```text
$ aidlc-sync materialize
create .claude/commands/specsmd-master-agent.md
update .specsmd/aidlc/skills/construction/bolt-start.md
drift: .specsmd/aidlc/skills/construction/bolt-start.md (use --force to overwrite)
written: 0 file(s)
installed manifest: unchanged
$ aidlc-sync materialize --force
create .claude/commands/specsmd-master-agent.md
update .specsmd/aidlc/skills/construction/bolt-start.md
drift: .specsmd/aidlc/skills/construction/bolt-start.md (use --force to overwrite)
written: 2 file(s)
installed manifest: unchanged
```

### 7.6 `aidlc-sync patch`

`aidlc-sync patch list` выводит патчи в порядке применения с их целями (`--json` добавляет summary, rationale и
хеши):

```text
$ aidlc-sync patch list
1. symbolic-ids: .specsmd/aidlc/agents/inception-agent.md, .specsmd/aidlc/memory-bank.yaml, ...
2. stale-paths: .claude/agents/specsmd-construction-agent.md, ...
3. agent-frontmatter: .claude/agents/specsmd-construction-agent.md, ...
```

`aidlc-sync patch record <patch-id>` записывает локальные изменения отображенных целей как патч: разницу между
состоянием до патча (закрепленная копия + отображение + предшествующие патчи) и рабочим деревом.

| Параметр | Действие |
|----------|----------|
| `--files <target>` | Записываемый целевой файл; можно повторять. По умолчанию: для нового патча все измененные цели, для существующего — его текущие цели |
| `--summary <text>` | Однострочное описание, сохраняется в манифесте |
| `--rationale <text>` | Зачем нужен патч, сохраняется в манифесте |

- Новый id добавляется в конец списка патчей; существующий id заменяется на месте и сохраняет позицию.
- Файл, который затрагивает и более поздний патч, отклоняется (код 2) с именем последнего патча, затрагивающего его;
  изменение записывается туда.
- Удаленную цель записать нельзя (код 2); запись, после которой существующий патч станет пустым, отклоняется с
  подсказкой `patch drop`.

```text
$ aidlc-sync patch record bolt-status-note --files .specsmd/aidlc/skills/construction/bolt-status.md --summary "Add a local note to bolt-status" --rationale "Project rule"
created patch "bolt-status-note" with 1 file(s)
$ aidlc-sync patch record stale-paths --files .claude/agents/specsmd-master-agent.md
error: .claude/agents/specsmd-master-agent.md is touched by later patch "agent-frontmatter"; record the change in the last patch touching the file: agent-frontmatter
```

`aidlc-sync patch drop <patch-id>` удаляет патч, от которого не зависит ни один более поздний патч, и выводит
`run "aidlc-sync materialize --force" to restore the files`; патч, файлы которого затрагивает более поздний патч,
отклоняется (код 2).

```text
$ aidlc-sync patch drop bolt-status-note
dropped patch "bolt-status-note"; run "aidlc-sync materialize --force" to restore the files
$ aidlc-sync patch drop stale-paths
error: patch "stale-paths" cannot be dropped: later patches depend on its files (agent-frontmatter)
```

### 7.7 `aidlc-sync upgrade`

Переносит каждый патч на новую версию upstream.

| Параметр | Действие |
|----------|----------|
| `--ref <tag\|commit>` | Тег или коммит upstream; обязателен для запуска |
| `--source <git\|npm\|dir>` | `git` (по умолчанию): поверхностный sparse-клон `upstream.subdir`; `npm`: `npm pack` с проверкой shasum, integrity и `gitHead`; `dir`: офлайн-копия |
| `--from <dir>` | Каталог с деревом потока upstream; только с `--source dir` |
| `--expect-tree <id>` | Ожидаемый git tree id; обязателен с `--source dir` |
| `--allow-drift` | Запускает обновление при дрейфе; дрейфующие файлы сливаются как локальная сторона |
| `--dry-run` | Выводит план и ничего не записывает вне `.aidlc-sync/` |
| `--continue` | Продолжает после разрешения конфликтов |
| `--abort` | Восстанавливает все затронутые файлы и удаляет сохраненное состояние |

Алгоритм:

1. Получить `P(new)` в `.aidlc-sync/new/` и проверить происхождение (tree id, npm `gitHead` и контрольную сумму).
   Несовпадение завершает команду с кодом 5 до любой записи.
2. Отказать в запуске при дрейфе (код 4), если не задан `--allow-drift`.
3. Построить `M(old)` и `M(new)`; новый файл upstream на пути overlay завершает команду с кодом 6.
4. Для каждого патча по порядку и каждого его файла выполнить
   `git merge-file -p --diff3 -L patched -L base -L upstream <patched> <base> <upstream>`, где `patched` — старая база
   с патчем, `base` — старая база, `upstream` — новая база с уже перенесенными патчами. Патч, ставший пустым, потому что
   upstream внес то же изменение, отбрасывается. Удаление пропатченного файла в upstream — конфликт `deleted-upstream`.
5. Непропатченные файлы заменяются новой версией upstream; добавленные в upstream файлы добавляются, удаленные в
   upstream — удаляются.
6. Без конфликтов: заменяются закрепленная копия, файлы патчей, манифест и установленные файлы, затем выполняется
   `verify` (код 0).
7. При конфликтах: слитый файл с маркерами записывается по целевому пути, состояние сохраняется в
   `.aidlc-sync/state.json`, команда завершается с кодом 3. `aidlc-sync upgrade --continue` перезаписывает
   незавершенный патч по разрешенным файлам и продолжает со следующего патча; `aidlc-sync upgrade --abort`
   восстанавливает все затронутые файлы из `.aidlc-sync/backup/` и удаляет состояние.

Пока состояние существует, новое обновление отклоняется; `--continue` и `--abort` нельзя сочетать с другими
параметрами обновления; `--continue` отклоняется, если `UPSTREAM.yaml` изменился после прерывания.

```sh
aidlc-sync upgrade --ref v0.1.75 --dry-run
aidlc-sync upgrade --ref v0.1.75
aidlc-sync upgrade --ref v0.1.75 --source npm
aidlc-sync upgrade --ref v0.1.75 --source dir --from /mnt/specs.md/src/flows/aidlc --expect-tree 1b32ecfbc3229746b28b2ef9357db8c75ec9ca93
aidlc-sync upgrade --ref v0.1.75 --allow-drift
aidlc-sync upgrade --continue
aidlc-sync upgrade --abort
```

## 8. Коды завершения

| Код | Имя | Значение |
|-----|-----|----------|
| 0 | `OK` | Успех, дрейфа нет |
| 1 | `ERROR` | Непредвиденная внутренняя ошибка |
| 2 | `USAGE` | Неверные аргументы или недопустимая операция с патчем |
| 3 | `CONFLICT` | Обновление остановлено с конфликтами слияния; состояние сохранено |
| 4 | `DRIFT` | Рабочие файлы отличаются от закрепленной копии + патчей, патч больше не применяется или в файле `.claude/agents/*.md` нет `name` или `description` |
| 5 | `PROVENANCE` | Несовпадение хеша pristine, дерева или контрольной суммы npm, неверный манифест, нет сборки или непригодное окружение |
| 6 | `COLLISION` | Путь overlay конфликтует с отображенным путем upstream |

## 9. Процедура обновления

### 9.1 Шаги

Обновление выполняется в тематической ветке от `dev`, например `feature/specsmd-v0-1-75`.

1. `aidlc-sync upgrade --ref vX.Y.Z --dry-run`: проверить план (добавленные, удаленные и измененные файлы upstream,
   чистые или конфликтующие патчи).
2. `aidlc-sync upgrade --ref vX.Y.Z`: при коде 3 разрешить конфликты, затем выполнить `aidlc-sync upgrade --continue`
   (повторять до кода 0) или отказаться через `aidlc-sync upgrade --abort`.
3. `aidlc-sync verify && npm run check`, затем закоммитить
   `chore(vendor): update specsmd aidlc flow to vX.Y.Z` и открыть merge request в `dev`.
4. Проверить, нужно ли перенести новые возможности типов bolt из upstream в `tdd-verified-construction-bolt`.

### 9.2 Разобранный пример: разрешение конфликта

Пусть upstream `v0.1.75` расширяет `note` именования intent в `memory-bank.yaml` — область, которую переписывает патч
`symbolic-ids`, — и добавляет файл `skills/construction/bolt-review.md`. Дерево берется из локальной копии:

```text
$ aidlc-sync upgrade --ref v0.1.75 --source dir --from /mnt/specs.md/src/flows/aidlc --expect-tree 1b32ecfbc3229746b28b2ef9357db8c75ec9ca93 --dry-run
upgrade to v0.1.75 (dry run)
  added skills/construction/bolt-review.md
  changed memory-bank.yaml
patch symbolic-ids: conflict
  conflict content .specsmd/aidlc/memory-bank.yaml (1 hunk(s))
patch stale-paths: clean
patch agent-frontmatter: clean
conflicts expected; nothing written
$ aidlc-sync upgrade --ref v0.1.75 --source dir --from /mnt/specs.md/src/flows/aidlc --expect-tree 1b32ecfbc3229746b28b2ef9357db8c75ec9ca93
upgrade to v0.1.75
  added skills/construction/bolt-review.md
  changed memory-bank.yaml
patch symbolic-ids: conflict
  conflict content .specsmd/aidlc/memory-bank.yaml (1 hunk(s))
conflict content .specsmd/aidlc/memory-bank.yaml
resolve the conflicts, then run "aidlc-sync upgrade --continue" (or "--abort")
```

Теперь `.specsmd/aidlc/memory-bank.yaml` содержит маркеры diff3. `patched` — текущий файл с патчем, `base` — старый
текст upstream, `upstream` — новый текст upstream:

```text
  intents:
<<<<<<< patched
    format: "{intent-slug}"
    example: "rag-indexing"
    note: "kebab-case, unique across all branches"
||||||| base
    format: "{NNN}-{intent-name}"
    example: "001-user-authentication"
    note: "3-digit prefix indicates order, kebab-case name"
=======
    format: "{NNN}-{intent-name}"
    example: "001-user-authentication"
    note: "3-digit prefix indicates order, kebab-case name, max 40 characters"
>>>>>>> upstream
```

Сравнение `base` с `upstream` показывает изменение upstream (ограничение длины); сравнение `base` с `patched`
показывает назначение патча (символьное именование). Разрешение сохраняет назначение патча и принимает изменение
upstream; все маркеры удаляются:

```text
  intents:
    format: "{intent-slug}"
    example: "rag-indexing"
    note: "kebab-case, unique across all branches, max 40 characters"
```

`aidlc-sync status` показывает незавершенное обновление, пока оно не закончено. `--continue` снова завершается с
кодом 3, пока остаются маркеры; после разрешения он перезаписывает патч и завершает обновление:

```text
$ aidlc-sync upgrade --continue
upgrade to v0.1.75
  added skills/construction/bolt-review.md
  changed memory-bank.yaml
drift modified .specsmd/aidlc/memory-bank.yaml
patch symbolic-ids: clean
patch stale-paths: clean
patch agent-frontmatter: clean
verify: exit 0
```

Обновление изменило `third_party/specsmd/aidlc/`, `third_party/specsmd/UPSTREAM.yaml`,
`third_party/specsmd/patches/symbolic-ids.patch`, `.specsmd/manifest.yaml` и установленные файлы; они коммитятся вместе одним коммитом.

## 10. Режимы отказов

| Отказ | Обнаружение | Обработка |
|-------|-------------|-----------|
| Был запущен `npx specsmd install` | `verify`: дрейф пропатченных файлов (патчи откатились) | `aidlc-sync materialize --force` восстанавливает цели; установщик не использовать |
| Был запущен `npx specsmd uninstall` | `.specsmd/` отсутствует: дрейф `missing` | `aidlc-sync materialize`; файлы overlay восстанавливаются из git |
| Ручная правка установленного файла upstream | дрейф `modified` | `aidlc-sync patch record <patch-id>` или откат файла |
| Upstream переписал пропатченную область | конфликт слияния при `upgrade` (код 3) | разрешить маркеры, `upgrade --continue` или `upgrade --abort` |
| Upstream удалил пропатченный файл | конфликт `deleted-upstream` | `upgrade --continue` убирает изменение этого файла из патча; если файл еще нужен, сохранить его как overlay |
| Upstream добавил файл на пути overlay | код 6 | переименовать файл overlay и обновить `overlay` в манифесте |
| Сеть недоступна | ошибка получения | `--source dir --from <dir> --expect-tree <id>` |
| Тег перемещен или npm-архив отличается от git | несовпадение дерева или `gitHead`, код 5 | ничего не записывается; проверить релиз upstream |
| Прерванный запуск | `third_party/specsmd/.lock` и каталог подготовки | устаревшая блокировка удаляется после проверки процесса; подготовка отбрасывается; рабочее дерево не затронуто |
| Изменение переводов строк или режима в закрепленной копии | несовпадение sha256 или режима, код 5 | `.gitattributes` задает `third_party/specsmd/** -text`; восстановить файл из git |
| Нет сборки | сообщение лаунчера `run "npm ci" at the repository root`, код 5 | `npm ci` |
| Нет зависимостей скриптов | предупреждение `verify`, код 5 у `doctor` | `npm ci` в корне репозитория |

## 11. Эксплуатационные замечания

- Никогда не запускать `npx specsmd install` и `npx specsmd uninstall` в этом репозитории. Установщик перезаписывает
  пропатченные файлы без слияния, а деинсталлятор удаляет `.specsmd/` вместе со всеми файлами overlay; вместо этого
  использовать `aidlc-sync materialize`.
- Никогда не редактировать файлы в `third_party/specsmd/aidlc/`; никогда не редактировать установленные файлы без записи
  изменения как патча.
- `npm run check` выполняет проверки пакета и `aidlc-sync verify`; дрейф проваливает проверку.
- Требования: Node.js 20.19 или новее, git 2.40 или новее; `aidlc-sync doctor` проверяет оба.
- Сеть используется только `aidlc-sync upgrade` с `--source git` или `--source npm`.
- Обновление — один коммит в собственной тематической ветке; изменения патчей — отдельные коммиты с областью `vendor`.

## 12. Связанные документы

- [Методология AI-DLC](methodology.md)
- [Цикл проверяемой разработки](../verification/loop.md)
- [Правила проекта](../../../CLAUDE.md)
