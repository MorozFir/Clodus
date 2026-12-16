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
dev                       integration, default target branch (target_branch)
 └─ feature/rag-indexer                          topic branch, one intent, checked out in the topic worktree
     ├─ (session bolts)                          commits are made directly on the topic branch
     ├─ bolt/indexer-core-chunking-87d7fac1      isolated bolt, merged back with one --no-ff merge commit
     └─ bolt/indexer-core-ranking-87d7fac1       isolated bolt, merged back with one --no-ff merge commit
```

```mermaid
flowchart LR
  I[коммиты inception и operations] --> T[тематическая ветка]
  S[коммиты session bolt] --> T
  B[bolt/bolt-id, один коммит слияния] --> T
  D[целевая ветка] -->|aidlc-git sync| T
  T -->|MR/PR| D
```

| Правило | Значение |
|---------|----------|
| Долгоживущие ветки | `main` (релизы), `dev` (интеграция); коммиты, слияния, rebase, reset и push в них запрещены |
| Тематическая ветка | `<type>/<name>`, `<type>` — `feature`, `fix` или `hotfix`; это ветка, выбранная в терминале разработчика (или созданная от защищенной ветки командой `aidlc-git intent start`); одна тематическая ветка содержит один intent |
| Целевая ветка | Ветка, в которую доставляется тематическая: `target_branch` из `memory-bank/git.yaml` (по умолчанию `dev`), `main` для темы `hotfix` или значение `--target`; записывается для каждого intent |
| Inception и operations | Коммиты в тематической ветке; веток по стадиям нет |
| Bolt | Session bolt работает в тематической ветке; изолированный bolt работает в `bolt/<bolt-id>` в собственном worktree (`--isolated` или каждый bolt при `bolt_branches: always`) |
| Ветка bolt в тематическую | Один `git merge --no-ff` командой `aidlc-git integrate` с трейлерами `Bolt: <bolt-id>` и `Intent: <intent-id>`; коммита записи после него нет |
| Целевая ветка в тематическую | `aidlc-git sync`, только пока ни один bolt intent не находится в цикле проверки |
| Тематическая ветка в целевую, `release/*` и `hotfix/*` в `main` и `dev` | Всегда MR/PR |
| Push, MR/PR и слияние | Разработчик либо основная сессия намерения на уровне `autonomous` через `aidlc-git publish --confirm` и `aidlc-git pr merge --confirm` для допустимой целевой ветки (не защищенной, кроме `target_branch`; цели в `main` остаются у разработчика); release и hotfix остаются у разработчика |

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

`id check` ищет идентификатор в `memory-bank/` текущего дерева, в `<remote>/<target>` (`git ls-tree`), в деревьях локальных и
удаленных веток, в именах веток и в именах веток worktree после `git fetch --prune`. Код завершения `0` — идентификатор
свободен, `4` — занят (выводится каждое место), `5` — проверка неполна (например, не удался fetch; остальные источники все
равно проверяются, в журнал пишется предупреждение).

### 3.2 Имена веток

Одна функция строит имена веток из идентификаторов, один шаблон их проверяет; Bash-защита и хуки репозитория используют тот
же шаблон.

| Ветка | Имя |
|-------|-----|
| Тематическая | `<type>/<name>`, `<name>` выбирает разработчик в kebab-case, например `feature/rag-indexer` |
| Bolt | `bolt/<bolt-id>`, полный идентификатор bolt вместе с хешем intent, например `bolt/indexer-core-chunking-87d7fac1`; существует только для изолированного bolt |
| Релиз | `release/<major>.<minor>.<patch>` |
| Hotfix | `hotfix/<name>` |

В имени тематической ветки `--` не используется как разделитель стадии, веток по стадиям нет. Ветка bolt не может быть
тематической и не может быть целевой. Сформированное имя длиннее `name_max_length` (по умолчанию `120`) отклоняется с
указанием идентификатора, который нужно сократить; имена никогда не обрезаются. Ветки bolt строятся из идентификатора bolt
и никогда не разбираются обратно в идентификаторы; соответствие идентификатора ветке и worktree хранится в артефактах
(раздел 5).

Пример: bolt `git-cli-naming-87d7fac1` intent `git-workflow-87d7fac1`, запущенный с `--isolated`, разрабатывается в
`bolt/git-cli-naming-87d7fac1`; запущенный без него — в `feature/git-workflow`.

## 4. Провайдеры worktree

Каждая ветка изолированного bolt живет в своем worktree. Провайдер выбирается при каждом запуске команды по `worktree_provider` в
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

Соответствие идентификаторов веткам и worktree хранится во frontmatter артефактов и читается оттуда. Оба блока содержат
`schema: aidlc-git-state/v2`.

| Файл | Ключ `git:` | Содержимое |
|------|-------------|------------|
| `memory-bank/intents/<intent-id>/requirements.md` | `schema`, `topic_branch`, `target_branch`, `topic_worktree` | Тематическая ветка intent, ветка, в которую он доставляется, и worktree, в котором выполнен `intent start` |
| `memory-bank/bolts/<bolt-id>/bolt.md` | `schema`, `provider`, `branch`, `worktree`, `base_commit` | Ветка и worktree bolt и вершина тематической ветки в момент запуска; у session bolt `branch` — тематическая ветка, `worktree` — worktree тематической ветки, `provider` равен `null` |
| `units/<unit>/construction-log.md` | таблица `Timestamp, Event, Branch, Worktree, Commit` | Событие `branch-created`, записывается только для изолированного bolt |

Записи атомарны и не меняют остальные ключи frontmatter. Интеграция bolt не записывается: она определяется по истории
тематической ветки, где коммит слияния при интеграции содержит трейлер `Bolt: <bolt-id>` (session bolt интегрируется своим
коммитом завершения с тем же трейлером). Влита ли ветка, решает происхождение коммитов (`git merge-base --is-ancestor`), а
не сохраненный идентификатор коммита. Артефакты без блока `git:` считаются устаревшими: `aidlc-git status` сообщает о них
как о таковых, блок в них не дописывается. Блок другой схемы отклоняется (раздел 8). `aidlc-gate init` использует
`git.base_commit` из `bolt.md` как базу цикла проверки и отказывает, если `HEAD` не потомок этого коммита или выбранная
ветка отличается от `git.branch`; bolt без блока `git:` сохраняет прежнее поведение (см. [Цикл проверяемой
разработки](../verification/loop.md)).

`aidlc-git status [--intent <intent-id>]` перечисляет тематическую ветку и bolts с провайдером, веткой, worktree и
состоянием: `integrated`, `unmerged`, `missing` (записанная ветка или worktree отсутствует), `legacy` или `unknown`.

## 6. Жизненный цикл intent

Команды запускаются из каталога, указанного в столбце «Где». Терминал разработчика остается в тематической ветке; в другом
worktree работает только изолированный bolt.

| Шаг | Команда | Где | Результат |
|-----|---------|-----|-----------|
| 1. Запуск intent | `aidlc-git intent start` | тематическая ветка или защищенная ветка с `--type` и `--name` | блок `git:` в `requirements.md` с тематической веткой, целевой веткой и worktree тематической ветки |
| 2. Коммиты inception | `aidlc-git commit --stage inception` | worktree тематической ветки | коммит каталога intent в тематической ветке |
| 3. Запуск bolt | `aidlc-git bolt start [--isolated]` | worktree тематической ветки | session bolt в тематической ветке или `bolt/<bolt-id>` и ее worktree |
| 4. Коммиты и завершение bolt | `aidlc-git commit`, `bolt-complete.cjs` | worktree bolt | коммиты стадий и коммит завершения |
| 5. Интеграция bolt | `aidlc-git integrate --bolt` | worktree тематической ветки | изолированный bolt: один коммит слияния `--no-ff`, ветка и worktree bolt удалены; session bolt: сливать нечего |
| 6. Синхронизация | `aidlc-git sync` | worktree тематической ветки | целевая ветка слита в тематическую |
| 7. Operations | `aidlc-git commit --stage operations` | worktree тематической ветки | коммит в тематической ветке |
| 8. Завершение intent | `aidlc-git intent finish` | worktree тематической ветки | проверки завершенности, файл MR/PR тематической ветки |
| 9. Публикация | `aidlc-git publish --intent --confirm` | worktree тематической ветки, разработчик или основная сессия на уровне `autonomous` | push тематической ветки и MR/PR в целевую ветку |
| 10. Слияние | `aidlc-git pr merge --intent --confirm` | worktree тематической ветки, разработчик или основная сессия на уровне `autonomous` | коммит слияния MR/PR в целевой ветке после локального результата набора проверок и CI-гейта |

### 6.1 Запуск intent (inception)

```sh
aidlc-git id new --kind intent --slug rag-indexing
aidlc-git id check --kind intent --id rag-indexing-87d7fac1
aidlc-git intent start --intent rag-indexing-87d7fac1
```

`intent start` в тематической ветке (`feature/<name>`, `fix/<name>` или `hotfix/<name>`) принимает текущую ветку как
тематическую: ничего не создается, а текущий worktree становится worktree тематической ветки. В защищенной ветке тематическая
ветка создается в текущем worktree командой `git switch -c`, поэтому после этого терминал находится на ней:

```sh
aidlc-git intent start --intent rag-indexing-87d7fac1 --type feature --name rag-indexer
```

В защищенной ветке `--type` и `--name` обязательны (иначе код `2`); в тематической ветке они отклоняются. Тема `hotfix`
создается только от `main`. Команда записывает `topic_branch`, `target_branch` и `topic_worktree` в блок `git:` файла
`requirements.md` и ничего не коммитит; блок попадает в первый коммит inception. Повторный запуск в той же тематической
ветке сообщает `already_started` и ничего не меняет; запуск в другой ветке, чем записанная, отклоняется.

Целевая ветка — это `--target`, иначе `main` для темы `hotfix`, иначе `target_branch` из `memory-bank/git.yaml` (по
умолчанию `dev`). Команда отказывает (код `3`), если цель равна тематической ветке, является веткой bolt или не существует ни
локально, ни как `<remote>/<target>`. Ветку bolt, ветку прежнего вида со стадией в имени и ветку релиза нельзя принять как
тематическую.

Навыки inception (intent-create, requirements, units, story-create, bolt-plan, review) вызывают `id new`, `id check` и
`commit` на своих шагах. Коммиты inception и operations выполняются в тематической ветке:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --stage inception --summary "Add requirements and units of the indexer"
```

`commit` индексирует только пути стадии (каталог intent) и коммитит их в выбранной ветке, которая должна быть записанной
тематической веткой, с сообщением, построенным по индексированному diff (раздел 7). Команда отказывает в защищенных ветках,
в ветке, не являющейся записанной, и когда коммитить нечего; изменения вне путей стадии остаются незакоммиченными и
сообщаются предупреждением. После inception интегрировать нечего.

### 6.2 Construction

```sh
aidlc-git bolt start indexer-core-chunking-87d7fac1
aidlc-git bolt start indexer-core-ranking-87d7fac1 --isolated
```

`bolt start` читает запланированный `bolt.md` на вершине тематической ветки. Вид ветки зависит от `bolt_branches` (см.
[Конфигурация](configuration.md), раздел 3.1):

| Режим | Когда | Результат |
|-------|-------|-----------|
| Session bolt | `bolt_branches: when-isolated` (по умолчанию) и нет `--isolated` | Ветка не создается; bolt работает в тематической ветке в worktree тематической ветки. `git.branch` — тематическая ветка, `git.worktree` — ее worktree, `git.provider` равен `null` |
| Изолированный bolt | `--isolated` или `bolt_branches: always` | Ветка `bolt/<bolt-id>` и ее worktree от вершины тематической ветки через провайдер worktree; событие `branch-created` в `construction-log.md` |

Изолированный bolt нужен, когда несколько bolts выполняются параллельно: session bolt использует рабочее дерево тематической
ветки, поэтому у intent одновременно активен не более одного session bolt. `bolt start` отказывает (код `3`), когда:

- `bolt.md` отсутствует на вершине тематической ветки или bolt принадлежит другому intent;
- bolt уже интегрирован в тематическую ветку или уже запущен (ветка `bolt/<bolt-id>` существует или записана);
- bolt из `requires_bolts` не интегрирован в тематическую ветку (отсутствующие bolts названы);
- session bolt запрошен вне worktree тематической ветки или другой session bolt intent не завершен (сообщение называет его и
  предлагает `--isolated`).

Команда записывает блок `git:` в `bolt.md` (раздел 5). Для `tdd-verified-construction-bolt` `base_commit` служит базой цикла
проверки.

Во время construction каждая стадия заканчивается коммитом из worktree bolt:

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --bolt indexer-core-chunking-87d7fac1 --stage plan --summary "Record the plan"
```

Пути коммита bolt — каталог bolt `memory-bank/bolts/<bolt-id>`, `owned_paths` из `bolt.md` и каталог unit; стадия `complete`
дополнительно включает `requirements.md` intent. Выбранная ветка должна совпадать с веткой, записанной в `git.branch` bolt.
Сообщение коммита `complete` заканчивается трейлерами `Bolt: <bolt-id>` и `Intent: <intent-id>`. Коммит завершения
выполняет `.specsmd/aidlc/scripts/bolt-complete.cjs`, который запускает рабочий bolt в собственном worktree; интеграция —
отдельный шаг координатора (`aidlc-run finish`, см. [Параллельное выполнение болтов](../execution/guide.md), раздел 4.1):

```sh
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking-87d7fac1
```

Скрипт обновляет статусы и выполняет `aidlc-git commit ... --stage complete` в worktree bolt; он выводит
`aidlc-git commit exit <n>` и завершается с кодом `1`, если вызов не удался. Ветку bolt скрипт не интегрирует. Bolt без
блока `git:` пропускает вызов. Если вызов завершился ошибкой, статусы уже обновлены; нужно выполнить выведенную команду
повтора, а не скрипт. Исполняемый файл — `AIDLC_GIT_BIN`, если он задан, иначе `integrations/specsmd/bin/aidlc-git` из
корня рабочего дерева, в котором выполняется вызов, иначе `aidlc-git` из `PATH`; `AIDLC_GIT_BIN`, указывающий на лаунчер
`<root>/integrations/specsmd/bin/aidlc-git`, запускает `dist/bin/aidlc-git.js` рядом с этим лаунчером напрямую, так как
лаунчер выбрал бы dist по верхнему уровню git рабочего каталога (worktree bolt). Координатор никогда не запускает этот
скрипт, лаунчер или файл dist из worktree bolt: `aidlc-run finish` требует, чтобы коммит завершения уже был в ветке bolt,
и выполняет `aidlc-git integrate --bolt` из worktree тематической ветки собственной программой.

О проверяемом цикле (`tdd-verified-construction-bolt`) см. [Цикл проверяемой разработки](../verification/loop.md). Заметки о
gate этого intent описаны там и в [Конфигурация проверки](../verification/configuration.md): `aidlc-gate checkpoint --reject`
(раздел 12 руководства по циклу) и настраиваемый тайм-аут команд gate `timeouts.command_ms` (раздел 3.7 справочника
конфигурации). Команды gate из корня репозитория используют корневой `vitest.config.ts`, который собирает тесты только
пакета `integrations/specsmd`, поэтому фикстуры и проверки в `memory-bank/` не собираются.

### 6.3 Operations

```sh
aidlc-git commit --intent rag-indexing-87d7fac1 --stage operations --summary "Record the build and deploy results"
```

Артефакты operations коммитятся в тематической ветке так же, как артефакты inception; ветки по стадиям и шага интеграции
нет. Тег версии сборки берется из потока релиза (раздел 6.8), а не из хеша коммита.

### 6.4 Интеграция

`aidlc-git integrate --intent <intent-id> --bolt <bolt-id>` запускается в worktree тематической ветки и никогда не в worktree
сливаемой ветки. Поведение зависит от вида bolt:

- У session bolt нет ветки для слияния. Если bolt завершен, команда успешна с `mode: session`: его работа уже в тематической
  ветке, а интеграцией служит коммит завершения с трейлером `Bolt: <bolt-id>`. Пока bolt не завершен, команда отказывает, а
  `--continue` для него — ошибка использования.
- Изолированный bolt при `bolt_integration: local-merge` (по умолчанию) сливается так.

1. Команда проверяет, что ни bolt, ни какой-либо session bolt intent не находится в цикле проверки (фаза цикла не
   `complete` и не `aborted`), что worktree bolt и worktree тематической ветки чистые и что у ветки есть изменения
   относительно тематической.
2. Она сливает `bolt/<bolt-id>` командой `git merge --no-ff` с сообщением, построенным по diff: заголовок —
   `merge(<intent-id>): integrate bolt <bolt-id>`, тело перечисляет измененные пути по модулям, а сообщение заканчивается
   трейлерами `Bolt: <bolt-id>` и `Intent: <intent-id>`. Это единственный коммит интеграции: коммита записи после него нет,
   файлы состояния не меняются.
3. Она проверяет `git merge-base --is-ancestor bolt/<bolt-id> <topic>`, удаляет worktree через его провайдер и удаляет
   слитую ветку, только после проверки предка.

Если коммит слияния есть, а проверка предка не прошла, worktree тематической ветки сбрасывается на коммит до слияния
(только пока `HEAD` — слияние этого запуска), а ветка сохраняется. Если не удалось только удаление, команда сообщает, что
осталось; повторный запуск завершает удаление. Запуск после завершенной интеграции завершается с кодом `0` и сообщением
«already integrated» и ничего не меняет. Состояние интеграции читается из git: `aidlc-git status` и `intent finish`
считают bolt интегрированным, если из тематической ветки достижим коммит с трейлером `Bolt: <bolt-id>`.

При `bolt_integration: pr` `integrate` ничего не сливает: он выводит заголовок и тело MR/PR в тематическую ветку (`--breaking`
и `--verification` заполняют разделы тела); MR/PR открывает разработчик либо основная сессия намерения на уровне
`autonomous` через `aidlc-git publish`.

### 6.5 Синхронизация с целевой веткой

```sh
aidlc-git sync --intent rag-indexing-87d7fac1
```

`sync` запускается в worktree тематической ветки на тематической ветке. Команда выполняет fetch (`--no-fetch` использует
существующую `<remote>/<target>` или локальную целевую ветку) и сливает целевую ветку intent в тематическую одним коммитом
слияния `--no-ff` `merge(<intent-id>): merge <target> into <topic>`. Если цель уже содержится в тематической ветке, команда
сообщает `up to date` и ничего не меняет.

Политика синхронизации:

- `sync` сливает, только пока ни один bolt intent не находится в цикле проверки. Циклу нужны стабильные `base_commit` и
  блокировка тестов, поэтому пока любой цикл в фазе, отличной от `complete` и `aborted`, `sync` отклоняется (код `3`) с
  причиной, называющей bolts и фазы, и ничего не сливает. Запускайте команду после завершения или прерывания циклов.
- Ветки bolt никогда не получают слияния тематической или целевой ветки. Ветка bolt создается от вершины тематической ветки
  и только сливается обратно; цель попадает в изолированный bolt лишь через тематическую ветку после интеграции bolt.
- Конфликт `sync` прерывает слияние (worktree тематической ветки чистый и на прежнем коммите), выводит конфликтующие файлы и
  завершается с кодом `6`. Его разрешают ручным `git merge` целевой ветки в тематической ветке; это допустимо, поскольку
  ни один цикл проверки не активен.
- Bolt, запущенный до этой политики, блокировка которого должна следовать за базовой веткой, слитой в его ветку,
  использует процедуру повторной блокировки из [Цикл проверяемой разработки](../verification/loop.md), раздел 7.4.

### 6.6 Конфликты после integrate

При конфликте слияния изолированного bolt `integrate` выполняет `git merge --abort`, поэтому worktree тематической ветки
чистый и на коммите до слияния; команда выводит конфликтующие файлы и шаги ниже и завершается с кодом `6`. Ничего не
разрешается автоматически, ветка и worktree bolt сохраняются. Конфликты разрешаются в тематической ветке после завершения
bolt (не внутри ветки bolt и не пока активен цикл проверки):

1. В worktree тематической ветки выполните `git merge --no-ff --no-commit bolt/<bolt-id>`.
2. Разрешите файлы, названные в выводе, и добавьте их в индекс командой `git add`.
3. Выполните `aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --continue`.

`--continue` проверяет, что текущее слияние сливает ровно вершину ветки bolt, что нет неслитых путей, что индекс содержит
только результат разрешения и что worktree bolt чистый. Затем команда коммитит слияние с тем же сообщением и трейлерами,
что и чистая интеграция, и удаляет ветку и worktree. Она отклоняется при `bolt_integration: pr`, пока активен цикл проверки
intent и когда слияния в процессе нет. Слияние, закоммиченное вручную без трейлеров, не распознается как интеграция;
текст отказа описывает, как его переделать.

Если worktree тематической ветки сообщает о незакоммиченных изменениях (код `3`), сначала закоммитьте или отбросьте их;
грязный worktree bolt блокирует интеграцию по той же причине.

### 6.7 Завершение intent

```sh
aidlc-git intent finish rag-indexing-87d7fac1 --summary "Add the retrieval indexer" --verification "npm run check"
```

`intent finish` запускается в worktree тематической ветки на тематической ветке. После `git fetch --prune` (пропускается с
`--no-fetch`) команда отказывает с кодом `3` и доказательствами каждого невыполненного условия, если не выполнено следующее:

- каждый bolt и unit intent имеет статус `complete`, и каждый bolt с блоком `git:` интегрирован, то есть из тематической
  ветки достижим коммит с трейлером `Bolt: <bolt-id>`;
- ни одна ветка bolt intent (локальная или на remote) не осталась неслитой в тематическую ветку;
- документация двуязычная: каждый измененный путь в `docs/en/` имеет тот же путь в `docs/ru/` и наоборот, а `README.md`
  меняется вместе с `README.ru.md`;
- diff относительно `<remote>/<target>` не добавляет строк, совпадающих с `commit.forbidden_patterns`, вне `.claude/`,
  `.specsmd/`, `memory-bank/`, `CLAUDE.md` и `CLAUDE.local.md`.

При успехе команда записывает `memory-bank/intents/<intent-id>/merge-request.md` (заголовок
`merge(<intent-id>): merge <topic> into <target>` и разделы Summary, Changes per module, Breaking changes, Verification).
`aidlc-git pr prepare --intent <intent-id>` записывает тот же файл без проверок завершенности — для тематической ветки,
публикуемой до завершения intent.

### 6.8 Доставка, релиз и hotfix

Доставка намерения — это push тематической ветки, создание MR/PR и слияние MR/PR в целевую ветку. Ее выполняет
разработчик, либо основная сессия намерения на уровне `autonomous` выполняет ее без команды `!` через
`aidlc-git publish --intent <intent-id> --confirm` и затем `aidlc-git pr merge --intent <intent-id> --confirm`. Путь
`autonomous` ограничен двумя командами из основной сессии, целью намерения, не являющейся защищенной веткой, кроме
`target_branch` из `memory-bank/git.yaml` (в этом проекте `main` отклоняется, а `dev` и незащищенные ветки допустимы), и
запуском без роли рабочего: сам `aidlc-git` отказывает в `publish --confirm` и `pr merge --confirm` под ролью рабочего.
Release, hotfix, голые `git push`, `gh pr create`, `gh pr merge`, `glab mr create` и `glab mr merge` остаются у
разработчика на любом уровне; см. [Правила защиты и хуки репозитория](hooks.md).

В конце намерения агент конструирования выполняет две команды доставки после `aidlc-git intent finish`, если уровень
намерения — `autonomous`; ниже `autonomous` он выводит обе команды для разработчика и не выполняет ни одну. При любом
сбое агент останавливается, передает отчет о сбое разработчику и завершает поток намерения; он не повторяет попытку с
другими флагами, не делает force-push, rebase, не закрывает и не редактирует MR/PR, и MR/PR остается открытым (см.
[Параллельное выполнение болтов](../execution/guide.md), раздел 4.4).

`publish` без `--confirm` выводит точные команды и не имеет побочных эффектов:

```sh
aidlc-git publish --intent rag-indexing-87d7fac1
aidlc-git publish --intent rag-indexing-87d7fac1 --confirm
```

С `--confirm` команда по порядку выполняет `git push <remote> refs/heads/<source>:refs/heads/<source>`, для релиза и hotfix
`git push <remote> refs/tags/v<version>` и по одному вызову `pr_tool` на каждый подготовленный файл MR/PR (форма `gh pr create`;
`glab mr create` для `glab`). Файлы MR/PR должны существовать заранее: `pr prepare` или `intent finish` для тематической
ветки, `release finish` или `hotfix finish` для релиза или hotfix; при отсутствии файла `publish` называет команду, которую
нужно выполнить. Повторный `publish --intent --confirm`, когда тематическая ветка уже отправлена на том же коммите и
существует открытый MR/PR из тематической ветки в целевую, пропускает эти шаги и не создает второй MR/PR; удаленная
тематическая ветка, отличающаяся от локальной вершины не-fast-forward, приводит к отказу без force. Первый упавший шаг
останавливает запуск и печатает отчет о сбое: выполненные шаги, упавший шаг с ошибкой git или `pr_tool`, URL MR/PR, если
он существует, и оставшиеся команды. Ниже `autonomous` Bash-защита запрещает `publish --confirm` и просит разработчика
выполнить ее с префиксом `!`; на уровне `autonomous` две команды намерения разрешены только из основной сессии (см.
[Правила защиты и хуки репозитория](hooks.md)).

`aidlc-git pr merge --intent rag-indexing-87d7fac1` без `--confirm` выводит предпосылки с их состоянием и точную команду
слияния `pr_tool` и не выполняет удаленную запись; команда завершается с кодом `0`, когда все предпосылки выполнены, и с
ненулевым кодом иначе. С `--confirm` команда проверяет предпосылки по порядку и останавливается на первой ошибке:

1. существует ровно один открытый MR/PR из тематической ветки в целевую ветку намерения;
2. коммит вершины MR/PR равен локальной вершине тематической ветки и удаленной вершине тематической ветки (`<sha>`);
3. для `<sha>` существует успешный локальный результат набора проверок (`<git-common-dir>/aidlc/suite-results/<sha>.json`);
   если он отсутствует, команда отказывает и называет `aidlc-git intent finish` и команду набора проверок, а сам набор
   никогда не запускает;
4. MR/PR можно слить без конфликтов с целевой веткой;
5. выполнен CI-гейт (`merge_request.require_ci` и `merge_request.ci_wait_ms` из `memory-bank/git.yaml`, раздел 3.4
   [Конфигурации](configuration.md)): упавшая, отмененная или завершившаяся по тайм-ауту проверка останавливает слияние;
   ожидающие проверки опрашиваются с интервалом не менее 10 с, пока не завершатся или не истечет `ci_wait_ms`; при
   отсутствии проверок `require_ci: true` останавливает слияние и называет ключ, а `require_ci: false` оставляет гейтом
   локальный результат набора проверок; `success`, `skipped` и `neutral` проходят.

Когда все проверки выполнены, `pr merge --confirm` запускает `gh pr merge <number> --merge --match-head-commit <sha>` (форма
`glab mr merge` для `pr_tool: glab`) и выводит URL MR/PR и коммит слияния. Флаги `--admin`, `--auto`, `--squash`,
`--rebase` и `--delete-branch` никогда не передаются, поэтому защита удаленной ветки не обходится. Сбой останавливает
команду и печатает тот же отчет о сбое, что и `publish`; агент не повторяет попытку с другими флагами, не делает
force-push, rebase, не закрывает и не редактирует MR/PR. См. [Справочник команд](cli.md), раздел 3.12.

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

- `release start` создает `release/<version>` от `<remote>/<target_branch>` с worktree; `hotfix start` создает `hotfix/<name>`
  от `<remote>/main`. Обе команды отказывают при существующей ветке или теге и завершаются с кодом `5` при неудачном fetch.
- `release finish` и `hotfix finish` создают аннотированный локальный тег `v<version>` и записывают два файла MR/PR: в `main`
  и в целевую ветку (`memory-bank/releases/<version>/to-<target>.md` и `memory-bank/hotfixes/<name>/to-<target>.md`). Они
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
| Коммит завершения | `docs(<unit>): complete bolt <bolt-id>`, трейлеры `Bolt: <bolt-id>`, `Intent: <intent-id>` |
| Коммит стадии inception или operations | `docs(<intent-id>): record stage <stage>` |
| Слияние при интеграции | `merge(<intent-id>): integrate bolt <bolt-id>`, трейлеры `Bolt: <bolt-id>`, `Intent: <intent-id>` |
| Слияние при синхронизации | `merge(<intent-id>): merge <target> into <topic>` |
| MR/PR | заголовок `merge(<scope>): merge <source> into <target>`; разделы Summary, Changes per module, Breaking changes, Verification |

Каждый сформированный текст проверяется по правилам `commit:` из `memory-bank/git.yaml` (типы, scope, тело, запрещенные
шаблоны) до использования, а отклоненный текст останавливает команду. Заголовок `docs(<unit>): ...`, создаваемый
инструментом, не проверяется по списку типов; остальные правила действуют. Изменение правил меняет проверку, Bash-защиту и
хук `commit-msg` без изменений кода (см. [Конфигурация](configuration.md)). Ограничений длины текста коммита и MR/PR нет.

## 8. Преобразование старых блоков git

Блоки `git:` прежнего жизненного цикла (тематическая ветка с веткой и worktree на каждую стадию и каждый bolt и сохраненный
идентификатор коммита для каждой интеграции) были преобразованы однократно, разовым преобразованием, выполненным для этого
репозитория. Команды преобразования нет. Любая команда, читающая блок `git:` другой схемы, отказывает (код `3`) с сообщением
`convert its git block to schema aidlc-git-state/v2`, называя файл; ничего не меняется.

Правила преобразования, если блок приходится преобразовывать вручную:

- `requirements.md` сохраняет `topic_branch` и `topic_worktree`, получает `target_branch` (прежнее значение `base_branch`) и
  `schema: aidlc-git-state/v2`; ключи веток и worktree по стадиям и записанных коммитов интеграции удаляются.
- `bolt.md` сохраняет `provider`, `branch`, `worktree` и `base_commit`, получает `schema: aidlc-git-state/v2`; ключ
  записанного коммита интеграции удаляется.
- Интеграция исторического bolt определяется по его коммиту слияния `merge(<intent-id>): integrate bolt <bolt-id>` в истории
  тематической ветки, поэтому ключ интеграции не нужен; коммиты прежнего жизненного цикла остаются действительными.
- Intents и bolts без блока `git:` остаются устаревшими: `aidlc-git status` сообщает о них как о `legacy`.
- Имена веток вида `<topic>--<stage>--...` прежних intents по-прежнему считаются допустимыми именами веток для защиты и
  хуков, но ни одна команда их не создает.
- Результат проверяется командой `aidlc-git status --intent <intent-id>`; преобразование отменяется откатом коммита, который
  его выполнил.

## 9. Связанные документы

- [Справочник команд](cli.md): каждая команда, параметр и код завершения.
- [Конфигурация](configuration.md): `memory-bank/git.yaml`.
- [Правила защиты и хуки репозитория](hooks.md): защищенные ветки, отклоненные коммиты и push, установка хуков.
- [Методология AI-DLC](../aidlc/methodology.md): фазы, bolts, типы bolt, идентификаторы.
- [Цикл проверяемой разработки](../verification/loop.md) и [Конфигурация проверки](../verification/configuration.md).
- [Параллельное выполнение bolt](../execution/guide.md): бэкенды, цикл координатора, интеграция завершенных bolt командой `aidlc-run finish`, очистка.
