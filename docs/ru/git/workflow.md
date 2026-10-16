# Процесс работы с git

[English](../../en/git/workflow.md)

## 1. Назначение

Руководство описывает жизненный цикл intent в git для этого репозитория: какие ветки и worktree существуют, какая команда
`aidlc-git` создает каждую из них, как работа попадает в тематическую ветку и в `dev` и как публикуются релизы и
hotfix. Любая операция git в потоке AI-DLC выполняется детерминированной командой `aidlc-git`; правила проекта для
коммитов, веток и идентификаторов применяются самой командой, Bash-защитой и хуками git репозитория. Команды перечислены в
[Справочник команд](cli.md), ключи `memory-bank/git.yaml` — в [Конфигурация](configuration.md), правила защиты и хуки
репозитория — в [Правила защиты и хуки репозитория](hooks.md).

## 2. Обзор

```text
main                      releases only
dev                       integration
 └─ feature/rag-indexer                                          topic branch, one intent
     ├─ feature/rag-indexer--inception--rag-indexing-87d7fac1                      inception
     ├─ feature/rag-indexer--construction--indexer-core-chunking--rag-indexing-87d7fac1   one per bolt
     └─ feature/rag-indexer--operations--rag-indexing-87d7fac1                     operations
```

| Правило | Значение |
|---------|----------|
| Долгоживущие ветки | `main` (релизы), `dev` (интеграция); коммиты, слияния, rebase, reset и push в них запрещены |
| Тематическая ветка | `<type>/<name>`, `<type>` — `feature`, `fix` или `hotfix`; создается от `<remote>/dev` (`<remote>/main` для `hotfix`); одна тематическая ветка содержит один intent |
| Рабочая ветка | `<topic>--<stage>[--<bolt-segment>]--<intent-id>`; создается от вершины тематической ветки, каждая в своем worktree |
| Рабочая ветка в тематическую | Локальный `git merge --no-ff` командой `aidlc-git integrate` (по умолчанию) или MR/PR (`bolt_integration: pr`) |
| Тематическая ветка в `dev`, `release/*` и `hotfix/*` в `main` и `dev` | Всегда MR/PR |
| Push и MR/PR | Только `aidlc-git publish --confirm`, запускает разработчик |

## 3. Идентификаторы и имена веток

### 3.1 Формат идентификаторов

Идентификаторы — символьные slug в kebab-case, соответствующие `^[a-z0-9]+(-[a-z0-9]+)*$`; порядковые префиксы вроде `001-`
отклоняются. Идентификаторы intent и bolt содержат хеш intent, поэтому их можно создавать независимо в разных ветках без
коллизий.

| Вид | Формат | Пример |
|-----|--------|--------|
| Intent | `<intent-slug>-<hash>`, `<hash>` — 8 строчных hex-символов из 4 случайных байтов | `rag-indexing-87d7fac1` |
| Unit | `<unit-slug>`, без хеша | `indexer-core` |
| Bolt | `<unit-slug>-<bolt-slug>-<intent-hash>`, хеш читается из артефактов intent | `indexer-core-chunking-87d7fac1` |
| Story | `<story-slug>.md`, без хеша | `chunk-markdown-files.md` |

Идентификаторы прежних intents без хеша (например `verification-agents`) остаются допустимыми; читающие команды принимают
их, сообщают о них как об устаревших, ни одна команда их не генерирует. Имена веток выводятся из идентификаторов и никогда
не разбираются обратно в идентификаторы; соответствие идентификатора ветке и worktree хранится в артефактах (раздел 5).

Идентификатор нужно сгенерировать и проверить до создания любого артефакта:

```sh
aidlc-git id new --kind intent --slug rag-indexing
aidlc-git id check --kind intent --id rag-indexing-87d7fac1
aidlc-git id new --kind bolt --intent rag-indexing-87d7fac1 --unit indexer-core --slug chunking
aidlc-git id check --kind bolt --id indexer-core-chunking-87d7fac1 --intent rag-indexing-87d7fac1
```

`id check` ищет идентификатор в `memory-bank/` текущего дерева, в `<remote>/<base>` (`git ls-tree`), в деревьях локальных и
удаленных веток, в именах веток и в именах веток worktree после `git fetch --prune`. Код завершения `0` — идентификатор
свободен, `4` — занят (выводится каждое место), `5` — проверка неполна (например, не удался fetch; остальные источники все
равно проверяются, в журнал пишется предупреждение).

