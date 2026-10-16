# Справочник команд

[English](../../en/git/cli.md)

## 1. Назначение

Справочник перечисляет все команды `aidlc-git` с параметрами, отказами, результатами и кодами завершения. Жизненный цикл, в
котором используются команды, описан в [Процесс работы с git](workflow.md), ключи `memory-bank/git.yaml` — в
[Конфигурация](configuration.md), правила защиты и хуки репозитория — в [Правила защиты и хуки репозитория](hooks.md).

## 2. Вызов

`integrations/specsmd/bin/aidlc-git` — launcher-скрипт POSIX `sh`: он находит корень репозитория по рабочему каталогу и
запускает `integrations/specsmd/dist/bin/aidlc-git.js`. Нужен собранный пакет: если `dist/` отсутствует, launcher печатает
`aidlc-git: run "npm ci" at the repository root` и завершается с кодом `1`.

```text
aidlc-git <command> [<subcommand>] [options]
```

В примерах руководств `aidlc-git` обозначает `integrations/specsmd/bin/aidlc-git`.

### 2.1 Общие параметры

| Параметр | Действие |
|----------|----------|
| `--json` | Печатает в stdout один объект JSON вместо текстового результата |
| `--log-level <level>` | Уровень журнала в stderr: `debug`, `info`, `warn`, `error`; уровень берется из этого параметра, затем из `AIDLC_LOG_LEVEL`, затем `warn` |
| `-h`, `--help` | Печатает справку по команде или подкоманде |

Результаты выводятся в stdout, журнал — в stderr. Объект JSON содержит поля `schema` (`aidlc-git-result/v1`), `command`, `ok`,
`exit_code` и данные команды в `result`; отказ помещает причины в `problems`; ошибка — `error.code` и `error.message`.

### 2.2 Коды завершения

| Код | Имя | Значение |
|-----|-----|----------|
| `0` | `OK` | Успех |
| `1` | `ERROR` | Непредвиденная ошибка, упавший шаг `publish --confirm`, неудачная запись файлов release или hotfix, неудачная запись или удаление при `integrate`; сообщение называет шаг и то, что осталось |
| `2` | `USAGE` | Неверные или отсутствующие аргументы, неверный slug или идентификатор, неизвестное значение параметра |
| `3` | `REFUSED` | Запрос корректен, но состояние репозитория или правило его запрещает; ничего не меняется сверх того, что названо в сообщении |
| `4` | `TAKEN` | `id check`: идентификатор существует |
| `5` | `INCOMPLETE` | Не удалась предпосылка, например `git fetch --prune` (`id check`: остальные источники все равно проверены) |
| `6` | `CONFLICT` | `integrate`: слияние конфликтует; слияние отменено |
| `7` | `CONFIG` | `memory-bank/git.yaml` некорректен; сообщение перечисляет JSON-путь каждой ошибки |

После любой отклоненной или неудавшейся команды репозиторий чист и находится на коммите, на котором был до команды, причина
указана в выводе.

## 3. Команды

| Команда | Назначение |
|---------|------------|
| `id new`, `id check` | Генерация и проверка идентификаторов |
| `topic start` | Тематическая ветка, ее worktree, ветка и worktree inception |
| `stage start` | Ветка и worktree стадии inception или operations |
| `bolt start` | Ветка и worktree запланированного bolt |
| `commit` | Коммит артефактов стадии |
| `integrate` | Слияние рабочей ветки в тематическую |
| `status` | Ветки, worktree и состояние слияния intents |
| `intent finish` | Проверки завершенности intent и файл MR/PR тематической ветки |
| `pr prepare` | Файл MR/PR тематической ветки без проверок завершенности |
| `publish` | Push и открытие MR/PR (пробный запуск без `--confirm`) |
| `release start`, `release finish` | Поток релиза |
| `hotfix start`, `hotfix finish` | Поток hotfix |
| `config init` | Запись `memory-bank/git.yaml` |
| `hooks install`, `hooks uninstall`, `hooks status` | Хуки git репозитория (см. [hooks.md](hooks.md)) |

Команды, читающие конфигурацию, отказывают с кодом `7`, если `memory-bank/git.yaml` некорректен. Любая команда отказывает с
кодом `3` вне репозитория git. Параметры команд с пометкой «обязателен» проверяются первыми (код `2`).

### 3.1 id new

