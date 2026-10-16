# Расширение

[English](../../en/research/extending.md)

## 1. Добавление провайдера

Провайдер — это адаптер порта `provider.Provider` из `internal/research/provider`:

```go
type Provider interface {
    Descriptor() Descriptor
    Search(ctx context.Context, q Query) (Response, error)
}
```

Шаги:

1. **Descriptor.** Верните уникальный `ID`, обслуживаемые `Classes` (`web`, `docs`, `code`, `paper`),
   `RequiresCredential` и `Credential` (имя секрета, читаемого из `CLODUS_<NAME>` или keychain), `Cost` (`free` или
   `per-call`) и `SupportsVersions`. Регистрация двух провайдеров с одним id — ошибка.
2. **Search.** Учитывайте контекст. Возвращайте значения `Item` с `URL`, `Title`, `Snippet`; маршрутизатор проставляет
   `Provider` и `RetrievedAt` и ограничивает список значением `Limit`. Пустой ответ означает «ничего не найдено»
   (маршрутизатор переходит дальше), ошибка означает сбой. Верните `provider.RateLimitError` с задержкой, которую
   запросил сервис, чтобы получить единственный повтор. Не включайте запрос в тексты ошибок, так как тексты ошибок
   сторонних сервисов могут его повторять.
3. **Локальность.** Если адаптер работает с настраиваемым сервисом, реализуйте `BaseURL() string`, чтобы режим
   local-only мог определить, локален ли провайдер.
4. **Регистрация.** Добавьте конструктор в fx-модуль пакета через `provider.AsProvider(...)`, как это делает модуль в
   `internal/research/providers/free`.
5. **Ограничение.** Добавьте опубликованное ограничение в таблицу `internal/research/ratelimit/defaults.go` с источником.
6. **Каталог setup.** Добавьте запись в `internal/setup/catalog.go` (классы, вид секрета, сводка бенчмарка) и
   провайдера в порядок по умолчанию его классов, чтобы `clodus setup` мог его предложить.
7. **Конфигурация.** Добавьте id в `research.providers` и в `research.order.<class>` файла `.clodus/config.yaml`.
8. **Доказательства.** Прогоните бенчмарк (ниже) с кандидатом; правило выбора требует преимущества в 10 пп над лучшим
   self-hosted кандидатом класса (или пробела в классе), чтобы обосновать новое значение по умолчанию.

Платные сервисы вне области этого релиза.

## 2. Повторный прогон бенчмарка

Стенд — отдельный модуль Go в `bench/search/` (`github.com/MorozFir/clodus/bench/search`). Набор вопросов —
`memory-bank/intents/researcher-agent/research/benchmark/questions/*.yaml` (39 вопросов), метод оценки —
`memory-bank/intents/researcher-agent/research/benchmark/method.md`.

```sh
cd bench/search
go run ./cmd/bench validate                        # проверить набор вопросов
go run ./cmd/bench run -out results                # запустить всех кандидатов, секреты из окружения
go run ./cmd/bench export -run results/<run-id>    # пакеты для оценки, подсказки и критерии
go run ./cmd/bench citations -run results/<run-id> # загрузить возвращенные URL, проверить доказательства
go run ./cmd/bench import -run results/<run-id>    # проверить и принять файлы вердиктов, записать оценки
go run ./cmd/bench sheet -run results/<run-id>     # лист ручной проверки (не менее 20 % на класс)
go run ./cmd/bench agree -run results/<run-id>     # согласие оценщика и человека, порог 80 %
go run ./cmd/bench audit -run results/<run-id>     # журнал запросов: платные вызовы и частота
go run ./cmd/bench summary -run results/<run-id>   # сводная таблица
```

Примечания:

- Кандидаты без секретов исключаются с записанной причиной. SearXNG для стенда запускается файлом compose из
  `bench/search/deploy/`.
- Точность и актуальность оцениваются фиксированной подсказкой синтеза и оценщиком вне стенда; файлы вердиктов
  принимаются командой `bench import`. Перед прогоном обновите `as_of` вопросов, зависящих от времени.
- Прогон без сети: `go run ./cmd/bench run -fixtures testdata/fixtures -captures testdata/captures`.
- Для нового решения нужен новый отчет в стиле `search-tool-decision.md`; каталог setup и порядок по умолчанию следуют
  за отчетом.

См. также `bench/search/README.md`.