### 3.2 Имена веток

Одна функция строит имена веток из идентификаторов, один шаблон их проверяет; Bash-защита и хуки репозитория используют тот
же шаблон.

| Ветка | Имя |
|-------|-----|
| Тематическая | `<type>/<name>`, `<name>` выбирает разработчик в kebab-case, например `feature/rag-indexer` |
| Inception | `<topic>--inception--<intent-id>` |
| Construction | `<topic>--construction--<bolt-segment>--<intent-id>`, `<bolt-segment>` — идентификатор bolt без хеша intent (`<unit-slug>-<bolt-slug>`) |
| Operations | `<topic>--operations--<intent-id>` |
| Релиз | `release/<major>.<minor>.<patch>` |
| Hotfix | `hotfix/<name>` |

Хеш встречается в имени рабочей ветки ровно один раз, в конце, как часть идентификатора intent. Для bolt устаревшего intent
сегментом служит весь идентификатор bolt. Разделитель `--` обязателен: git не может хранить `feature/x` и `feature/x/...`
одновременно. Имя длиннее `name_max_length` (по умолчанию `120`) отклоняется с указанием идентификаторов, которые нужно
сократить; имена никогда не обрезаются.

Пример: bolt `git-cli-naming-87d7fac1` intent `git-workflow-87d7fac1` в тематической ветке `feature/git-workflow`
разрабатывается в `feature/git-workflow--construction--git-cli-naming--git-workflow-87d7fac1`.

## 4. Провайдеры worktree

Каждая рабочая ветка живет в своем worktree. Провайдер выбирается при каждом запуске команды по `worktree_provider` в
`memory-bank/git.yaml`.

| Провайдер | Когда используется | Поведение |
|-----------|--------------------|-----------|
| `orca` | `worktree_provider: orca` (по умолчанию) и `orca status` сообщает о доступной среде | `orca worktree create --name <branch> --base-branch <base> --parent-worktree branch:<parent>`; worktree виден и связан в Orca |
| `git` | `worktree_provider: git`, недоступная среда Orca или Orca `create`, не удавшийся до появления worktree | `git worktree add -b <branch> <worktree_root>/<branch with "/" replaced by "-"> <base>` |

Поведение Orca, которое учитывает команда:

- Orca игнорирует запрошенное имя ветки: добавляет префикс аккаунта и заменяет `/` и `--` на `-`. После создания команда
  переименовывает ветку в имя, требуемое правилами (`git branch -m`). Переименование выполняется, только если у ветки,
  выбранной в возвращенном пути, нет собственных коммитов, а ее вершина равна ожидаемому базовому коммиту; иначе команда
  останавливается с кодом `3` и больше ничего не меняет. Записывается фактический путь worktree, возвращенный Orca; правило
  «`/` в `-`» для каталога относится только к провайдеру git.
- `orca worktree rm` удаляет worktree и его ветку. Команда вызывает его только после успешной проверки
  `git merge-base --is-ancestor <branch> <topic>` и затем удаляет оставшуюся ветку через `git branch -D`.
- `orca worktree rm` возвращается до завершения удаления. Команда ждет, пока `git worktree list` перестанет
  показывать путь (до 30 с); по истечении времени отказывает с кодом `3` и сохраняет ветку. Ветка, удаленная Orca за это
  время, не считается ошибкой.
- Форма ответа `orca worktree create --json` сверяется с записанным реальным ответом
  (`integrations/specsmd/testdata/orca/worktree-create-reply.json`). При `AIDLC_GIT_LIVE_ORCA=1` и доступной среде Orca
  `orca-live.test.ts` создает настоящий worktree, проверяет переименование ветки и записанный путь и удаляет его;
  без переменной или без Orca тест пропускается.
- Если Orca недоступен или отключен, переход на git записывается в журнал с причиной: как предупреждение при
  `worktree_provider: orca`, как информация при `git`. Неудачная проверка результата Orca никогда не заменяется провайдером
  git; Orca `create` с неизвестным исходом тоже не повторяется.
- Worktree всегда удаляет провайдер, который его создал (`provider` в записанном состоянии), независимо от текущей
  конфигурации.

`worktree_root` (по умолчанию родительский каталог текущего рабочего дерева) относится к провайдеру git; он должен оставаться
внутри родительского каталога репозитория.

## 5. Записанное состояние

Соответствие идентификаторов веткам и worktree хранится во frontmatter артефактов и читается оттуда.