```text
aidlc-git id new --kind intent|unit|bolt|story --slug <slug> [--intent <intent-id>] [--unit <unit-slug>]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--kind` | да | `intent`, `unit`, `bolt` или `story` |
| `--slug` | да | Slug нового идентификатора в kebab-case; порядковый префикс (`001-`) отклоняется, как и slug intent, уже оканчивающийся 8-символьным hex-хешем |
| `--intent` | вид `bolt` | Идентификатор intent; хеш читается из `memory-bank/intents/<intent-id>/requirements.md` |
| `--unit` | вид `bolt` | Slug unit |

Печатает идентификатор: `<slug>-<hash>` для intent, `<unit>-<slug>-<intent-hash>` для bolt, slug для unit или story. Bolt
устаревшего intent без хеша отклоняется с кодом `3`. Два вызова с одним slug intent возвращают разные идентификаторы.
Результат: `kind`, `id`.

### 3.2 id check

```text
aidlc-git id check --kind intent|unit|bolt|story --id <id> [--intent <intent-id>] [--unit <unit-slug>] [--no-fetch]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--kind`, `--id` | да | Вид и проверяемый идентификатор |
| `--intent` | виды `unit`, `story`, `bolt` | Владеющий intent; для bolt его хеш должен совпадать с хешем intent |
| `--unit` | вид `story` | Владеющий unit |
| `--no-fetch` | нет | Пропустить `git fetch --prune` перед проверкой |

Источники: `memory-bank/` текущего дерева, `<remote>/<base>` (`git ls-tree`), деревья локальных и удаленных веток, имена веток
и имена веток worktree. Идентификаторы unit и story проверяются в пределах их intent и unit. Вывод: `free`, `taken` или
`incomplete`, затем по строке на каждое место. Коды завершения: `0` — свободен, `4` — занят, `5` — проверка неполна.
Результат: `kind`, `id`, `status`, `locations`, `warnings`.

### 3.3 topic start

```text
aidlc-git topic start --type feature|fix|hotfix --name <name> --intent <intent-id>
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--type` | да | Тип тематической ветки; ветки `release` создает `release start` |
| `--name` | да | Имя тематической ветки в kebab-case; ветка называется `<type>/<name>` |
| `--intent` | да | Идентификатор intent; входит в имя ветки inception |

Выполняет fetch, создает тематическую ветку от `<remote>/<base_branch>` (`<remote>/main` для `hotfix`), ее worktree, ветку
inception и ее worktree; записывает блок `git:` в `requirements.md` и события `branch-created` в `inception-log.md`.
Отказывает (код `3`), если ветка или путь worktree существуют, если базовая ссылка отсутствует или если ветку inception
создать не удалось (тематическая ветка и ее worktree тогда удаляются). Код `5` при неудачном fetch. Результат: `intent`,
`provider`, `topic` и `inception` с полями `provider`, `branch`, `worktree`, `base_commit`.

### 3.4 stage start

```text
aidlc-git stage start --intent <intent-id> --stage inception|operations
```

Создает рабочую ветку `<topic>--<stage>--<intent-id>` и ее worktree от вершины тематической ветки, записывает
`<stage>_branch`, `<stage>_worktree` и `<stage>_provider` в `requirements.md` и событие в `<stage>-log.md`. Отказывает (код
`3`), если ветка стадии уже записана или существует, либо тематическая ветка отсутствует. Значение `--stage`, отличное от
`inception` и `operations`, дает код `2`. Результат: `intent`, `stage`, `provider`, `branch`, `worktree`, `base_commit`.

### 3.5 bolt start

```text
aidlc-git bolt start <bolt-id>
```

Создает ветку construction `<topic>--construction--<bolt-segment>--<intent-id>` и ее worktree от вершины тематической
ветки. План — это `bolt.md` на вершине тематической ветки. Записывает `provider`, `branch`, `worktree`, `base_commit` и
`integrated_commit: null` в блок `git:` файла `bolt.md` и событие в `construction-log.md`. Отказывает (код `3`), если
`bolt.md` отсутствует на вершине тематической ветки, bolt принадлежит другому intent, bolt уже интегрирован или запущен, либо
bolt из `requires_bolts` не интегрирован в тематическую ветку (недостающие bolts называются). Результат: `bolt`, `intent`,
`provider`, `branch`, `worktree`, `base_commit`.

### 3.6 commit

