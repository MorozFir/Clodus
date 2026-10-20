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
| `1` | `ERROR` | Непредвиденная ошибка, упавший шаг `publish --confirm`, неудачная запись файлов release или hotfix, неудачное удаление при `integrate`; сообщение называет шаг и то, что осталось |
| `2` | `USAGE` | Неверные или отсутствующие аргументы, неверный slug или идентификатор, неизвестное значение параметра |
| `3` | `REFUSED` | Запрос корректен, но состояние репозитория или правило его запрещает; ничего не меняется сверх того, что названо в сообщении |
| `4` | `TAKEN` | `id check`: идентификатор существует |
| `5` | `INCOMPLETE` | Не удалась предпосылка, например `git fetch --prune` (`id check`: остальные источники все равно проверены; `sync`: ничего не слито) |
| `6` | `CONFLICT` | `integrate`, `sync`: слияние конфликтует; слияние отменено |
| `7` | `CONFIG` | `memory-bank/git.yaml` некорректен; сообщение перечисляет JSON-путь каждой ошибки |

После любой отклоненной или неудавшейся команды репозиторий чист и находится на коммите, на котором был до команды, причина
указана в выводе.

## 3. Команды

| Команда | Назначение |
|---------|------------|
| `id new`, `id check` | Генерация и проверка идентификаторов |
| `intent start` | Тематическая ветка intent: принять текущую ветку или создать ее от защищенной |
| `bolt start` | Session bolt в тематической ветке или `bolt/<bolt-id>` и ее worktree с `--isolated` |
| `commit` | Коммит артефактов стадии |
| `integrate` | Слияние ветки bolt в тематическую одним коммитом слияния `--no-ff` |
| `sync` | Слияние целевой ветки в тематическую, пока цикл проверки intent не активен |
| `status` | Ветки, worktree и состояние слияния intents |
| `intent finish` | Проверки завершенности intent и файл MR/PR тематической ветки |
| `pr prepare` | Файл MR/PR тематической ветки без проверок завершенности |
| `publish` | Push и открытие MR/PR (пробный запуск без `--confirm`) |
| `release start`, `release finish` | Поток релиза |
| `hotfix start`, `hotfix finish` | Поток hotfix |
| `config init` | Запись `memory-bank/git.yaml` |
| `hooks install`, `hooks uninstall`, `hooks status` | Хуки git репозитория (см. [hooks.md](hooks.md)) |

Команды, читающие конфигурацию, отказывают с кодом `7`, если `memory-bank/git.yaml` некорректен. Любая команда отказывает с
кодом `3` вне репозитория git. Параметры команд с пометкой «обязателен» проверяются первыми (код `2`). Команда, читающая блок `git:` другой схемы, чем
`aidlc-git-state/v2`, отказывает с кодом `3` (см. [Процесс работы с git](workflow.md), раздел 8).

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

Источники: `memory-bank/` текущего дерева, `<remote>/<target_branch>` (`git ls-tree`), деревья локальных и удаленных веток, имена веток
и имена веток worktree. Идентификаторы unit и story проверяются в пределах их intent и unit. Вывод: `free`, `taken` или
`incomplete`, затем по строке на каждое место. Коды завершения: `0` — свободен, `4` — занят, `5` — проверка неполна.
Результат: `kind`, `id`, `status`, `locations`, `warnings`.

### 3.3 intent start

```text
aidlc-git intent start --intent <intent-id> [--type feature|fix|hotfix --name <kebab-name>] [--target <branch>]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--intent` | да | Идентификатор intent |
| `--type`, `--name` | в защищенной ветке | Создать тематическую ветку `<type>/<name>` командой `git switch -c` в текущем worktree; в тематической ветке отклоняются (код `2`); тема `hotfix` только от `main` |
| `--target` | нет | Целевая ветка intent; по умолчанию: `main` для темы `hotfix`, иначе `target_branch` из `memory-bank/git.yaml` |

В тематической ветке (`feature/<name>`, `fix/<name>`, `hotfix/<name>`) текущая ветка принимается как тематическая. Команда
записывает `schema: aidlc-git-state/v2`, `topic_branch`, `target_branch` и `topic_worktree` (текущий worktree) в блок `git:`
файла `requirements.md` и ничего не коммитит. Повторный запуск в записанной тематической ветке завершается с кодом `0` и
`already_started: true` и ничего не меняет. Коды завершения: `0` успех; `2` отсутствуют `--type` или `--name` в защищенной
ветке, они заданы в тематической ветке, недопустимый тип, имя или имя ветки; `3` отсоединенный `HEAD`, текущая ветка не
может быть тематической (ветка bolt, прежняя рабочая ветка, релиз или свободное имя), intent уже запущен в другой
тематической ветке, ветка `<type>/<name>` уже существует, цель равна тематической ветке или является веткой bolt,
целевая ветка отсутствует (нет ни `refs/heads/<target>`, ни `refs/remotes/<remote>/<target>`); `7` некорректная конфигурация.
Результат: `intent`, `already_started`, `created`, `topic_branch`, `target_branch`, `topic_worktree`.