| Файл | Ключ `git:` | Содержимое |
|------|-------------|------------|
| `memory-bank/intents/<intent-id>/requirements.md` | `topic_branch`, `base_branch`, `topic_worktree`, `inception_branch`, `inception_worktree`, `operations_branch`, `operations_worktree`, `provider`, `inception_provider`, `operations_provider`, `inception_integrated_commit`, `operations_integrated_commit` | Тематическая ветка и ветки стадий intent |
| `memory-bank/bolts/<bolt-id>/bolt.md` | `provider`, `branch`, `worktree`, `base_commit`, `integrated_commit` | Рабочая ветка bolt, вершина тематической ветки в момент создания и коммит слияния при интеграции |
| `memory-bank/intents/<intent-id>/inception-log.md`, `operations-log.md`, `units/<unit>/construction-log.md` | таблица `Timestamp, Event, Branch, Worktree, Commit` | События `branch-created`, `bolt-integrated`, `stage-integrated` |

Записи атомарны и не меняют остальные ключи frontmatter. Артефакты без блока `git:` считаются устаревшими: `aidlc-git status`
сообщает о них как о таковых, блок в них не дописывается. `aidlc-gate init` использует `git.base_commit` из `bolt.md` как
базу цикла проверки и отказывает, если `HEAD` не потомок этого коммита или выбранная ветка отличается от `git.branch`; bolt
без блока `git:` сохраняет прежнее поведение (см. [Цикл проверяемой разработки](../verification/loop.md)).

`aidlc-git status [--intent <intent-id>]` перечисляет тематическую ветку, ветки стадий и bolts с провайдером, веткой, worktree
и состоянием: `integrated`, `unmerged`, `missing` (записанная ветка или worktree отсутствует), `legacy` или `unknown`.

## 6. Жизненный цикл intent

Команды запускаются из каталога, указанного в столбце «Где». Работа стадии всегда продолжается в worktree, который выводит
команда запуска.

| Шаг | Команда | Где | Результат |
|-----|---------|-----|-----------|
| 1. Тематическая ветка и inception | `aidlc-git topic start` | любой worktree репозитория | тематическая ветка, ее worktree, ветка и worktree inception |
| 2. Коммиты inception | `aidlc-git commit --stage inception` | worktree inception | коммит каталога intent |
| 3. Интеграция inception | `aidlc-git integrate --stage inception` | worktree тематической ветки | слияние `--no-ff` в тематическую ветку, ветка и worktree inception удалены |
| 4. Запуск bolt | `aidlc-git bolt start` | любой worktree | ветка и worktree bolt от вершины тематической ветки |
| 5. Коммиты и завершение bolt | `aidlc-git commit`, `bolt-complete.cjs` | worktree bolt | коммиты стадий и коммит завершения |
| 6. Интеграция bolt | `aidlc-git integrate --bolt` | worktree тематической ветки | слияние `--no-ff` в тематическую ветку, ветка и worktree bolt удалены |
| 7. Operations | `aidlc-git stage start --stage operations`, `commit`, `integrate --stage operations` | worktree operations или тематической ветки | ветка operations слита в тематическую |
| 8. Завершение intent | `aidlc-git intent finish` | worktree тематической ветки | проверки завершенности, файл MR/PR тематической ветки |
| 9. Публикация | `aidlc-git publish --intent --confirm` | worktree тематической ветки, разработчик | push тематической ветки и MR/PR в `dev` |

### 6.1 Запуск тематической ветки (inception)

```sh
aidlc-git id new --kind intent --slug rag-indexing
aidlc-git id check --kind intent --id rag-indexing-87d7fac1
aidlc-git topic start --type feature --name rag-indexer --intent rag-indexing-87d7fac1
```

`topic start` выполняет `git fetch --prune <remote>`, создает тематическую ветку от `<remote>/<base_branch>`
(`<remote>/main` для `--type hotfix`), не трогая локальные `dev` и `main`, создает worktree тематической ветки, затем ветку и
worktree inception от тематической ветки. Команда отказывает, если тематическая ветка, ветка inception или путь worktree уже
существуют, а также при неудачном fetch (код `5`, ничего не создано). Если ветку inception создать не удалось, тематическая
ветка и ее worktree удаляются обратно. Команда записывает блок `git:` в `requirements.md` и события `branch-created` в
`inception-log.md` в worktree inception.