```text
aidlc-git commit --intent <intent-id> --stage <stage> --summary <text> [--bolt <bolt-id>]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--intent` | да | Идентификатор intent |
| `--stage` | да | Без `--bolt`: `inception` или `operations`; с `--bolt`: `complete` или slug стадии bolt (например `plan`) |
| `--bolt` | нет | Идентификатор bolt для коммитов construction |
| `--summary` | да | Абзац summary сообщения; не должен быть пустым |

Коммитит пути стадии в выбранной ветке, которая должна быть записанной веткой стадии intent или bolt. Пути стадии: каталог
intent для inception и operations (для inception также файлы `bolt.md`, у которых `intent` равен данному intent, и
`memory-bank/story-index.md`); для bolt — каталог bolt, `owned_paths`, каталог unit и, для `complete`, `requirements.md`.
Сообщение строится по шаблонам и индексированному diff и проверяется по правилам `commit:` до коммита. Индекс
восстанавливается, если что-либо не удалось до появления коммита. Отказывает (код `3`) в защищенных ветках, при
отсоединенном `HEAD`, в ветке, не являющейся записанной, когда в путях стадии нечего коммитить и когда сообщение отклонено
правилами. Изменения вне путей стадии не коммитятся и выводятся как предупреждение. Результат: `intent`, `bolt`, `stage`,
`branch`, `commit`, `paths` (`kind`, `path`), `warnings`.

### 3.7 integrate

```text
aidlc-git integrate --intent <intent-id> (--stage inception|operations | --bolt <bolt-id>)
                    [--summary <text>] [--breaking <text>]... [--verification <text>]...
```

| Параметр | Действие |
|----------|----------|
| `--intent` | Идентификатор intent (обязателен) |
| `--stage`, `--bolt` | Нужен ровно один (иначе код `2`) |
| `--summary` | Абзац summary сообщения слияния или MR/PR |
| `--breaking`, `--verification` | Повторяемые; записи тела MR/PR при `bolt_integration: pr` |

Запускается в worktree тематической ветки. `bolt_integration: local-merge`: проверяет, что оба worktree чисты, сливает
командой `git merge --no-ff`, записывает `integrated_commit` и событие коммитом записи, удаляет worktree через его провайдера
и удаляет ветку, каждое удаление только после `git merge-base --is-ancestor`. Команда, прерванная после коммита записи,
завершает удаление при повторном запуске. Запуск после завершенной интеграции (ветки нет, интеграция записана) завершается с кодом `0` и
сообщением "already integrated" и ничего не меняет. `bolt_integration: pr`: печатает заголовок и тело MR/PR, ничего не сливает.
Отказывает (код `3`), если текущее дерево — worktree этой ветки, worktree грязен, интегрировать нечего, текст отклонен
правилами либо файл с записью недоступен. Код `6` с `result.conflicts` при конфликте слияния (слияние отменяется). Результат
локального слияния: `intent`, `target`, `topic`, `branch`, `mode`, `merge_commit`, `integrated_commit`, `record_commit`,
`removed`, `paths`.

### 3.8 status

```text
aidlc-git status [--intent <intent-id>]
```

Сообщает для intent или для каждого intent текущего дерева тематическую ветку, ветки inception и operations и bolts с
провайдером, веткой, worktree и состоянием: `integrated`, `unmerged`, `missing`, `legacy` или `unknown`. Записи берутся из
текущего дерева, из каждого worktree и из вершин рабочих веток в таком порядке приоритета. Intents без блока `git:`
помечаются `(legacy)`. Текстовый вывод: `intent <id>`, затем по строке на ветку стадии и на bolt. Результат: `intents`,
`warnings`. Код `0`, кроме случаев, когда intent не найден или конфигурация некорректна.

### 3.9 intent finish

