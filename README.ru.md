# Clodus

[English](README.md)

## Назначение

Clodus — набор инструментов для корпоративной разработки программного обеспечения на основе методологии AI-DLC из
specs.md. Его область охватывает обогащение контекста, генерацию с дополнением извлеченными данными (RAG),
долговременную память, wiki проекта, генерацию документации и специализированные роли для проверки, документирования и
аналитики.

Сейчас репозиторий содержит:

- Процесс AI-DLC из specs.md, подключенный как закрепленная копия upstream с записанным набором патчей,
  материализованный в `.specsmd/aidlc/` и проверяемый командой `aidlc-sync`.
- Цикл проверяемой разработки: тип bolt `tdd-verified-construction-bolt` с этапами «тесты вперед», детерминированными
  красным и зеленым шлюзами под общей блокировкой запусков тестов, блокировкой тестов, тремя параллельными ролями
  верификаторов, проходом опровержения, журналом замечаний, единственным раундом проверки в конце bolt и не более чем
  одним проходом исправления; им управляет команда `aidlc-gate`, а защищает команда `aidlc-hook`.
- Выбор моделей: модель и уровень усилия для каждой встроенной стадии AI-DLC и каждой роли проверки, вычисляемые по
  абстрактным уровням, уровню сложности bolt и трем слоям конфигурации (встроенный каталог, правила проекта,
  персональные настройки), с делегированием стадий рабочим процессам Orca или нативным делегированным запускам клиента
  и записями запусков для отчета о стоимости; им управляет команда `aidlc-models`.