Навыки inception (intent-create, requirements, units, story-create, bolt-plan, review) вызывают `id new`, `id check` и
`commit` на своих шагах. Коммит артефактов стадии выполняется из worktree inception:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --stage inception --summary "Add requirements and units of the indexer"
```

`commit` индексирует только пути стадии (каталог intent) и коммитит их в записанную ветку с сообщением, построенным по
индексированному diff (раздел 7). Команда отказывает в защищенных ветках, в ветке, не являющейся записанной, и когда
коммитить нечего; изменения вне путей стадии остаются незакоммиченными и выводятся как предупреждение.

После ревью ветка inception интегрируется из worktree тематической ветки (раздел 6.4):

```sh
aidlc-git integrate --intent rag-indexing-87d7fac1 --stage inception --summary "Integrate the reviewed inception artifacts"
```

### 6.2 Construction

```sh
aidlc-git bolt start indexer-core-chunking-87d7fac1
```

`bolt start` читает запланированный `bolt.md` на вершине тематической ветки и создает рабочую ветку и worktree от этой
вершины. Команда отказывает, если bolt из `requires_bolts` не интегрирован в тематическую ветку (его `integrated_commit`
должен содержаться в тематической ветке; недостающие bolts называются), если bolt уже интегрирован или уже запущен и если
bolt не принадлежит intent. Она записывает `git.provider`, `git.branch`, `git.worktree` и `git.base_commit` в `bolt.md` и
событие `branch-created` в `construction-log.md`. Для `tdd-verified-construction-bolt` `base_commit` — база цикла проверки.

Во время construction каждая стадия заканчивается коммитом из worktree bolt:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --bolt indexer-core-chunking-87d7fac1 --stage plan --summary "Record the plan"
```

Пути коммита bolt — каталог bolt `memory-bank/bolts/<bolt-id>`, `owned_paths` из `bolt.md` и каталог unit; стадия `complete`
дополнительно включает `requirements.md` intent. Коммит завершения и интеграцию выполняет
`.specsmd/aidlc/scripts/bolt-complete.cjs`:

```sh
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking-87d7fac1
```

Скрипт обновляет статусы, запускает `aidlc-git commit ... --stage complete` в worktree bolt, затем `aidlc-git integrate --bolt`
в worktree тематической ветки, записанном в `git.topic_worktree`, и выводит `aidlc-git commit exit <n>` и
`aidlc-git integrate exit <n>`. Bolt без блока `git:` пропускает оба вызова. Если вызов не удался, статусы уже обновлены;
нужно выполнить выведенные команды повтора, а не запускать скрипт снова.
Исполняемый файл обоих вызовов — `AIDLC_GIT_BIN`, если переменная задана, иначе `integrations/specsmd/bin/aidlc-git` корня
рабочего дерева, в котором выполняется вызов, иначе `aidlc-git` из `PATH`.

О цикле проверяемой разработки (`tdd-verified-construction-bolt`) см. [Цикл проверяемой разработки](../verification/loop.md).
Заметки о шлюзе, относящиеся к этому intent, описаны там и в [Конфигурация проверки](../verification/configuration.md):
`aidlc-gate checkpoint --reject` (раздел 12 руководства по циклу) и настраиваемый тайм-аут команд шлюза
`timeouts.command_ms` (раздел 3.7 справочника по конфигурации). Команды шлюза, запускаемые из корня репозитория, используют
корневой `vitest.config.ts`, который собирает тесты только пакета `integrations/specsmd`, поэтому фикстуры и проверки в
`memory-bank/` не собираются.

### 6.3 Operations

```sh
aidlc-git stage start --intent rag-indexing-87d7fac1 --stage operations
aidlc-git commit --intent rag-indexing-87d7fac1 --stage operations --summary "Record the build and deploy results"
aidlc-git integrate --intent rag-indexing-87d7fac1 --stage operations --summary "Integrate the operations artifacts"
```

`stage start` создает `<topic>--operations--<intent-id>` от вершины тематической ветки. Команда отказывает, если ветка
стадии уже записана в `requirements.md` или уже существует. Тег версии сборки берется из потока релиза (раздел 6.7), а не из
хеша коммита.

### 6.4 Интеграция

`aidlc-git integrate (--stage inception|operations | --bolt <bolt-id>) --intent <intent-id>` запускается в worktree тематической
ветки и никогда не в worktree сливаемой ветки. При `bolt_integration: local-merge` (по умолчанию):