```text
aidlc-git intent finish <intent-id> [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

Запускается на тематической ветке (в ее worktree). Выполняет fetch (если нет `--no-fetch`), запускает проверки завершенности
и, если все пройдены, записывает `memory-bank/intents/<intent-id>/merge-request.md`. Проверки: каждый bolt и unit завершен;
каждый bolt с блоком `git:` интегрирован в `HEAD`; записанные стадии интегрированы; нет неслитой рабочей ветки intent;
зеркальные пути `docs/en` и `docs/ru` и файлы README для измененных путей; в diff относительно `<remote>/<base>` нет
добавленных строк, совпадающих с `commit.forbidden_patterns`, вне `.claude/`, `.specsmd/`, `memory-bank/`, `CLAUDE.md`,
`CLAUDE.local.md`. Невыполненная проверка никогда не скрывает другую: каждое нарушение выводится с доказательством, команда
завершается с кодом `3` и `result.failures` (поля `check`, `message`, `path`, `line`, `pattern`, `branch`, `bolt`, `unit`).
Bolt без блока `git:` дает только предупреждение. Результат: `intent`, `topic`, `base`, `file`, `title`, `warnings`.

### 3.10 pr prepare

```text
aidlc-git pr prepare --intent <intent-id> [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

Записывает тот же файл MR/PR, что и `intent finish`, без проверок завершенности. В результат добавляется `body`.

### 3.11 publish

```text
aidlc-git publish (--intent <intent-id> | --release <version> | --hotfix <name>) [--confirm]
```

Нужен ровно один селектор (код `2`). Без `--confirm` печатает команды, которые выполнил бы, и ничего не меняет; с
`--confirm` выполняет их по порядку: push исходной ветки, push тега (release и hotfix), по одному вызову `pr_tool` на каждый
файл MR/PR. Отказывает (код `3`), если исходная ветка защищена или не имеет зарегистрированного worktree, если файл MR/PR
отсутствует или называет другой источник или цель, если тег отсутствует или не является предком вершины исходной ветки, если
`pr_tool` — относительный путь с разделителем и если один аргумент превышает 131071 байт. Упавший шаг завершается кодом `1` и
называет упавшую команду, выполненные команды и оставшиеся команды. Результат: `confirmed`, `pushed`, `commands`, `source`,
`tag`, `merge_requests` (`target`, `title`, `file`). Команда доступна только человеку (см. [hooks.md](hooks.md)).

### 3.12 release start, release finish

```text
aidlc-git release start --version <semver>
aidlc-git release finish [--version <semver>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

`start`: `release/<version>` от `<remote>/<base_branch>` с worktree; отказывает при существующей ветке или теге; код `5` при
неудачном fetch. `finish`: создает аннотированный локальный тег `v<version>` и записывает `to-main.md` и `to-<base>.md` в
`memory-bank/releases/<version>/`. Версия по умолчанию берется из текущей ветки `release/<version>`. Отказывает при
отсутствующей ветке или worktree, грязном worktree, существующем теге, неверном SemVer (`MAJOR.MINOR.PATCH`, без ведущих
нулей) и отсутствующей целевой ветке; неудачная запись снова удаляет тег (код `1`). Результат `start`: `kind`, `branch`,
`worktree`, `provider`, `base_commit`; `finish`: `kind`, `branch`, `tag`, `files`, `merge_requests`.

### 3.13 hotfix start, hotfix finish

```text
aidlc-git hotfix start --name <slug>
aidlc-git hotfix finish --version <semver> [--name <slug>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

Как команды release, но `hotfix/<name>` создается от `<remote>/main`, для `finish` обязателен `--version`, `--name` по
умолчанию берется из текущей ветки `hotfix/<name>`, а файлы записываются в `memory-bank/hotfixes/<name>/`.

### 3.14 config init

```text
aidlc-git config init [--commit-type <type>]... [--scope required|optional] [--body-required]
                      [--forbidden-pattern <regex>]... [--language en|ru|any] [--style <text>]
```

Записывает `memory-bank/git.yaml` со значениями по умолчанию для каждого ключа и заданными значениями секции `commit:`;
пропущенные параметры принимают значения по умолчанию из [Конфигурация](configuration.md). Записанный файл проверяется до
публикации. Отказывает (код `3`), если файл существует, в том числе как висячая ссылка; существующий файл никогда не
заменяется. Неверные значения параметров дают код `2`. В журнал пишется предупреждение, если `merge` не входит в заданные
типы: заголовки `merge(<scope>)`, создаваемые инструментом, остаются допустимыми, а коммиты слияния, написанные вручную,
отклоняются. Результат: `file`, `config`, `warnings`.

### 3.15 hooks

```text
aidlc-git hooks install | uninstall | status
```

См. [Правила защиты и хуки репозитория](hooks.md), раздел 5.

## 4. Связанные документы

- [Процесс работы с git](workflow.md), [Конфигурация](configuration.md), [Правила защиты и хуки репозитория](hooks.md).
- [Справочник по конфигурации цикла проверки](../verification/configuration.md): команды `aidlc-gate` и коды завершения.
