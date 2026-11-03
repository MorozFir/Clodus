# Конфигурация

[English](../../en/git/configuration.md)

## 1. Назначение

Справочник перечисляет все ключи `memory-bank/git.yaml` с типом, значением по умолчанию и действием, правила проверки,
секцию `commit:`, задающую правила текста коммитов и MR/PR, и команду `config init`, записывающую файл. Команды, читающие
файл, перечислены в [Справочник команд](cli.md), жизненный цикл — в [Процесс работы с git](workflow.md).

## 2. Файл

| Файл | Владелец | Содержимое |
|------|----------|------------|
| `memory-bank/git.yaml` | проект | Конфигурация процесса работы с git, схема `aidlc-git/v1` |
| `integrations/specsmd/src/git/config/config.ts` | проект | Загрузчик, проверка и значения по умолчанию |

Файл необязателен: если его нет, каждый ключ принимает значение по умолчанию. Каждый ключ необязателен; отсутствующий ключ
принимает значение по умолчанию. Файл проверяется всякий раз, когда его читает команда, Bash-защита или хук git
репозитория. Некорректный файл приводит к завершению `aidlc-git` с кодом `7` и JSON-путем каждой ошибки (например
`commit.scope: must be one of required, optional`); в этом случае Bash-защита и хуки отклоняют проверяемую команду.
Неизвестные ключи считаются ошибками.

Файл один раз записывается командой `aidlc-git config init` (раздел 5), затем редактируется вручную. Изменение ключа
действует со следующей команды, проверки защитой или запуска хука, без изменений кода.

## 3. Ключи

### 3.1 Ключи верхнего уровня

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `schema` | строка | нет | Если задан, должен быть `aidlc-git/v1` |
| `target_branch` | строка | `dev` | Целевая ветка: ветка, в которую доставляется intent (цель MR/PR тематической ветки и `sync`), и база веток релиза. Записывается для каждого intent командой `intent start`, где ее переопределяет `--target`, а для темы `hotfix` используется `main`. `intent start` отказывает, если цель равна тематической ветке. `base_branch` читается как псевдоним; если заданы оба ключа, они должны совпадать |
| `protected_branches` | список строк | `[main, dev]` | Ветки, принимающие изменения только через MR/PR; защита и хуки отклоняют в них коммиты, слияния (кроме `--ff-only` из удаленного репозитория), rebase, reset и push |
| `remote` | строка | `origin` | Удаленный репозиторий для `fetch`, `publish` и базовых ссылок `<remote>/<branch>` |
| `worktree_provider` | `orca` или `git` | `orca` | Провайдер worktree; `orca` переходит на `git`, если среда недоступна (см. [Процесс работы с git](workflow.md), раздел 4) |
| `worktree_root` | строка или `null` | `null` | Каталог worktree провайдера git; `null` — родительский каталог текущего рабочего дерева; относительное значение разрешается от корня репозитория и должно оставаться внутри родительского каталога репозитория |
| `bolt_branches` | `when-isolated` или `always` | `when-isolated` | `when-isolated`: bolt получает ветку `bolt/<bolt-id>` и worktree только с `bolt start --isolated`, иначе это session bolt в тематической ветке; `always`: каждый bolt изолирован |
| `bolt_integration` | `local-merge` или `pr` | `local-merge` | Как завершенный изолированный bolt попадает в тематическую ветку: локальное слияние `--no-ff` или текст MR/PR, который печатает `integrate` |
| `merge_strategy` | `no-ff` | `no-ff` | Стратегия слияния; поддерживается только `no-ff` |
| `pr_tool` | строка | `gh` | Команда, открывающая MR/PR в `publish --confirm`: простое имя команды или абсолютный путь; форма вызова `pr create --base --head --title --body`, а `glab` получает `mr create --target-branch --source-branch --title --description` |
| `name_max_length` | положительное целое | `120` | Максимальная длина имен веток; более длинные имена отклоняются с указанием идентификатора для сокращения, но не обрезаются |
| `commit` | отображение | см. 3.2 | Правила текста коммитов и MR/PR |
| `merge_request` | отображение | см. 3.4 | Ограничения размера генерируемого текста MR/PR |

Имена веток (`target_branch`, `base_branch`, `protected_branches`, `remote`) должны соответствовать `^[A-Za-z0-9][A-Za-z0-9._/-]*$`.