1. Проверяется, что рабочий worktree и worktree тематической ветки чисты и что в ветке есть изменения относительно
   тематической.
2. Рабочая ветка сливается командой `git merge --no-ff` с сообщением, построенным по diff: заголовок —
   `merge(<intent-id>): integrate bolt <bolt-id>` или `merge(<intent-id>): integrate stage <stage>`, тело перечисляет
   измененные пути, сгруппированные по модулям.
3. Проверяется `git merge-base --is-ancestor <branch> <topic>`, `integrated_commit` (`<stage>_integrated_commit` для стадии)
   записывается в файл состояния, событие — в журнал, оба файла коммитятся коммитом записи
   `docs(<unit>): record integration of bolt <bolt-id>`.
4. Worktree удаляется через его провайдера, слитая ветка удаляется, только после проверки предка.

Удаление worktree и ветки никогда не происходит до успешной проверки предка. Если запись не удалась, worktree тематической
ветки сбрасывается к коммиту до слияния (только пока `HEAD` — коммит этого запуска), а ветка и worktree сохраняются. Если
после коммитов не удалось только удаление, команда сообщает, что осталось; повторный запуск завершает удаление.

При `bolt_integration: pr` команда `integrate` ничего не сливает: она выводит заголовок и тело MR/PR в тематическую ветку
(`--breaking` и `--verification` заполняют разделы тела); MR/PR открывает разработчик.

### 6.5 Конфликты после integrate

При конфликте слияния `integrate` выполняет `git merge --abort`, поэтому worktree тематической ветки чист и находится на
коммите до слияния, выводит конфликтующие файлы и завершается с кодом `6`. Ничего не разрешается автоматически, рабочая
ветка и worktree сохраняются. Как разрешить:

1. В рабочем worktree слить тематическую ветку в рабочую с сообщением, проходящим правила коммитов:
   `git merge -m "merge(<intent-id>): merge <topic> into <work branch>" <topic>`.
2. Разрешить файлы, названные в выводе, закоммитить разрешение с сообщением, проходящим правила коммитов, и заново запустить
   проверку bolt, если его код изменился.
3. Заново запустить `aidlc-git integrate` из worktree тематической ветки.

Если worktree тематической ветки сообщает о незакоммиченных изменениях (код `3`), их нужно закоммитить или отбросить; грязный
рабочий worktree блокирует интеграцию по той же причине.

### 6.6 Завершение intent

```sh
aidlc-git intent finish rag-indexing-87d7fac1 --summary "Add the retrieval indexer" --verification "npm run check"
```

`intent finish` запускается в worktree тематической ветки на тематической ветке. После `git fetch --prune` (пропускается с
`--no-fetch`) команда отказывает с кодом `3` и доказательствами по каждому невыполненному условию, если не выполнено хотя бы
одно из условий:

- каждый bolt и unit intent имеет статус `complete`, у каждого bolt с блоком `git:` есть `integrated_commit`, содержащийся в
  тематической ветке, а записанные стадии inception и operations интегрированы;
- ни одна рабочая ветка intent (локальная или удаленная) не осталась неслитой в тематическую ветку;
- документация двуязычна: каждому измененному пути в `docs/en/` соответствует тот же путь в `docs/ru/` и наоборот, а
  `README.md` меняется вместе с `README.ru.md`;
- diff относительно `<remote>/<base>` не добавляет строк, совпадающих с `commit.forbidden_patterns`, вне `.claude/`,
  `.specsmd/`, `memory-bank/`, `CLAUDE.md` и `CLAUDE.local.md`.

При успехе команда записывает `memory-bank/intents/<intent-id>/merge-request.md` (заголовок
`merge(<intent-id>): merge <topic> into <base>` и разделы Summary, Changes per module, Breaking changes, Verification).
`aidlc-git pr prepare --intent <intent-id>` записывает тот же файл без проверок завершенности, для тематической ветки,
публикуемой до завершения intent.

### 6.7 Публикация, релиз и hotfix

Push и создание MR/PR никогда не выполняются автоматически. `publish` без `--confirm` выводит точные команды и не имеет
побочных эффектов:

```sh
aidlc-git publish --intent rag-indexing-87d7fac1
aidlc-git publish --intent rag-indexing-87d7fac1 --confirm
```

