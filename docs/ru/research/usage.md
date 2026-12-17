# Использование

[English](../../en/research/usage.md)

## 1. Claude Code

После `clodus setup --clients claude` в проекте есть `.mcp.json` (сервер `clodus`) и `.claude/agents/researcher.md`.
Запустите Claude Code в проекте и обратитесь к researcher:

```text
Используй researcher: каков максимальный размер файла базы данных SQLite?
```

Неинтерактивный запуск в том виде, как его использовал сквозной прогон:

```sh
claude -p --agent researcher --mcp-config .mcp.json --strict-mcp-config \
  "Which paper introduced the Transformer architecture, who is its first author and what is its arXiv identifier?"
```

Researcher сначала ищет в проекте, затем вызывает инструмент поиска подходящего класса, открывает цитируемые страницы
через `research_fetch`, составляет отчет, проверяет его через `research_validate_report` и возвращает. Попросите
сохранить отчет, и `research_save_report` создаст `memory-bank/research/<slug>.md`.

## 2. Codex CLI

После `clodus setup --clients codex` конфигурация Codex содержит `[mcp_servers.clodus]`, а проект —
`.codex/researcher/SKILL.md`:

```sh
codex exec "Use the clodus researcher: In which file of the golang/go repository is sync.OnceValue defined?"
```

Сквозной прогон в Codex CLI ожидается (см. [Эксплуатация](operations.md#5-известные-ограничения)). Процедура — раздел 4
файла `memory-bank/intents/researcher-agent/research/e2e/scenario.md`.

## 3. Вопросы и обслуживающий их инструмент

| Вопрос | Инструмент | Примечания |
|--------|------------|------------|
| Факты из статей и веб-страниц | `research_web_search` | SearXNG; откройте страницу перед цитированием |
| Как работает библиотека | `research_docs_search` с `library` (и `version`) | Для DeepWiki укажите репозиторий как `owner/repo` |
| Где что-то определено в репозитории | `research_code_search` с `library` | Для DeepWiki укажите репозиторий как `owner/repo`; запасной вариант — поиск GitHub |
| Научная статья | `research_paper_search` | Ищите по названию или идентификатору (идентификатор arXiv, DOI) |

## 4. Прямое использование CLI

Тот же сервис доступен без клиента:

```sh
clodus research web-search "sqlite maximum database size" --limit 5
clodus research docs-search "create a server" --library modelcontextprotocol/go-sdk
clodus research code-search "sync.OnceValue" --limit 5 --json
clodus research paper-search "Attention Is All You Need"
clodus research fetch https://www.sqlite.org/limits.html --json
```

## 5. Работа с отчетом

Отчет — это JSON-объект по [схеме](tools.md#4-research_validate_report). Минимальный пример:

```json
{
  "question": "What is the maximum size of a SQLite database file?",
  "short_answer": "About 281 TB: 4294967294 pages of 65536 bytes.",
  "created": "2026-10-16T10:00:00Z",
  "findings": [
    {
      "claim": "The page count limit and the maximum page size give about 281 TB.",
      "confidence": "high",
      "citations": [
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T10:00:00Z",
          "quote": "<verbatim text from the fetched page>"
        }
      ]
    }
  ],
  "gaps": [],
  "contradictions": [],
  "providers": ["searxng"],
  "estimated_cost": {"amount": 0, "currency": "USD"}
}
```

Проверка и сохранение из оболочки:

```sh
clodus research validate report.json                          # только схема
clodus research validate report.json --verify --session SESSION  # цитаты по журналу загрузок
clodus research validate report.json --fix --session SESSION     # убрать цитаты с ошибками, пометить выводы unverified
clodus research save report.json --slug sqlite-max-size
```

`validate` завершается с кодом 1, если отчет недопустим или цитата не прошла проверку и не исправлена. С `--fix`
исправленный отчет печатается (или возвращается в `report` с `--json`).

## 6. Работа только локально

Чтобы весь поиск оставался на машине, задайте `security.local_only: true` в `.clodus/config.yaml`. Тогда вызываются
только провайдеры, считающиеся локальными (SearXNG по loopback-адресу), а `research_fetch` отклоняется. Классы web, docs
и paper при этом обслуживает один SearXNG; у класса code локального провайдера нет, и его поиск завершается ошибкой.
