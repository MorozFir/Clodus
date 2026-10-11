# bench/search

Самостоятельный бенчмарк поисковых инструментов по классам источников (web, docs, code, papers). Это отдельный Go-модуль, он не входит в бинарник `clodus`. Методика: `memory-bank/intents/researcher-agent/research/benchmark/method.md`.

## Команды

```sh
cd bench/search
go run ./cmd/bench validate                      # проверка набора вопросов
go run ./cmd/bench run -out results              # запуск всех кандидатов, ключи из окружения
go run ./cmd/bench run -fixtures testdata/fixtures -captures testdata/captures   # воспроизведение без сети
go run ./cmd/bench export -run results/<run-id>  # пакеты для оценки, промпты и рубрика
go run ./cmd/bench citations -run results/<run-id> # загрузка возвращённых URL, проверка опорных терминов
go run ./cmd/bench import -run results/<run-id>  # проверка и загрузка вердиктов, запись оценок
go run ./cmd/bench sheet -run results/<run-id>   # лист выборочной проверки (не менее 20 % на класс)
go run ./cmd/bench agree -run results/<run-id>   # согласие судьи и человека
go run ./cmd/bench summary -run results/<run-id> # сводная таблица
```

Флаги `run`: `-classes web,docs`, `-candidates tavily,exa`, `-budget <USD>`, `-captures <dir>`, `-questions <dir>`.

## Окружение

Ключи читаются только из окружения и не попадают в результаты.

- Кандидаты: `TAVILY_API_KEY`, `EXA_API_KEY`, `BRAVE_API_KEY`, `PERPLEXITY_API_KEY`, `SERPER_API_KEY`, `JINA_API_KEY`, `FIRECRAWL_API_KEY`, `GITHUB_TOKEN`; необязательные: `CONTEXT7_API_KEY`, `OPENALEX_API_KEY`, `SEMANTIC_SCHOLAR_API_KEY`, `SEARXNG_URL`.
- Для оценки ключи моделей не нужны: синтез и оценка выполняются вне харнесса (см. ниже).

Кандидат без ключей записывается в `exclusions.jsonl` с указанием причины.

## Обмен для оценки

`export` пишет `<run>/judging/`: `batches/batch-NNN.jsonl` (вопрос, эталонный ответ и источники, результаты инструмента), `synthesis-prompt.md`, `judge-rubric.md`, `verdict-format.md` и `manifest.json` с хешем промптов. Вердикты, полученные вне харнесса, кладутся в `<run>/judging/verdicts/*.jsonl`, один JSON-объект на элемент (`bench-verdict/v1`: id элемента, синтезированный ответ, accuracy и freshness 0-3, обоснование, идентификаторы моделей синтеза и оценки, хеш промптов). `import` отклоняет неизвестные id, значения вне 0-3, хеш промптов, отличный от экспорта, конфликтующие дубликаты и более одной пары моделей на запуск; повторный импорт тех же файлов переписывает идентичный `scores.jsonl`. Элементы без вердикта приводят к ошибке импорта, если не указан `-partial`.

## Захваты встроенных инструментов

Результаты встроенных `WebSearch`/`WebFetch` берутся из скриптованной клиентской сессии. Один файл на вопрос: `<captures>/<builtin-websearch|builtin-webfetch>/<question-id>.json`: `{"items":[{"url","title","snippet"}],"answer":"","latency_ms":0,"cost_usd":0}`. Они помечаются `reference-only`.

## Фикстуры

`testdata/fixtures/<candidate>/` содержит записанные ответы провайдеров. Порядок поиска: `<question>.<suffix>.json`, `default.<suffix>.json`, `<question>.json`, `default.json`; suffix — имя MCP-инструмента или последний сегмент пути URL.

## Проверки

```sh
go vet ./... && golangci-lint run && go test ./...
```