С `--confirm` команда по порядку выполняет `git push <remote> refs/heads/<source>:refs/heads/<source>`, для релиза и hotfix
`git push <remote> refs/tags/v<version>` и по одному вызову `pr_tool` на каждый подготовленный файл MR/PR (форма `gh pr create`;
`glab mr create` для `glab`). Файлы MR/PR должны существовать заранее: `pr prepare` или `intent finish` для тематической
ветки, `release finish` или `hotfix finish` для релиза или hotfix; при отсутствии файла `publish` называет команду, которую
нужно выполнить. Первый упавший шаг останавливает запуск и называет выполненные и оставшиеся команды. `publish` доступен
только человеку: Bash-защита запрещает его, а также голые `git push` и `gh pr create` для ролей проверяемого цикла и просит
разработчика выполнить команду с префиксом `!` (см. [Правила защиты и хуки репозитория](hooks.md)).

Потоки релиза и hotfix используют SemVer `MAJOR.MINOR.PATCH` без ведущих нулей и теги `v<version>`; версия передается явно,
версии в `package.json` не меняются.

```sh
aidlc-git release start --version 1.2.0
# work and commit in the printed worktree of release/1.2.0
aidlc-git release finish --version 1.2.0 --summary "Release 1.2.0"
aidlc-git publish --release 1.2.0 --confirm

aidlc-git hotfix start --name memory-ttl
aidlc-git hotfix finish --version 1.2.1 --name memory-ttl --summary "Fix the memory TTL"
aidlc-git publish --hotfix memory-ttl --confirm
```

- `release start` создает `release/<version>` от `<remote>/<base_branch>` с worktree; `hotfix start` создает `hotfix/<name>`
  от `<remote>/main`. Обе команды отказывают при существующей ветке или теге и завершаются с кодом `5` при неудачном fetch.
- `release finish` и `hotfix finish` создают аннотированный локальный тег `v<version>` и записывают два файла MR/PR: в `main`
  и в базовую ветку (`memory-bank/releases/<version>/to-<target>.md` и `memory-bank/hotfixes/<name>/to-<target>.md`). Они
  отказывают при грязном worktree, существующем теге и отсутствующей целевой ветке. Без `--version` / `--name`
  `release finish` берет версию из имени текущей ветки.
- `release/*` и `hotfix/*` попадают в `main` и `dev` только через два MR/PR. `publish` отправляет тег, только если он предок
  вершины исходной ветки. Теги создаются локально и публикуются только командой `publish --confirm`.

## 7. Текст коммитов и MR/PR

Сообщения строятся по diff, а не из свободного текста: тело перечисляет каждый измененный путь индексированного diff (для
слияний — сливаемой ветки) с видом изменения, сгруппированные по модулям; абзац summary передает вызывающий после чтения
этого diff. Шаблоны:

| Сообщение | Заголовок |
|-----------|-----------|
| Коммит стадии bolt | `docs(<unit>): record stage <stage> of bolt <bolt-id>` |
| Коммит завершения | `docs(<unit>): complete bolt <bolt-id>` |
| Коммит стадии inception или operations | `docs(<intent-id>): record stage <stage>` |
| Слияние при интеграции | `merge(<intent-id>): integrate bolt <bolt-id>` или `merge(<intent-id>): integrate stage <stage>` |
| Запись интеграции | `docs(<unit>): record integration of bolt <bolt-id>` или `docs(<intent-id>): record integration of stage <stage>` |
| MR/PR | заголовок `merge(<scope>): merge <source> into <target>`; разделы Summary, Changes per module, Breaking changes, Verification |

Каждый сформированный текст проверяется по правилам `commit:` из `memory-bank/git.yaml` (типы, scope, тело, запрещенные
шаблоны) до использования, а отклоненный текст останавливает команду. Заголовок записи `docs(<unit>): ...`, создаваемый
инструментом, не проверяется по списку типов; остальные правила действуют. Изменение правил меняет проверку, Bash-защиту и
хук `commit-msg` без изменений кода (см. [Конфигурация](configuration.md)). Ограничений длины текста коммита и MR/PR нет.

## 8. Связанные документы

- [Справочник команд](cli.md): каждая команда, параметр и код завершения.
- [Конфигурация](configuration.md): `memory-bank/git.yaml`.
- [Правила защиты и хуки репозитория](hooks.md): защищенные ветки, отклоненные коммиты и push, установка хуков.
- [Методология AI-DLC](../aidlc/methodology.md): фазы, bolts, типы bolt, идентификаторы.
- [Цикл проверяемой разработки](../verification/loop.md) и [Конфигурация проверки](../verification/configuration.md).