### 3.2 commit

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `convention` | `conventional-commits` | `conventional-commits` | Форма заголовка `<type>(<scope>): <summary>` |
| `types` | непустой список слов | `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`, `merge` | Допустимые типы коммитов; слово из букв, цифр и `-`, начинающееся с буквы |
| `scope` | `required` или `optional` | `required` | Нужен ли scope в заголовке |
| `body_required` | boolean | `false` | Нужно ли тело коммита |
| `forbidden_patterns` | список регулярных выражений | `Co-[Aa]uthored-[Bb]y:`, `[Gg]enerated (with\|by)` | Регулярные выражения JavaScript, применяемые с учетом регистра построчно ко всему сообщению; `intent finish` также ищет их в добавленных строках diff |
| `language` | `en`, `ru` или `any` | `en` | Язык текстов коммитов и MR/PR; направляет авторов и не проверяется |
| `style` | строка | сухой технический текст (правила коммитов и MR/PR проекта) | Свободный текст со стилем письма; направляет авторов и не проверяется |

Ограничений длины текста коммита нет; длина генерируемого текста MR/PR ограничена секцией `merge_request` (3.4). Два шаблона по умолчанию отклоняют подписи авторства; проект добавляет свои
шаблоны в список (заданный ключ заменяет весь список, поэтому нужные шаблоны по умолчанию следует сохранить). Заголовок,
являющийся стандартным сообщением слияния git, отклоняется; используйте `merge(<scope>): <summary>`.

Одни и те же правила `commit:` применяются в четырех местах: шаблоны `aidlc-git` (отклоненный текст останавливает команду),
Bash-защита (встроенные сообщения `-m` и `-F` команды `git commit`), хук репозитория `commit-msg` и проверка diff в
`intent finish`.

### 3.3 Пример

Файл, записанный `config init` без параметров, имеет такой вид (сокращенно):

```yaml
schema: aidlc-git/v1
target_branch: dev
protected_branches: [main, dev]
remote: origin
worktree_provider: orca
worktree_root: null
bolt_branches: when-isolated
bolt_integration: local-merge
merge_strategy: no-ff
pr_tool: gh
name_max_length: 120
commit:
  convention: conventional-commits
  types: [feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert, merge]
  scope: required
  body_required: false
  forbidden_patterns:
    - 'Co-[Aa]uthored-[Bb]y:'
    - '[Gg]enerated (with|by)'
  language: en
  style: |
    Text is dry, strict and purely technical. ...
```

### 3.4 merge_request

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `body_max_length` | положительное целое | `65536` | Наибольшая длина в символах генерируемого текста MR/PR; предел тела pull request на GitHub — 65536 |
| `module_files_threshold` | положительное целое | `20` | Модуль с большим числом изменённых файлов при сокращении текста перечисляется счётчиками |

Неизвестные ключи и значения, не являющиеся положительными целыми, отклоняются с указанием пути JSON. Секция описана в
схеме JSON конфигурации и задана в проектном `memory-bank/git.yaml`. Порядок сокращения текста описан в
[Справочнике команд](cli.md), раздел 3.9.

## 4. Проверка

- Документ должен быть отображением; неизвестные ключи верхнего уровня и в `commit:` — ошибки.
- Ключи-перечисления принимают только перечисленные значения; `name_max_length` — положительное целое; `body_required` —
  boolean.
- Каждая запись `forbidden_patterns` должна компилироваться как регулярное выражение JavaScript; записи `types` должны быть
  словами.
- `worktree_root`, разрешающийся за пределы родительского каталога репозитория (после разрешения символических ссылок), —
  ошибка.
- Все ошибки сообщаются сразу, каждая со своим путем.

## 5. config init

```sh
aidlc-git config init
aidlc-git config init --commit-type feat --commit-type fix --commit-type docs --commit-type chore --commit-type merge \
  --scope optional --body-required --forbidden-pattern '\bTODO\b' --language en
```

| Параметр | Повторяемый | По умолчанию | Ключ |
|----------|-------------|--------------|------|
| `--commit-type <type>` | да | `types` по умолчанию | `commit.types` |
| `--scope required\|optional` | нет | `required` | `commit.scope` |
| `--body-required` | нет | выключен | `commit.body_required` |
| `--forbidden-pattern <regex>` | да | два шаблона по умолчанию | `commit.forbidden_patterns` |
| `--language en\|ru\|any` | нет | `en` | `commit.language` |
| `--style <text>` | нет | текст стиля по умолчанию | `commit.style` |

`config init` записывает полный файл со значениями по умолчанию для остальных ключей, над каждой секцией — одна английская и
одна русская строка комментария. Команда проверяет текст до публикации и никогда не заменяет существующий файл: если
`memory-bank/git.yaml` существует, она завершается с кодом `3` без изменений. Навык AI-DLC `master/project-init` спрашивает
эти правила, показывая значения по умолчанию, и вызывает `config init`.

## 6. Связанные файлы

- `memory-bank/verification.yaml`: конфигурация цикла проверяемой разработки, см.
  [Конфигурация проверки](../verification/configuration.md).
- `integrations/specsmd/githooks/`: хуки репозитория, читающие `commit:` и `protected_branches`, см.
  [Правила защиты и хуки репозитория](hooks.md).
