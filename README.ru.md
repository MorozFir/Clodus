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
  красным и зеленым шлюзами, блокировкой тестов, тремя параллельными ролями верификаторов, проходом опровержения,
  журналом замечаний и ограниченными раундами исправления; им управляет команда `aidlc-gate`, а защищает команда
  `aidlc-hook`.
- Состояние проекта по методологии в `memory-bank/` (intents, units, stories, bolts, стандарты).

## Структура репозитория

| Путь | Содержимое |
|------|------------|
| `.specsmd/aidlc/` | Материализованный процесс AI-DLC (никогда не правится на месте) и overlay типа bolt проекта |
| `vendor/specsmd/` | Нетронутая копия upstream, манифест `UPSTREAM.yaml` и записанные патчи |
| `integrations/specsmd/` | Пакет TypeScript с командами `aidlc-sync`, `aidlc-gate`, `aidlc-hook` и `aidlc-git` |
| `.claude/` | Файлы определений ролей, общие файлы знаний и подключение хуков цикла проверяемой разработки |
| `memory-bank/` | Состояние проекта по методологии и `memory-bank/verification.yaml` |
| `docs/en/`, `docs/ru/` | Документация на английском и русском с одинаковым содержанием |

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
   запустите его в рабочей ветке и следуйте этапам и контрольным точкам:

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking
```

```sh
integrations/specsmd/bin/aidlc-gate status --bolt indexer-core-chunking --json
```

## Документация

База AI-DLC:

- [Методология AI-DLC](docs/ru/aidlc/methodology.md): фазы, memory bank, intents, units, stories, bolts, типы bolt,
  контрольные точки, скрипты, символьные идентификаторы, именование веток.
- [Вендоринг и обновление](docs/ru/aidlc/vendoring.md): закрепленная копия upstream, набор патчей, команды
  `aidlc-sync`, процедура обновления.

Процесс работы с git:

- [Процесс работы с git](docs/ru/git/workflow.md): жизненный цикл intent, идентификаторы и имена веток, провайдеры worktree,
  интеграция, релиз, hotfix, публикация.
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

## Процесс работы с git

Любая операция git в жизненном цикле AI-DLC выполняется командой `aidlc-git` и остается в рамках правил Gitflow проекта:
`main` и `dev` изменяются только через MR/PR, тематические ветки `<type>/<name>` начинаются от `dev`, каждая стадия и каждый
bolt работают в своей ветке и своем worktree. Push и создание MR/PR выполняются только командой
`aidlc-git publish --confirm`.

Формат идентификаторов: идентификатор intent — `<intent-slug>-<hash>` с 8 строчными hex-символами (`rag-indexing-87d7fac1`),
идентификатор bolt — `<unit-slug>-<bolt-slug>-<intent-hash>`, units и stories — обычные slug. Рабочие ветки называются
`<topic>--<stage>[--<bolt-segment>]--<intent-id>`; хеш встречается один раз, в конце.

Worktree создаются через Orca, когда его среда доступна (после создания ветка переименовывается в требуемое имя), и через
`git worktree add` в остальных случаях. Хуки git репозитория, применяющие те же правила, устанавливаются явно командой
`aidlc-git hooks install`.

```sh
integrations/specsmd/bin/aidlc-git id new --kind intent --slug rag-indexing
integrations/specsmd/bin/aidlc-git topic start --type feature --name rag-indexer --intent rag-indexing-87d7fac1
integrations/specsmd/bin/aidlc-git status --intent rag-indexing-87d7fac1
```

Руководства: [Процесс работы с git](docs/ru/git/workflow.md), [Справочник команд](docs/ru/git/cli.md),
[Конфигурация](docs/ru/git/configuration.md), [Правила защиты и хуки репозитория](docs/ru/git/hooks.md).

## Участие в разработке

- Git workflow: Gitflow с тематическими ветками от `dev` и рабочими ветками по этапам AI-DLC, как описано в
  [Процесс работы с git](docs/ru/git/workflow.md) и [Методология AI-DLC](docs/ru/aidlc/methodology.md).
- Коммиты следуют Conventional Commits на английском языке.
- Документация двуязычная: у каждой страницы в `docs/en/` есть страница с тем же именем и содержанием в `docs/ru/`.
- Комментарии в коде двуязычные: сначала строка на английском, затем на русском.