### 3.4 bolt start

```text
aidlc-git bolt start <bolt-id> [--isolated]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `<bolt-id>` | да | Запланированный bolt; `bolt.md` должен существовать на вершине тематической ветки |
| `--isolated` | нет | Создать `bolt/<bolt-id>` и ее worktree от вершины тематической ветки; подразумевается при `bolt_branches: always` |

Без `--isolated` и при `bolt_branches: when-isolated` bolt является session bolt: ветка не создается, а блок `git:` файла
`bolt.md` записывает тематическую ветку, worktree тематической ветки, `provider: null` и вершину тематической ветки как
`base_commit`. С `--isolated` блок записывает провайдер, `bolt/<bolt-id>`, ее worktree и вершину тематической ветки, а в
`construction-log.md` добавляется событие `branch-created`. Коды завершения: `0` успех; `2` недопустимый идентификатор bolt;
`3` `bolt.md` отсутствует на вершине тематической ветки, bolt другого intent, bolt уже интегрирован или уже запущен, bolt из
`requires_bolts` не интегрирован в тематическую ветку (назван), session bolt запрошен вне worktree тематической ветки или
пока другой session bolt intent не завершен, путь или ветка уже существуют, провайдер worktree не справился; `7`
некорректная конфигурация. Результат: `bolt`, `intent`, `mode` (`session` или `isolated`), `provider`, `branch`, `worktree`,
`base_commit`.

### 3.5 commit

```text
aidlc-git commit --intent <intent-id> --stage <stage> --summary <text> [--bolt <bolt-id>]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--intent` | да | Идентификатор intent |
| `--stage` | да | Без `--bolt`: `inception` или `operations`; с `--bolt`: `complete` или slug стадии bolt (например `plan`) |
| `--bolt` | нет | Идентификатор bolt для коммитов construction |
| `--summary` | да | Абзац summary сообщения; не должен быть пустым |

Коммитит пути стадии в выбранной ветке, которая должна быть записанной тематической веткой для `inception` и `operations` и
`git.branch` bolt для коммитов construction (тематическая ветка для session bolt). Пути стадии: каталог intent для inception
и operations (для inception также файлы `bolt.md`, у которых `intent` равен заданному, и `memory-bank/story-index.md`); для
bolt — каталог bolt, `owned_paths`, каталог unit и, для `complete`, `requirements.md`. Сообщение `complete` заканчивается
трейлерами `Bolt` и `Intent`. Сообщение строится по шаблонам и индексированному diff; до коммита оно проверяется по
правилам `commit:`. Индекс восстанавливается, если что-либо не удалось до появления коммита. Коды завершения: `0` успех;
`2` недопустимый `--stage` без `--bolt`, недопустимый идентификатор или slug стадии; `3` защищенная ветка, отсоединенный
`HEAD`, ветка, не являющаяся записанной, нечего коммитить в путях стадии, сообщение отклонено правилами, неизвестный bolt
или bolt другого intent; `7` некорректная конфигурация. Изменения вне путей стадии не коммитятся и сообщаются
предупреждением. Результат: `intent`, `bolt`, `stage`, `branch`, `commit`, `paths` (`kind`, `path`), `warnings`.

### 3.6 integrate

```text
aidlc-git integrate --intent <intent-id> --bolt <bolt-id> [--continue]
                    [--summary <text>] [--breaking <text>]... [--verification <text>]...
