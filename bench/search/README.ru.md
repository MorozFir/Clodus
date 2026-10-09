# bench/search

Самостоятельный бенчмарк поисковых инструментов по классам источников (web, docs, code, papers). Это отдельный Go-модуль, он не входит в бинарник `clodus`. Методика: `memory-bank/intents/researcher-agent/research/benchmark/method.md`.

## Команды

```sh
cd bench/search
go run ./cmd/bench validate                      # проверка набора вопросов
go run ./cmd/bench run -out results              # запуск всех кандидатов, ключи из окружения
go run ./cmd/bench run -fixtures testdata/fixtures -captures testdata/captures   # воспроизведение без сети
go run ./cmd/bench score -run results/<run-id>   # синтез ответа, оценка, проверка цитат
go run ./cmd/bench sheet -run results/<run-id>   # лист выборочной проверки (не менее 20 % на класс)
go run ./cmd/bench agree -run results/<run-id>   # согласие судьи и человека
go run ./cmd/bench summary -run results/<run-id> # сводная таблица
```

Флаги `run`: `-classes web,docs`, `-candidates tavily,exa`, `-budget <USD>`, `-captures <dir>`, `-questions <dir>`.

## Окружение

Ключи читаются только из окружения и не попадают в результаты.

- Кандидаты: `TAVILY_API_KEY`, `EXA_API_KEY`, `BRAVE_API_KEY`, `PERPLEXITY_API_KEY`, `SERPER_API_KEY`, `JINA_API_KEY`, `FIRECRAWL_API_KEY`, `GITHUB_TOKEN`; необязательные: `CONTEXT7_API_KEY`, `OPENALEX_API_KEY`, `SEMANTIC_SCHOLAR_API_KEY`, `SEARXNG_URL`.
- Оценка (OpenAI-совместимый chat-эндпойнт): `JUDGE_BASE_URL`, `JUDGE_API_KEY`, `JUDGE_MODEL`.

Кандидат без ключей записывается в `exclusions.jsonl` с указанием причины.

## Захваты встроенных инструментов

Результаты встроенных `WebSearch`/`WebFetch` берутся из скриптованной клиентской сессии. Один файл на вопрос: `<captures>/<builtin-websearch|builtin-webfetch>/<question-id>.json`: `{"items":[{"url","title","snippet"}],"answer":"","latency_ms":0,"cost_usd":0}`. Они помечаются `reference-only`.

## Фикстуры

`testdata/fixtures/<candidate>/` содержит записанные ответы провайдеров. Порядок поиска: `<question>.<suffix>.json`, `default.<suffix>.json`, `<question>.json`, `default.json`; suffix — имя MCP-инструмента или последний сегмент пути URL.

## Проверки

```sh
go vet ./... && golangci-lint run && go test ./...
```