- Состояние проекта по методологии в `memory-bank/` (intents, units, stories, bolts, стандарты).
- Researcher: исследование с цитатами по бесплатным источникам, доступное как MCP-инструменты и CLI-команды бинарного
  файла `clodus` (см. [Researcher](#researcher)).

## Структура репозитория

| Путь | Содержимое |
|------|------------|
| `.specsmd/aidlc/` | Материализованный процесс AI-DLC (никогда не правится на месте), overlay типа bolt проекта и встроенный каталог моделей `model-catalog.yaml` |
| `third_party/specsmd/` | Нетронутая копия upstream, манифест `UPSTREAM.yaml` и записанные патчи |
| `integrations/specsmd/` | Пакет TypeScript с командами `aidlc-sync`, `aidlc-gate`, `aidlc-hook`, `aidlc-git` и `aidlc-models` |
| `.claude/` | Файлы определений ролей, общие файлы знаний и подключение хуков цикла проверяемой разработки |
| `memory-bank/` | Состояние проекта по методологии, `memory-bank/verification.yaml` и правила моделей `memory-bank/model-selection.yaml` (персональные настройки в игнорируемом git файле `memory-bank/model-selection.local.yaml`) |
| `cmd/clodus/`, `internal/` | Бинарный файл `clodus`: шлюз исследований, установщик, отображение определений |
| `agents/researcher/` | Каноническое определение researcher |
| `deploy/`, `scripts/install.sh` | Файл compose для self-hosted SearXNG и скрипт установки |
| `docs/en/`, `docs/ru/` | Документация на английском и русском с одинаковым содержанием |

## Установка

Требования: `curl` и `sh`; docker только для `--searxng`.

```sh
curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh
```

Запускайте ее внутри репозитория проекта. `scripts/bootstrap.sh` ставит недостающее (git, Node.js, Go), клонирует
репозиторий в `~/.local/share/clodus/src`, собирает его и запускает `clodus install --from-source --yes` в текущем
каталоге; опции после `sh -s --` передаются в `clodus install`. Команды установщика затем доступны как
`clodus-installer` (`clodus-installer doctor`). После публикации пакета в npm та же установка выполняется командой
`npx clodus install`.

Команда устанавливает на машину инструменты `aidlc-*`, бинарный файл `clodus` и регистрации MCP (системный уровень), а
затем записывает файлы инструментария в текущий git-репозиторий (проектный уровень). Проверка, обновление и удаление:
`clodus doctor`, `clodus upgrade` и `clodus uninstall`. При первом запуске команды `/specsmd-master-agent`
настраиваются проект и личные настройки; клон инициализированного проекта получает только личные вопросы.

Руководства: [Установка](docs/ru/install/README.md), [Настройки и первый запуск](docs/ru/install/settings.md),
[Doctor](docs/ru/install/doctor.md).

## Быстрый старт

Требования: Node.js `>=20.19`, git `>=2.40`.

1. Установить зависимости и собрать команды (корневой скрипт `prepare` собирает `integrations/specsmd/dist/`):

```sh
npm ci
```

2. Проверить, что материализованный процесс равен закрепленной копии upstream с записанными патчами, и запустить
   проверки:

```sh
integrations/specsmd/bin/aidlc-sync verify
npm run check
```

3. Запустить проверяемый bolt. Bolt, спланированный для unit, который производит исходный код, содержит
   `type: tdd-verified-construction-bolt` в `bolt.md` (или наследует его из `default_bolt_type` в `unit-brief.md`);
   запустите его и следуйте этапам и контрольным точкам:

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking
```

```sh
integrations/specsmd/bin/aidlc-gate status --bolt indexer-core-chunking --json
```

## Researcher

Researcher отвечает на исследовательский вопрос выводами с цитатами. Сначала он ищет в рабочем каталоге и обращается к
вебу, документации библиотек, хостингу кода и научным статьям только для того, на что репозиторий не отвечает. Каждая
цитата проверяется по загруженным страницам или прочитанным файлам. Используются только бесплатные источники:
self-hosted SearXNG (по умолчанию только локально), arXiv, DeepWiki, бесплатный тариф Context7 и поиск GitHub с
необязательным токеном. Researcher доступен как MCP-инструменты `research_*` и CLI-команды `clodus research ...` и
регистрируется в Claude Code и Codex CLI.

`npx clodus install` устанавливает бинарный файл `clodus` и регистрирует клиентов (см. [Установка](#установка)).
Скрипт ниже - автономная альтернатива (нужен Go; `--from-release` скачивает проверенный архив релиза):

```sh
scripts/install.sh --clients claude --searxng managed --providers arxiv,deepwiki,context7,github-search --yes
clodus setup --check
```

Без аргументов скрипт задает вопросы в диалоге. Известное ограничение: вопросы о статьях, на которые поиск не отвечает,
отмечаются как `unknown`; сквозной прогон в Codex CLI ожидается.

Документация: [Researcher](docs/ru/research/README.md), [Архитектура](docs/ru/research/architecture.md),
[Установка](docs/ru/research/installation.md), [Инструменты и команды](docs/ru/research/tools.md),
[Конфигурация](docs/ru/research/configuration.md), [Использование](docs/ru/research/usage.md),
[Эксплуатация](docs/ru/research/operations.md), [Расширение](docs/ru/research/extending.md).

## Документация

Установка:

- [Установка](docs/ru/install/README.md): требования, уровни `clodus install`, опции, коды выхода, обновление,
  удаление, ограничения.
- [Настройки и первый запуск](docs/ru/install/settings.md): настройки проекта и личные, таблица ключей, первый запуск.
- [Doctor](docs/ru/install/doctor.md): проверки, `--fix`, коды выхода.

База AI-DLC:

- [Методология AI-DLC](docs/ru/aidlc/methodology.md): фазы, memory bank, intents, units, stories, bolts, типы bolt,
  контрольные точки, скрипты, символьные идентификаторы, именование веток.
- [Вендоринг и обновление](docs/ru/aidlc/vendoring.md): закрепленная копия upstream, набор патчей, команды
  `aidlc-sync`, процедура обновления.

Процесс работы с git:

- [Процесс работы с git](docs/ru/git/workflow.md): жизненный цикл intent, идентификаторы и имена веток, провайдеры worktree,
  интеграция, синхронизация, преобразование старых блоков git, релиз, hotfix, публикация.
- [Справочник команд](docs/ru/git/cli.md): команды `aidlc-git`, параметры и коды завершения.
- [Конфигурация](docs/ru/git/configuration.md): `memory-bank/git.yaml`, правила коммитов, `config init`.
- [Правила защиты и хуки репозитория](docs/ru/git/hooks.md): Bash-защита, хуки git, установка, диагностика, конфликты.

Цикл проверяемой разработки:

- [Цикл проверяемой разработки](docs/ru/verification/loop.md): этапы, фазы цикла, шлюзы, блокировка тестов, журнал
  замечаний, завершение, контрольные точки, эскалация, сквозной пример.
- [Роли верификаторов и исполнителей](docs/ru/verification/roles.md): ответственность, входы, выходы, ограничения
  инструментов, форматы вывода, калибровка.
- [Справочник по конфигурации](docs/ru/verification/configuration.md): `memory-bank/verification.yaml`,
  переопределения bolt, команды и коды завершения `aidlc-gate`, хуки, диагностика.

Researcher:

- [Researcher](docs/ru/research/README.md): назначение, страницы, быстрый старт, сводка отчета о выборе.

Выбор моделей:

- [Выбор моделей](docs/ru/model-selection/guide.md): уровни, усилие, профили клиентов, каталог стадий, слои и приоритет,
  ограничения, недоступные модели, рубрика сложности, обнаружение моделей, делегирование с Orca и без него, записи
  запусков, диагностика.
- [Справочник по конфигурации](docs/ru/model-selection/configuration.md): каждый ключ каталога, правил проекта и
  персональных настроек, файлы bolt, команды и коды завершения `aidlc-models`, хуки.
- [Измерение стоимости и качества](docs/ru/model-selection/measurement.md): эталонные bolt, назначения «все `deep`» и
  по умолчанию, подготовка worktree, отчет, пороги.
- [Маршрутизация на бесплатные модели](docs/ru/model-selection/free-routing.md): ключи конфигурации, правило
  маршрутизации, исключенные стадии, фолбэк, пауза, поля отчета, обнаружение, обработка данных.

Параллельное выполнение:

- [Параллельное выполнение bolt](docs/ru/execution/guide.md): бэкенды `orca`, `subagent`, `session`, порядок выбора, цикл
  координатора, порядок завершения и `finish`, статус запуска после интеграции, именованные причины отказов, ограничения,
  профиль разрешений, возобновление.
- [Человеческий интерфейс и уровни автономности](docs/ru/execution/human-interface.md): вопросы в терминале координатора,
  доставка ответов, журнал событий, уровни `supervised`, `assisted`, `autonomous` и где уровень запрашивается, запись
  решения, защита рабочих.
- [Конфигурация выполнения](docs/ru/execution/configuration.md): `memory-bank/execution.yaml`,
  `memory-bank/autonomy.yaml`, ключи intent и персональные ключи, параметры и коды завершения `aidlc-run`.
- [Метрики процесса](docs/ru/metrics/guide.md): `aidlc-metrics intent`, `range`, `report`, список метрик, задержка
  вопросов, базовый отчет.

Защитные механизмы:

- [Защитные механизмы harness](docs/ru/guards.md): указатель механизмов, `make audit`, закрепленный образ, проверка зависимостей, принятые ограничения.
- [Видимость стоимости](docs/ru/cost-visibility.md): предупреждение о стоимости bolt, учет кэша.
- [Привязка одобрения](docs/ru/approval-binding.md): одобрения и ответы, привязанные к SHA-256 проверенного файла.

## Процесс работы с git

Любая операция git в жизненном цикле AI-DLC выполняется командой `aidlc-git` и остается в рамках правил Gitflow проекта:
`main` и `dev` изменяются только через MR/PR, а тематическая ветка `<type>/<name>` содержит один intent. Тематическая ветка —
это ветка, выбранная в терминале разработчика (`aidlc-git intent start` принимает ее или создает от защищенной ветки); она
доставляется в целевую ветку (`target_branch`, по умолчанию `dev`). Inception, operations и session bolts коммитятся в
тематической ветке; изолированный bolt работает в `bolt/<bolt-id>` в своем worktree и возвращается одним коммитом слияния
`--no-ff` с трейлерами `Bolt:` и `Intent:`. `aidlc-git sync` сливает целевую ветку в тематическую, пока цикл проверки
intent не активен. Push, создание MR/PR и слияние в целевую ветку выполняет разработчик командами
`aidlc-git publish --confirm` и `aidlc-git pr merge --confirm`, либо основная сессия намерения на уровне `autonomous`
при допустимой целевой ветке; release, hotfix и цели в `main` остаются только за человеком. `pr merge` проверяет
коммит вершины, успешный локальный результат набора проверок, возможность слияния и CI-гейт
(`merge_request.require_ci`, `merge_request.ci_wait_ms`). Текст MR/PR, записываемый `aidlc-git intent finish`,
укладывается в `merge_request.body_max_length` (по умолчанию 65536 символов) за счёт сокращения списков файлов.

Формат идентификаторов: идентификатор intent — `<intent-slug>-<hash>` с 8 строчными hex-символами (`rag-indexing-87d7fac1`),
идентификатор bolt — `<unit-slug>-<bolt-slug>-<intent-hash>`, units и stories — обычные slug. Ветка bolt называется
`bolt/<bolt-id>`.

Worktree создаются через Orca, когда его среда доступна (после создания ветка переименовывается в требуемое имя), и через
`git worktree add` в остальных случаях. Хуки git репозитория, применяющие те же правила, устанавливаются явно командой
`aidlc-git hooks install`.

```sh
integrations/specsmd/bin/aidlc-git id new --kind intent --slug rag-indexing
integrations/specsmd/bin/aidlc-git intent start --intent rag-indexing-87d7fac1 --type feature --name rag-indexer
integrations/specsmd/bin/aidlc-git bolt start indexer-core-chunking-87d7fac1 --isolated
integrations/specsmd/bin/aidlc-git status --intent rag-indexing-87d7fac1
```

Руководства: [Процесс работы с git](docs/ru/git/workflow.md), [Справочник команд](docs/ru/git/cli.md),
[Конфигурация](docs/ru/git/configuration.md), [Правила защиты и хуки репозитория](docs/ru/git/hooks.md). Преобразование старых блоков git:
[Процесс работы с git](docs/ru/git/workflow.md), раздел 8.

## Выбор моделей

Каждая встроенная стадия AI-DLC и каждая роль проверки получают уровень (`fast`, `standard`, `deep`) и уровень усилия
(`low`, `medium`, `high`, `max`) из встроенного каталога, которые переопределяются правилами проекта
`memory-bank/model-selection.yaml` и персональными настройками `memory-bank/model-selection.local.yaml` (игнорируется
git); проект может задать ограничения, которые персональные настройки не обходят. Уровень большинства стадий разработки
следует уровню сложности bolt, который рубрика вычисляет при планировании bolt. Конкретные модели не входят в
инструментарий: они обнаруживаются для каждого клиента при инициализации AI-DLC. Разработчик отмечает модели, которые
ему недоступны, и разрешение переходит на другой уровень или явно отказывает.

При старте bolt назначение замораживается; каждая делегированная стадия выполняется в рабочем процессе Orca, когда Orca
доступен, и как нативный делегированный запуск клиента в остальных случаях, а интерактивные стадии остаются в основной
сессии. Каждое делегирование записывается вместе с расходом для отчета о стоимости и качестве.

```sh
integrations/specsmd/bin/aidlc-models discover --client claude-code --candidates candidates-claude-code.yaml
integrations/specsmd/bin/aidlc-models doctor
integrations/specsmd/bin/aidlc-models resolve --stage verify.implementer --bolt indexer-core-chunking-87d7fac1
```

Руководства: [Выбор моделей](docs/ru/model-selection/guide.md),
[Справочник по конфигурации](docs/ru/model-selection/configuration.md),
[Измерение стоимости и качества](docs/ru/model-selection/measurement.md).

## Участие в разработке

- Git workflow: Gitflow с тематическими ветками от `dev` и ветками `bolt/<bolt-id>` для изолированных bolts, как описано в
  [Процесс работы с git](docs/ru/git/workflow.md) и [Методология AI-DLC](docs/ru/aidlc/methodology.md).
- Коммиты следуют Conventional Commits на английском языке.
- Документация двуязычная: у каждой страницы в `docs/en/` есть страница с тем же именем и содержанием в `docs/ru/`.
- Комментарии в коде двуязычные: сначала строка на английском, затем на русском.
