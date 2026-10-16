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
- Researcher: исследование с цитатами по бесплатным источникам, доступное как MCP-инструменты и CLI-команды бинарного
  файла `clodus` (см. [Researcher](#researcher)).

## Структура репозитория

| Путь | Содержимое |
|------|------------|
| `.specsmd/aidlc/` | Материализованный процесс AI-DLC (никогда не правится на месте) и overlay типа bolt проекта |
| `third_party/specsmd/` | Нетронутая копия upstream, манифест `UPSTREAM.yaml` и записанные патчи |
| `integrations/specsmd/` | Пакет TypeScript с командами `aidlc-sync`, `aidlc-gate` и `aidlc-hook` |
| `.claude/` | Файлы определений ролей, общие файлы знаний и подключение хуков цикла проверяемой разработки |
| `memory-bank/` | Состояние проекта по методологии и `memory-bank/verification.yaml` |
| `cmd/clodus/`, `internal/` | Бинарный файл `clodus`: шлюз исследований, установщик, отображение определений |
| `agents/researcher/` | Каноническое определение researcher |
| `deploy/`, `scripts/install.sh` | Файл compose для self-hosted SearXNG и скрипт установки |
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

## Researcher

Researcher отвечает на исследовательский вопрос выводами с цитатами. Сначала он ищет в рабочем каталоге и обращается к
вебу, документации библиотек, хостингу кода и научным статьям только для того, на что репозиторий не отвечает. Каждая
цитата проверяется по загруженным страницам или прочитанным файлам. Используются только бесплатные источники:
self-hosted SearXNG (по умолчанию только локально), arXiv, DeepWiki, бесплатный тариф Context7 и поиск GitHub с
необязательным токеном. Researcher доступен как MCP-инструменты `research_*` и CLI-команды `clodus research ...` и
регистрируется в Claude Code и Codex CLI.

Установка (нужен Go; `--from-release` скачивает проверенный архив релиза) и регистрация клиентов:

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

База AI-DLC:

- [Методология AI-DLC](docs/ru/aidlc/methodology.md): фазы, memory bank, intents, units, stories, bolts, типы bolt,
  контрольные точки, скрипты, символьные идентификаторы, именование веток.
- [Вендоринг и обновление](docs/ru/aidlc/vendoring.md): закрепленная копия upstream, набор патчей, команды
  `aidlc-sync`, процедура обновления.

Цикл проверяемой разработки:

- [Цикл проверяемой разработки](docs/ru/verification/loop.md): этапы, фазы цикла, шлюзы, блокировка тестов, журнал
  замечаний, завершение, контрольные точки, эскалация, сквозной пример.
- [Роли верификаторов и исполнителей](docs/ru/verification/roles.md): ответственность, входы, выходы, ограничения
  инструментов, форматы вывода, калибровка.
- [Справочник по конфигурации](docs/ru/verification/configuration.md): `memory-bank/verification.yaml`,
  переопределения bolt, команды и коды завершения `aidlc-gate`, хуки, диагностика.

Researcher:

- [Researcher](docs/ru/research/README.md): назначение, страницы, быстрый старт, сводка отчета о выборе.

## Участие в разработке

- Git workflow: Gitflow с тематическими ветками от `dev` и рабочими ветками по этапам AI-DLC, как описано в
  [Методология AI-DLC](docs/ru/aidlc/methodology.md).
- Коммиты следуют Conventional Commits на английском языке.
- Документация двуязычная: у каждой страницы в `docs/en/` есть страница с тем же именем и содержанием в `docs/ru/`.
- Комментарии в коде двуязычные: сначала строка на английском, затем на русском.