```

| Параметр | Действие |
|----------|----------|
| `--intent` | Идентификатор intent (обязателен) |
| `--bolt` | Интегрируемый bolt (обязателен, иначе код `2`) |
| `--continue` | Закоммитить слияние ветки bolt, разрешенное вручную в worktree тематической ветки (раздел 6.6 [Процесс работы с git](workflow.md)) |
| `--summary` | Абзац summary сообщения слияния или MR/PR |
| `--breaking`, `--verification` | Повторяемые; пункты тела MR/PR при `bolt_integration: pr` |

Запускается из worktree тематической ветки. Для завершенного session bolt завершается с кодом `0` и `mode: session`, ничего не
сливая; для незавершенного session bolt отказывает. Для изолированного bolt при `bolt_integration: local-merge` проверяет,
что цикл проверки bolt или session bolt intent не активен и что оба worktree чистые, сливает `bolt/<bolt-id>` одним
`git merge --no-ff`, сообщение которого заканчивается трейлерами `Bolt: <bolt-id>` и `Intent: <intent-id>`, затем удаляет
worktree через его провайдер и удаляет ветку, каждое удаление только после `git merge-base --is-ancestor`. Коммит записи не
создается. Команда, прерванная после слияния, при повторном запуске завершает удаление. Запуск после завершенной интеграции
завершается с кодом `0` и сообщением «already integrated» и ничего не меняет. `bolt_integration: pr`: выводит заголовок и
тело MR/PR, ничего не сливает. `--continue` коммитит слияние, начатое вручную командой `git merge --no-ff --no-commit
bolt/<bolt-id>` и проиндексированное после разрешения. Коды завершения: `0` успех; `2` нет `--bolt`, задан удаленный параметр
`--stage`, `--continue` для session bolt; `3` текущее дерево является worktree ветки, грязный worktree, активен цикл проверки,
нечего интегрировать, текст отклонен правилами, `--continue` без слияния в процессе, с неслитыми путями или со слиянием
других коммитов, `--continue` при `bolt_integration: pr`; `6` конфликт слияния (слияние отменено, `result.conflicts`
перечисляет файлы, сообщение дает шаги раздела 6.6); `1` неудачное удаление после слияния (слияние остается, сообщение
называет остаток); `7` некорректная конфигурация. Результат локального слияния: `intent`, `target`, `topic`, `branch`,
`mode`, `merge_commit`, `removed`, `paths`.

### 3.7 sync

```text
aidlc-git sync --intent <intent-id> [--no-fetch]
```

| Параметр | Обязателен | Действие |
|----------|------------|----------|
| `--intent` | да | Идентификатор intent |
| `--no-fetch` | нет | Использовать существующую `<remote>/<target>` или локальную целевую ветку без `git fetch` |

Запускается из worktree тематической ветки на тематической ветке при чистом worktree. Сливает целевую ветку intent в
тематическую одним коммитом слияния `--no-ff` `merge(<intent-id>): merge <target> into <topic>`; если цель уже содержится,
сообщает, что тематическая ветка актуальна, и ничего не меняет. Отклоняется, пока любой bolt intent находится в цикле
проверки (фаза не `complete` и не `aborted`); сообщение называет bolts и фазы. Коды завершения: `0` слито или актуально;
`2` нет `--intent`; `3` не в тематической ветке, грязный worktree, активный цикл проверки, отсутствует целевая ветка,
сообщение слияния отклонено; `5` fetch не удался (ничего не слито); `6` конфликт слияния (слияние отменено,
`result.conflicts` перечисляет файлы); `7` некорректная конфигурация. Результат: `intent`, `topic`, `target`, `source`,
`merge_commit` (`null`, если актуально), `paths`.

### 3.8 status

```text
aidlc-git status [--intent <intent-id>]
```

Сообщает для intent или для каждого intent текущего дерева тематическую ветку и bolts с провайдером, веткой, worktree и
состоянием: `integrated`, `unmerged`, `missing`, `legacy` или `unknown`. Интегрирован ли bolt, читается из истории
тематической ветки (трейлер `Bolt: <bolt-id>`); для session bolt веткой указана тематическая ветка. Записи берутся из
текущего дерева, из каждого worktree и из вершин веток, названных записями, в таком порядке приоритета. Intents без блока
`git:` помечаются `(legacy)`. Текстовый вывод: `intent <id>`, затем по одной строке на тематическую ветку и на каждый bolt.
Результат: `intents`, `warnings`. Коды завершения: `0`, кроме случаев, когда intent не найден (`3`) или конфигурация
некорректна (`7`).

### 3.9 intent finish

```text
aidlc-git intent finish [<intent-id>] [--summary <text>] [--breaking <text>]... [--verification <text>]... [--no-fetch]
```

Запускается на тематической ветке (в worktree тематической ветки). Выполняет fetch (если нет `--no-fetch`), запускает
проверки завершенности и, если все пройдены, записывает `memory-bank/intents/<intent-id>/merge-request.md`. Проверки: каждый
bolt и unit завершен; каждый bolt с блоком `git:` интегрирован в `HEAD` (коммит с трейлером `Bolt: <bolt-id>`); нет неслитой
ветки bolt intent; зеркальные пути `docs/en` и `docs/ru` и файлы README для измененных путей; нет добавленной строки в diff
относительно `<remote>/<target>`, совпадающей с `commit.forbidden_patterns`, вне `.claude/`, `.specsmd/`, `memory-bank/`,
`CLAUDE.md`, `CLAUDE.local.md`. Невыполненная проверка не скрывает другие: каждая ошибка сообщается с доказательствами, а
команда завершается с кодом `3` и `result.failures` (поля `check`, `message`, `path`, `line`, `pattern`, `branch`, `bolt`,
`unit`). Bolt без блока `git:` дает только предупреждение. Коды завершения: `0` успех; `3` проверки не пройдены или нет
целевой ветки; `5` fetch не удался; `7` некорректная конфигурация. Результат: `intent`, `topic`, `base`, `file`, `title`,
`warnings`.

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

`start`: `release/<version>` от `<remote>/<target_branch>` с worktree; отказывает при существующей ветке или теге; код `5` при
неудачном fetch. `finish`: создает аннотированный локальный тег `v<version>` и записывает `to-main.md` и `to-<target>.md` в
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

- [Процесс работы с git](workflow.md) (включая преобразование старых блоков git), [Конфигурация](configuration.md), [Правила защиты и хуки репозитория](hooks.md).
- [Справочник по конфигурации цикла проверки](../verification/configuration.md): команды `aidlc-gate` и коды завершения.
