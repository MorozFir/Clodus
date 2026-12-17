# Справочник по конфигурации

[English](../../en/verification/configuration.md)

## 1. Назначение

Справочник перечисляет все, что настраивает или приводит в движение цикл проверяемой разработки: каждый ключ
`memory-bank/verification.yaml` со значением по умолчанию, переопределения для отдельного bolt в `bolt.md`, каждую
команду `aidlc-gate` с параметрами и кодами завершения, подключение и правила хуков, а также диагностику сообщений
об отказе, поведения fail-closed и отсутствующей сборки. Сам цикл описан в [Цикл проверяемой разработки](loop.md),
роли — в [Роли верификаторов и исполнителей](roles.md).

## 2. Файлы

| Файл | Владелец | Содержимое |
|------|----------|------------|
| `memory-bank/verification.yaml` | проект | Конфигурация проверки, схема `aidlc-verification/v1` |
| `bolt.md`, ключ `verification:` | bolt | Необязательные переопределения для bolt, объединяются при `aidlc-gate init` |
| `memory-bank/bolts/<bolt-id>/verification/state.json` | `aidlc-gate` | Состояние цикла со снимком итоговой конфигурации |
| `.claude/settings.json` | проект | Подключение хуков `aidlc-hook` |
| `integrations/specsmd/bin/aidlc-gate`, `integrations/specsmd/bin/aidlc-hook` | проект | Launcher-скрипты POSIX `sh`; они запускают `integrations/specsmd/dist/bin/*.js` |
| `integrations/specsmd/src/schema/verification-config.schema.json` | проект | JSON Schema файла конфигурации |

Конфигурация проверяется при запуске `aidlc-gate init`; невалидный файл, неизвестный профиль или отсутствующая
команда инструмента завершаются с кодом `5`.

## 3. memory-bank/verification.yaml

### 3.1 Ключи верхнего уровня

| Ключ | Тип | По умолчанию | Действие |
|------|-----|--------------|----------|
| `schema` | строка | обязателен | Должен быть `aidlc-verification/v1` |
| `default_profile` | строка | нет | Профиль, используемый, когда не обнаружен ни один профиль или обнаружено несколько; должен быть ключом `profiles` |
| `profiles` | отображение | обязателен | Именованные профили (раздел 3.2); в этом проекте определены `ts` и `go` |
| `thresholds` | отображение | см. 3.4 | Пороги покрытия и стабильности зеленого шлюза |
| `mutation` | отображение | `mode: advisory` | Шаг мутационного тестирования зеленого шлюза |
| `loop` | отображение | см. 3.4 | Лимиты попыток, раундов и параллельности |
| `blocking` | отображение | см. 3.4 | Какие подтвержденные замечания блокирующие по серьезности и уверенности |
| `checkpoints` | отображение | `implement: auto` | Утверждает ли человек после первого зеленого шлюза |
| `exclusions` | список | `[]` | Жесткие исключения, применяемые `aidlc-gate ingest` |
| `timeouts` | отображение | `command_ms: 120000` | Таймаут командных шагов шлюзов; читается при каждом запуске, см. 3.7 |

Выбор профиля при `init`: `profile` из переопределения bolt, если задан; иначе единственный профиль, все файлы `detect`
которого существуют; иначе `default_profile`; иначе код завершения `5` с сообщением
`no profile detected and no default_profile is set; set default_profile in memory-bank/verification.yaml`. В этом
репозитории обнаруживаются оба профиля: `ts` по `integrations/specsmd/package.json` и `go` по корневому `go.mod`.
Поскольку подходит более одного профиля, применяется `default_profile: ts`, если bolt явно не выбрал профиль.

### 3.2 Ключи профиля

| Ключ | Обязателен | По умолчанию | Содержимое |
|------|------------|--------------|------------|
| `detect` | нет | `[]` | Файлы, наличие которых выбирает профиль |
| `production_globs` | да | нет | Production-код; пишется только в `implementing` (и `stub_files` в тестовых фазах) |
| `test_globs` | да | нет | Тестовые файлы и фикстуры; пишутся только в `test-authoring` и `extending-tests`; хешируются блокировкой |
| `commands` | да | нет | Массивы аргументов (раздел 3.3) |
| `report_format` | да | нет | `vitest-json` или `go-test-json` |
| `coverage_format` | да | нет | `lcov` или `go-coverprofile` |
| `mutation_format` | нет | `mutation-testing-json` | Формат отчета команды мутационного тестирования |
| `sentinel` | да | нет | Имя ошибки, которое красный шлюз принимает как `not-implemented` (`NotImplementedError`, `ErrNotImplemented`) |
| `assertion_patterns` | нет | `assert.`, `require.`, `t.Error`, `t.Fatal`, `expect(` | Подстроки, которые блокировка считает проверками |
| `skip_patterns` | нет | `t.Skip`, `.skip(`, `.only(`, `.todo(`, `xit(`, `.skipIf(`, `.runIf(` | Подстроки, которые блокировка считает маркерами пропуска; сопоставляются с компактным представлением кода (см. ниже) |

`assertion_patterns` и `skip_patterns` - буквальные подстроки, которые считаются в коде тестового файла с
затертыми комментариями и содержимым строк. Маркеры пропуска считаются в компактном представлении этого кода, из
которого удалены пробелы перед `.` и `(` и после `.`, поэтому `it.skipIf (x)`, `it.skipIf/**/(x)` и `it . skipIf(x)`
считаются как `.skipIf(`. Поэтому шаблон проекта, который сам содержит пробел перед `(` или рядом с `.`, никогда не
совпадает; пишите шаблоны без пробелов.

### 3.3 Команды

Команды — массивы аргументов, никогда не строки shell; `null` отключает шаг. Обязательна только `test`.

| Команда | Используется | Подстановки |
|---------|--------------|-------------|
| `build` | шаг зеленого шлюза `build` | нет |
| `typecheck` | шаг зеленого шлюза `typecheck` | нет |
| `lint` | шаг зеленого шлюза `lint` | нет |
| `test` | полный набор в зеленом шлюзе; красный шлюз, если `test_selected` равен `null` | `{out}` файл отчета |
| `test_selected` | красный шлюз, повторные запуски стабильности | `{out}`, `{regex}` шаблон имени теста, `{packages}` пакеты Go (только целым аргументом) |
| `coverage` | шаг зеленого шлюза `coverage` | `{dir}` или `{out}` |
| `mutation` | шаг зеленого шлюза `mutation` | `{out}`; измененные файлы передаются в `AIDLC_CHANGED_FILES` (по одному пути в строке) |
| `list` | `aidlc-gate lock`: имена тестов блокировки без запуска тестов ([цикл, 7.1](loop.md#test-names-of-the-lock)); необязательна, отсутствие равно `null` | `{out}` файл списка |

Профиль `ts` этого репозитория:

```yaml
ts:
  detect: [integrations/specsmd/package.json]
  production_globs: ["integrations/specsmd/src/**/*.ts"]
  test_globs:
    - "integrations/specsmd/**/*.test.ts"
    - "integrations/specsmd/testdata/**"
    - "integrations/specsmd/**/test-helpers.*"
    - "integrations/specsmd/test/**"
    - "integrations/specsmd/vitest.config.*"
  commands:
    build: [npm, run, build, -w, integrations/specsmd]
    typecheck: [npm, run, typecheck, -w, integrations/specsmd]
    lint: [npm, run, lint, -w, integrations/specsmd]
    test: [npx, vitest, run, --reporter=json, "--outputFile={out}"]
    test_selected: [npx, vitest, run, --reporter=json, "--outputFile={out}", -t, "{regex}"]
    coverage: [npx, vitest, run, --coverage, --coverage.reporter=lcov, "--coverage.reportsDirectory={dir}"]
    mutation: null
    list: [npx, vitest, list, "--json={out}"]
  report_format: vitest-json
  coverage_format: lcov
  sentinel: NotImplementedError
```

`commands.list` по профилям:

| Профиль | `commands.list` | Имена блокировки |
|---------|-----------------|------------------|
| `ts` | `[npx, vitest, list, "--json={out}"]` | имена, которые `vitest list` выводит для каждого загружаемого им тестового файла, без запуска тестов; файлы вне списка разбираются статически |
| `go` | `null` | `go test -list` выводит только тесты верхнего уровня, поэтому у профиля нет команды списка: имена берутся из статического разбора, а подтесты с динамическим именем `t.Run` - из запуска `go test -json` командой `test_selected` ([цикл, 7.1](loop.md#test-names-of-the-lock)) |

Команда списка запускается из корня репозитория один раз на каждый `aidlc-gate lock` как массив аргументов с
таймаутом команд из раздела 3.7. Она должна завершиться с кодом `0` и записать в `{out}` JSON-массив записей со
строковыми `name` и `file`; записи с файлом вне репозитория отбрасываются. Команду поддерживает только формат отчета
`vitest-json`. Отсутствующий инструмент, ненулевой код завершения, таймаут, отсутствующий или неверный выходной файл
не прерывают блокировку: каждый файл разбирается статически, а блокировка выводит предупреждение с причиной. Команда
профиля `ts` опирается на корневой `vitest.config.ts` репозитория.

Вспомогательные файлы тестов (хелперы, обвязки) и конфигурация запуска тестов входят в `test_globs`: они определяют,
что доказывают тесты, поэтому пишутся только в тестовых фазах и хешируются блокировкой вместе с тестами.

### 3.4 Пороги, мутации, цикл, блокировка, контрольные точки

| Ключ | По умолчанию | Действие |
|------|--------------|----------|
| `thresholds.changed_line_coverage` | `0.8` | Минимальное покрытие добавленных и измененных production-строк с момента `base_commit` |
| `thresholds.changed_branch_coverage` | `0.75` | Минимальное покрытие ветвлений этих строк, если формат содержит ветвления |
| `thresholds.stability_runs` | `3` | Повторные запуски тестов, добавленных или измененных в bolt; любое изменение результата проваливает шлюз |
| `mutation.mode` | `advisory` | `off` пропускает шаг; `advisory` перечисляет выживших мутантов в `gate_advisory`; `gate` проваливает шлюз при выживших |
| `loop.max_fix_passes` | `1` | Проходы исправлений (`aidlc-gate fix-pass`) после решения `fix` на CP-C; каждый bolt выполняет один раунд проверки. Заменяет удаленные `loop.max_rounds` и `loop.max_extra_rounds`, которые дают именованную ошибку |
| `loop.max_red_attempts` | `3` | Попытки красного шлюза за раунд до эскалации |
| `loop.max_green_attempts` | `3` | Попытки зеленого шлюза за раунд до эскалации |
| `loop.max_fix_attempts` | `2` | Попытки исправления на замечание до решения `no-progress` |
| `loop.max_parallel_refuters` | `4` | Запуски опровергателя, стартующие одновременно; `max_parallel_refuters` из `memory-bank/execution.yaml` приоритетнее переопределения болта, а оно — приоритетнее этого файла; `aidlc-gate` выводит действующее значение с источником и предупреждение о каждом конфликте |
| `loop.refuter_votes.default` | `1` | Вердиктов на замечание |
| `loop.refuter_votes.security_high` | `3` | Вердиктов (ракурсов) на замечание безопасности серьезности `high` или `critical` |
| `blocking.severities` | `[critical, high]` | Серьезности, при которых подтвержденное замечание блокирующее |
| `blocking.min_confidence` | `0.7` | Минимальная уверенность такого замечания |
| `checkpoints.implement` | `auto` | `human`: первое прохождение зеленого шлюза переводит в `awaiting-human` и ждет `resume` |

В этом репозитории `changed_line_coverage` и `changed_branch_coverage` равны `0.2` в `memory-bank/verification.yaml`;
значение действует для болтов, инициализированных после изменения, потому что `aidlc-gate init` сохраняет пороги в снимке.

Ответы ревью inception, определившие эти значения по умолчанию: мутационное тестирование рекомендательное;
`max_fix_attempts` 2 (лимиты раундов этого ответа заменены единственным раундом проверки); скрытые holdout-тесты
выключены; этап 3 проверяется автоматически по зеленому шлюзу. `aidlc-gate init` записывает `loop.rule_version: 2` в
снимок нового bolt; `rule_version` не является ключом конфигурации и дает именованную ошибку, а снимок без него
(записанный до единственного раунда проверки) сохраняет свои лимиты раундов.

### 3.5 Исключения

| Поле | Содержимое |
|------|------------|
| `id` | Id правила, записывается как `excluded:<id>` в `suppressed` журнала |
| `role` | Роль, к которой применяется правило (`security`, `functional`, `edge-case`); если не задана — все роли |
| `category` | Регулярное выражение по категории замечания |
| `claim` | Регулярное выражение по утверждению замечания |

В этом проекте задано `{ id: dos-volume, role: security, category: "^(dos|rate-limit)" }`.

<a id="trust-model-of-commands"></a>

### 3.6 Модель доверия к командам

Каждая команда в `memory-bank/verification.yaml` (`build`, `typecheck`, `lint`, `test`, `test_selected`, `coverage`,
`mutation`, `list`) и каждая команда, заданная переопределениями `verification:` в `bolt.md`, — доверенный входной ввод
репозитория. `aidlc-gate` запускает эти команды с правами пользователя, который его запустил, без песочницы. Команды —
массивы аргументов и не передаются в shell: это исключает ошибки экранирования, но не ограничивает действия
запущенной программы.

Рекомендации для ревью:

- Проверяйте изменение `memory-bank/verification.yaml` или ключа `verification:` в `bolt.md` как изменение
  исполняемого кода: оно определяет, какие программы запустятся при следующих `aidlc-gate init`, `red`, `lock`, `green`
  или `checkpoint tests`.
- Читайте эти файлы до запуска `aidlc-gate` в репозитории или ветке, автором которых вы не являетесь.
- Ограничивайте команды инструментами, которые проект уже использует; избегайте команд, загружающих или
  устанавливающих программы, и абсолютных путей к программам вне репозитория.
- Так же относитесь к изменению `test_globs` или `production_globs`: оно меняет набор файлов, которые защищает цикл.


### 3.7 Таймаут команд

`timeouts.command_ms` - таймаут в миллисекундах каждого командного шага, который запускают `aidlc-gate red` и
`aidlc-gate green` (build, typecheck, lint, test, stability, coverage, mutation), и команд, которые запускает
`aidlc-gate lock` для получения имен тестов (`list` и `test_selected` для подтестов Go). Это параметр среды выполнения, а не
правило проверки: шлюз читает его при каждом запуске и не сохраняет в снимок конфигурации, сделанный при `init`, поэтому
изменение действует и на уже работающие циклы.

| Источник | Приоритет |
|----------|-----------|
| Переменная окружения `AIDLC_GATE_COMMAND_TIMEOUT_MS` | 1 (высший) |
| `verification.timeouts.command_ms` в `bolt.md` | 2 |
| `timeouts.command_ms` в `memory-bank/verification.yaml` | 3 |
| Встроенное значение `120000` | 4 |

Значение, не являющееся положительным целым числом, - ошибка конфигурации (код завершения `5`) с именем ключа или
переменной. В этом репозитории задано `600000`, потому что полный набор тестов на нагруженной машине идет дольше 120 с;
шаг, превысивший таймаут, завершается с `test command timed out` (или именем шага).
## 4. Переопределения bolt

Необязательный frontmatter `verification:` в `bolt.md` переопределяет конфигурацию проекта для одного bolt. Он
объединяется при `aidlc-gate init --bolt <id>` и фиксируется в `verification/state.json`; последующие правки `bolt.md`
не меняют идущий цикл. Причину каждого переопределения нужно указать в `vc-01-plan.md`. Заданные здесь команды —
тоже доверенный входной ввод репозитория, см. [3.6](#trust-model-of-commands).

| Ключ | Действие |
|------|----------|
| `profile` | Имя профиля из `profiles` |
| `production_globs`, `test_globs` | Заменяют glob выбранного профиля |
| `stub_files` | Production-файлы, которые автор тестов может писать в тестовых фазах |
| `loop`, `thresholds`, `mutation`, `blocking`, `checkpoints`, `profiles`, `exclusions` | Глубоко объединяются с разделами проекта |
| `timeouts.command_ms` | Таймаут командных шагов шлюзов для этого болта; читается при каждом запуске (3.7) |
| `max_fix_passes`, `max_red_attempts`, `max_green_attempts`, `max_fix_attempts`, `max_parallel_refuters`, `refuter_votes` | Сокращение для того же ключа в `loop` |
| `changed_line_coverage`, `changed_branch_coverage`, `stability_runs` | Сокращение для того же ключа в `thresholds` |

Любой другой ключ проваливает `init` с `override: unknown key "<key>"` (код завершения `5`). Удаленные `max_rounds` и
`max_extra_rounds` (в `loop` или сокращением) и `rule_version` дают именованную ошибку; ключ `review` верхнего уровня в
`bolt.md` дает именованную ошибку с указанием удалить его, так как каждый bolt получает один раунд проверки.

```yaml
verification:
  profile: ts
  max_fix_passes: 1
  stub_files: ["integrations/specsmd/src/index/chunker.ts"]
  checkpoints: { implement: human }
  thresholds: { changed_line_coverage: 0.9 }
```

## 5. aidlc-gate

### 5.1 Вызов

```text
integrations/specsmd/bin/aidlc-gate <command> [options]

Global options:
  --json               Print a JSON result object on stdout
  --log-level <level>  Log level on stderr (default warn)
  -h, --help           Show help
```

- Результаты идут в stdout (с `--json` — один объект схемы `aidlc-gate-result/v1` с `command`, `bolt`, `ok`,
  `exit_code`, `phase`, `reasons`, `next`, `artifacts`); логи идут в stderr. Уровни логирования: `debug`, `info`,
  `warn`, `error`; уровень берется из `--log-level`, затем из `AIDLC_LOG_LEVEL`, затем `warn`.
- Каждая команда проверяет, что id bolt — slug в kebab-case, и работает только с bolt, у которых
  `type: tdd-verified-construction-bolt`; для других типов код завершения `2` (`complete-check` возвращает `0` с
  `applicable: false`).
- Запись атомарна (временный файл и переименование) и упорядочена блокировкой `verification/.lock`. Команда ждет
  блокировку до `AIDLC_GATE_LOCK_TIMEOUT_MS` миллисекунд (по умолчанию 10000), затем завершается с кодом `1` и
  сообщением `lock <path> is held by pid <pid>; gave up after <ms> ms`. Красный и зеленый шлюзы держат блокировку,
  пока выполняются тесты. Устаревшая блокировка (процесс завершен) удаляется автоматически.

### 5.2 Команды

| Команда | Параметры | Допустимая фаза | Действие |
|---------|-----------|-----------------|----------|
| `aidlc-gate init` | `--bolt <id>`, `--reinit` | состояния еще нет; `--reinit` только в `aborted` | Создает `verification/`, `state.json` (`planning`, `base_commit`, снимок конфигурации); `--reinit` сохраняет старый каталог как `verification.aborted-<timestamp>/` |
| `aidlc-gate status` | `--bolt <id>` | любая | Фаза, раунд, попытки, эскалация и следующая команда |
| `aidlc-gate phase` | `--bolt <id>`, `--set <phase>` | переходы без команды-владельца | `planning -> test-authoring` (после CP-A), `deciding -> extending-tests` и `extending-tests -> reporting` (только когда расширение остановилось, раздел 15 руководства по циклу); другие переходы завершаются с кодом `2` и называют команду-владельца; текущая фаза — без изменений |
| `aidlc-gate stub-files` | `--bolt <id>`, `--files <path>[,<path>...]` | `planning`; `test-authoring` до шлюза red | Заменяет `verification.stub_files` снимка; после red или в другой фазе — код `2` |
| `aidlc-gate checkpoint` | `--bolt <id>`, `--name <plan\|tests\|report>`, `--approved-by <name>` или `--recommendation` (plan, tests), необязательный `--reject` с `--reason <text>` | `planning`, `locking`, `reporting` | Записывает CP-A, CP-B (устанавливает `implementing`) или CP-C; с `--reject` записывает отказ (CP-B: возврат в `test-authoring`, см. раздел 12 руководства по циклу) |
| `aidlc-gate red` | `--bolt <id>`, `--findings` | `test-authoring`; `extending-tests` с `--findings` | Красный шлюз; пишет `gates/red-<round>-<attempt>.json` |
| `aidlc-gate lock` | `--bolt <id>` | `locking` (после прохождения красного шлюза), `extending-tests` | Эпоха 1, расширение или исправление `test-lock.json`; расширение и исправление устанавливают `implementing`; результат содержит `warnings` (выводятся и строками `warning:`) и `names_sources` (число файлов блокировки по источнику имен) |
| `aidlc-gate green` | `--bolt <id>` | `implementing` | Зеленый шлюз; пишет `gates/green-<round>-<attempt>.json`; прохождение устанавливает `verifying`, а в проходе исправлений перепроверяет выбранные замечания и устанавливает `reporting` в том же раунде |
| `aidlc-gate conflict` | `--bolt <id>`, `--test <test-id>`, `--ref <criterion>`, `--reason <text>` | `implementing` | Записывает конфликт спецификации и теста в `conflicts.json`; устанавливает `awaiting-human` |
| `aidlc-gate conflict resolve` | `--bolt <id>`, `--conflict <c-id>`, `--as <test-wrong\|spec-wrong\|implementation-wrong>`, `--approved-by <name>` или `--recommendation` (test-wrong, implementation-wrong) | `awaiting-human` | `test-wrong`: `extending-tests` с правом исправления; `spec-wrong`: прерывание, следующий шаг `bolt-replan`; `implementation-wrong`: `implementing` |
| `aidlc-gate expect` | `--bolt <id>`, `--round <n>`, `--role <security\|functional\|edge-case\|refuter>`, `--agent-id <id>`, `--finding <f-id>`, `--lens <independent\|reachability\|impact\|defenses>` | `verifying`, `triaging` | Регистрирует путь выходного файла, который должен написать запуск роли (`pending_outputs`); `--finding` и `--lens` для опровергателя |
| `aidlc-gate ingest` | `--bolt <id>`, `--round <n>`, `--failed-role <security\|functional\|edge-case>` (повторяемый) | `verifying` | Проверяет три отчета, обновляет журнал, помечает замечания FIXED; устанавливает `triaging` |
| `aidlc-gate triage-plan` | `--bolt <id>` | `triaging` | Перечисляет замечание, ракурс и путь вердикта для каждого вердикта, который нужно написать |
| `aidlc-gate tally` | `--bolt <id>`, `--round <n>` | `triaging` | Подсчитывает вердикты, обновляет журнал; устанавливает `deciding` |
| `aidlc-gate decide` | `--bolt <id>` | `deciding`; только чтение в `awaiting-human` | Таблица завершения снимка: `done` (`single-round`) или `escalate` при `rule_version: 2`; устанавливает `reporting` или `awaiting-human` (снимок прежнего вида может установить и `extending-tests`) |
| `aidlc-gate escalate` | `--bolt <id>`, `--reason <text>` | любая, кроме `awaiting-human`, `complete`, `aborted` | Передает цикл человеку: `awaiting-human` |
| `aidlc-gate resume` | `--bolt <id>`, `--approved-by <name>` или `--recommendation`, `--extra-round` и `--fix` (только снимок прежнего вида) | `awaiting-human`; `reporting` с `--extra-round` | Возвращает в фазу, записанную при эскалации; `--extra-round` и `--fix` отклоняются для единственного раунда проверки (код `2`, с указанием `aidlc-gate fix-pass`) и добавляют один раунд снимку прежнего вида |
| `aidlc-gate fix-pass` | `--bolt <id>`, `--finding <f-id>[,<f-id>...]`, `--approved-by <name>` | `reporting` (`rule_version: 2`) | Единственный проход исправлений по решению `fix` на CP-C, не более `loop.max_fix_passes`; каждый идентификатор — OPEN подтвержденное замечание безопасности `high`/`critical` или несущее `ac-not-met`; записывает `selected_for_fix`, `fix_passes_used` и устанавливает `extending-tests` |
| `aidlc-gate budget` | `--bolt <id>`, `--add-rounds <n>`, `--add-extra-rounds <m>`, `--reason <text>`, `--approved-by <name>` | любая, кроме `complete`, `aborted` | Увеличивает лимиты раундов снимка прежнего вида; для единственного раунда проверки отклоняется (код `2`) |
| `aidlc-gate finding accept` | `--bolt <id>`, `--finding <f-id>`, `--kind <accepted\|deferred>`, `--rationale <text>`, `--approved-by <name>`, `--follow-up <text>`, `--force-critical` | `awaiting-human`, `reporting` | Переводит замечание OPEN в ACCEPTED (`accepted` или `deferred` с последующим действием); для замечания `critical` нужен `--force-critical` |
| `aidlc-gate render` | `--bolt <id>` | любая | Пишет `review-findings.md` по журналу |
| `aidlc-gate report` | `--bolt <id>` | любая | Данные для `vc-04-verification-report.md`: раунды, результаты шлюзов, замечания по статусам, эпохи и исправления блокировки, `gate_advisory` |
| `aidlc-gate complete-check` | `--bolt <id>` | любая; проходит только в `reporting` или `complete` | Проверяет все условия завершения; при прохождении устанавливает `complete` |
| `aidlc-gate abort` | `--bolt <id>`, `--reason <text>`, `--approved-by <name>` | любая, кроме `complete`, `aborted` | Устанавливает `aborted` и `status: blocked` в `bolt.md` |

`checkpoint`, `resume`, `abort`, `budget`, `fix-pass`, `finding accept` и `conflict resolve` записывают решения
человека; хук запрещает их внутри запусков ролей, кроме записей по рекомендации (`--recommendation`) для
`checkpoint plan|tests`, `resume` и `conflict resolve test-wrong|implementation-wrong`.

### 5.3 Коды завершения

| Код | Имя | Значение |
|-----|-----|----------|
| `0` | `PASS` | Успех; `decide` = `done`; `complete-check` пройден |
| `1` | `ERROR` | Непредвиденная внутренняя ошибка; истекло ожидание блокировки |
| `2` | `USAGE` | Неверные аргументы, неизвестный bolt или bolt другого типа, повторный `init`, недопустимый переход, пустое имя утверждающего |
| `3` | `FAIL` | Условие шлюза не выполнено: красный, зеленый, `complete-check`, блокировка не только добавляет, незафиксированные изменения в области при `init`; `decide` = `fix` |
| `4` | `TAMPER` | Заблокированный тестовый файл изменен или файл состояния либо блокировки нечитаем |
| `5` | `CONFIG` | Отсутствует или невалиден `memory-bank/verification.yaml`, неизвестный профиль, команда инструмента не найдена, вне рабочего дерева git, отсутствует `dist/` |
| `6` | `ESCALATE` | `decide` = `escalate`; исчерпаны попытки красного или зеленого шлюза; `ingest` обнаружил осцилляцию |
| `7` | `INVALID-INPUT` | Выходной файл роли или вердикт отсутствует либо не соответствует своей схеме |

## 6. Хуки

### 6.1 Подключение

`.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write|MultiEdit|NotebookEdit|Bash|Agent",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook pre-tool-use",
            "timeout": 15
          }
        ]
      }
    ],
    "SubagentStop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook subagent-stop",
            "timeout": 30
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook stop",
            "timeout": 15
          }
        ]
      }
    ],
    "SessionStart": [
      {
        "matcher": "resume|compact|clear",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook session-start",
            "timeout": 15
          }
        ]
      }
    ]
  }
}
```

| Точка входа | Событие | Назначение |
|-------------|---------|------------|
| `aidlc-hook pre-tool-use` | `PreToolUse` | Разрешить или запретить вызов инструмента записи или команду Bash; дополнить или запретить модель и усилие роли `aidlc-*`, запускаемой через `Agent` при активном bolt (выбор модели) |
| `aidlc-hook subagent-stop` | `SubagentStop` | Не дать роли только для чтения завершиться без валидного выходного файла |
| `aidlc-hook stop` | `Stop` | Не дать основной сессии молча остановиться в автоматической фазе |
| `aidlc-hook session-start` | `SessionStart` | Добавить состояние цикла активного bolt в возобновленную, сжатую или очищенную сессию |

Хук читает один JSON-объект из stdin и находит рабочее дерево по полю `cwd`, поэтому каждое рабочее дерево
оценивается по собственным bolt. Корень — самый внешний предок ближайшего `.git`, в котором есть состояние bolt, поэтому
репозиторий, созданный внутри рабочего дерева, не сдвигает корень; если `cwd` лежит внутри `CLAUDE_PROJECT_DIR`, поиск
останавливается на этом каталоге. Launcher `bin/aidlc-hook` применяет то же правило. Активные bolt — файлы `memory-bank/bolts/*/verification/state.json`, фаза которых не
`complete` и не `aborted`; при нескольких активных bolt применяются правила всех. Без активного bolt каждая точка
входа разрешает и ничего не печатает. Решение печатается в stdout с кодом завершения `0`; хук никогда не использует
код завершения `2`.

### 6.2 `pre-tool-use`: инструменты записи

Для `Edit`, `Write`, `MultiEdit` и `NotebookEdit` путь назначения приводится к пути относительно рабочего дерева.

| Правило | Решение |
|---------|---------|
| путь внутри `verification/` активного bolt, вызывающий — не роль, которой принадлежит этот выходной файл | запрет |
| путь — выходной файл вызывающей роли только для чтения для текущего раунда, в `verifying` (верификаторы) или `triaging` (опровергатель) | разрешение |
| вызывающий — роль только для чтения, и путь не ее выходной файл | запрет |
| путь подходит под `test_globs`, и фаза не `test-authoring` и не `extending-tests` | запрет |
| путь подходит под `production_globs`, не подходит под `test_globs` и `stub_files`, и фаза `test-authoring` или `extending-tests` | запрет |
| иначе | разрешение |

### 6.3 `pre-tool-use`: Bash

| Правило | Решение |
|---------|---------|
| `bolt-complete.cjs <id>` для проверяемого bolt, у которого `complete-check` не проходит | запрет с перечнем невыполненных условий |
| `aidlc-gate checkpoint`, `resume`, `abort`, `finding accept`, `conflict resolve` при наличии `agent_id` в событии | запрет |
| команда записи (`>`, `>>`, `>&` и `<>` с файлом, `tee`, `sed -i`, `perl -pi`, `rm`, `mv`, `cp`, `truncate`, `git checkout --`, `git restore`), операнды-пути которой попадают в защищенный путь фазы | запрет |
| команда для всего дерева (`git stash`, `git reset --hard`, `git clean`, `git apply`, `patch` без операнда, `find -delete`, `xargs rm`), пока активен любой проверяемый bolt | запрет |
| роль только для чтения выполняет команду вне списка разрешенных (`git diff\|log\|show\|blame\|grep\|rev-parse`, `rg`, `grep`, `ls`, `cat`, `head`, `tail`, `wc`, тестовые команды профиля ровно с аргументами шаблона, `aidlc-gate status`) | запрет |
| иначе | разрешение |

Защита Bash эвристическая: однострочники интерпретаторов, раскрытие переменных в путях и подключаемые скрипты не
обнаруживаются. После `cd` с нестатической целью (переменная, подстановка, `~`, `-`, цель не задана) рабочий каталог
неизвестен, и относительная цель записи запрещается, если она охраняется в любом каталоге рабочего дерева. Последний рубеж — хеш-блокировка в `aidlc-gate green` и `complete-check`.

### 6.4 `subagent-stop`, `stop`, `session-start`

- `subagent-stop`: для роли только для чтения (распознается по `agent_type`) ожидаемый выходной файл берется из
  `pending_outputs` в `state.json` (регистрируется `aidlc-gate expect`) или выводится из роли и раунда. Отсутствующий
  или не соответствующий схеме файл один раз блокирует остановку с ожидаемым путем и ошибками схемы; вторая остановка
  (или `stop_hook_active`) разрешается, а роль помечается `failed` в этом раунде. Другие роли не проверяются.
- `stop`: пока активный bolt находится в `implementing`, `verifying`, `triaging`, `deciding` или `extending-tests`,
  остановка основной сессии блокируется один раз на вход в фазу с указанием следующей команды и варианта эскалации.
- `session-start`: добавляет контекст с bolt, фазой, раундом, числом открытых блокирующих замечаний, ожидаемым решением
  человека и следующим шагом.
- Запись состояния: `subagent-stop` и `stop` записывают свои счетчики, отметку `failed`, маркер остановки и запись
  истории в `state.json` под блокировкой `verification/.lock` атомарной записью. Хук, не получивший блокировку за 3
  секунды, ничего не пишет и разрешает остановку.

### 6.5 Политика отказов

| Ситуация | Поведение |
|----------|-----------|
| Нет активного bolt, любая ошибка | разрешение (fail-open) |
| Активный bolt, внутренняя ошибка при оценке вызова инструмента записи | запрет вызова инструмента записи (fail-closed); остальные инструменты разрешены |
| Активный bolt, внутренняя ошибка при оценке команды Bash | разрешение; последний рубеж — хеш-блокировка |
| `state.json` bolt — невалидный JSON | защищается только каталог `verification/` этого bolt |
| `integrations/specsmd/dist/` отсутствует | launcher печатает `aidlc-hook: run "npm ci" at the repository root` в stderr; при активном bolt `pre-tool-use` запрещает инструменты записи, все остальное разрешено |

Целевая задержка: p95 меньше 300 мс на вызов хука, без учета `complete-check`.

### 6.6 `pre-tool-use`: MCP-инструменты и разрешения

`.claude/settings.json` направляет каждый вызов MCP в `aidlc-hook pre-tool-use` через matcher `^mcp__`. Инструмент, который
только читает, перечислен в `memory-bank/mcp-policy.yaml` (схема `aidlc-mcp-policy/v1`, проверяется
`integrations/specsmd/src/schema/mcp-policy.schema.json`):

```yaml
schema: aidlc-mcp-policy/v1
read_only:
  - "mcp__clodus__research_web_search"
  - "mcp__clodus__research_fetch"
```

Записи — полные имена инструментов или шаблоны над `mcp__<server>__<tool>`, включая формы с областью
`mcp__plugin_<plugin>_<server>__<tool>` и `mcp__claude_ai_<server>__<tool>`. Поставляемый файл перечисляет инструменты чтения
исследовательского сервера `clodus` и не содержит `research_save_report`.

| Случай | Решение |
|--------|---------|
| Инструмент совпадает с записью `read_only` | решения нет; действует обычный поток разрешений |
| Инструмент не перечислен (считается инструментом записи) и есть действующее разрешение, в основной сессии | разрешение один раз; разрешение расходуется |
| Инструмент не перечислен, разрешения нет либо вызывающий — рабочий или субагент | запрет; причина называет инструмент и печатает команду выдачи разрешения |
| Файл политики отсутствует, не читается или некорректен, корень проекта неизвестен либо правило завершилось ошибкой | запрет; причина называет файл и ошибку |

Хук возвращает `deny` и никогда `ask` для MCP-инструмента, поэтому правило действует в каждом режиме разрешений, включая
`bypassPermissions` и `dontAsk`, в основной сессии, в субагентах и у рабочих.

Один отклоненный вызов человек разрешает из терминала, в сессии — с префиксом `!`:

```sh
aidlc-run mcp grant --tool mcp__<server>__<tool>
```

Разрешение записывается в игнорируемый git файл `.clodus/mcp-grants.json`, допускает ровно один вызов этого инструмента в
основной сессии и истекает через 15 минут. Для рабочего или субагента оно не действует. Под ролью рабочего команда
отклоняется (код `3`), а хук отклоняет ее при запуске агентом. Разрешение и его использование дописываются с инструментом,
разработчиком и временем в игнорируемый git `.clodus/audit.log`. Инструмент, который должен проходить всегда, добавляется в
`read_only` проверяемым изменением.

### 6.7 Защита конфигурации проверок

Вызову с маркером рабочего запрещены нативная запись, перенаправление вывода Bash или операнд `tee`, меняющие `.golangci.yml`
(также `.yaml`, `.toml`, `.json`), конфигурацию ESLint (`eslint.config.*`, `.eslintrc*`) или `tsconfig*.json`, если путь не
покрыт `owned_paths` его bolt. `vitest.config.*` остается под блокировкой тестов. Другие способы записи из Bash хук не
обнаруживает: `aidlc-git intent finish` перечисляет каждое такое изменение тематической ветки в файле MR/PR
([Справочник команд](../git/cli.md), раздел 3.9).

## 7. Диагностика

| Сообщение | Причина | Действие |
|-----------|---------|----------|
| `bolt <id>: <path> is managed by aidlc-gate; change it only through aidlc-gate commands` | прямая запись в `verification/` | использовать команду шлюза, которой принадлежит файл |
| `bolt <id>: <path> is a locked test file in phase <phase>; tests change only in test-authoring and extending-tests` | запись тестового файла вне тестовых фаз | если тест противоречит историям, выполнить `aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>` |
| `bolt <id>: <path> is a production file; in phase <phase> only declared stub files (stub_files) may change` | запись production-кода во время написания тестов | добавить файл в `stub_files` в плане и в переопределении bolt или дождаться `implementing` |
| `bolt <id>: the <role> role may write only its own output file (round report or verdict of the current round); <path> is not it` | роль только для чтения пишет в другое место | передать правильный путь выходного файла в задаче |
| `aidlc-gate <command> records a human decision; a role run does not record it, the main session does after the human approves` | команда решения человека внутри запуска роли | выполнить ее в основной сессии после ответа человека |
| `"<command>" is not on the read-only allowlist` | роль только для чтения выполнила команду вне списка | использовать разрешенную команду чтения |
| `bolt <id> is a verified bolt and aidlc-gate complete-check fails: <conditions>` | `bolt-complete.cjs` до завершения | выполнить `aidlc-gate complete-check --bolt <id> --json` и устранить перечисленные условия |
| `bolt <id>: <command> can rewrite locked test files and files managed by aidlc-gate; it is not allowed while a verified bolt is active` | команда git или файловая команда для всего дерева | использовать команду для конкретных путей или сначала завершить либо прервать bolt |
| `Write the <role> output before finishing: expected <path>. ...` | роль только для чтения остановилась без валидного выходного файла | написать файл по опубликованной схеме; вторая остановка помечает роль `failed` |
| `Bolt <id> is in phase <phase> (round <r>), which runs without a human. Continue with: <command>.` | основная сессия пыталась остановиться в автоматической фазе | выполнить названную команду или `aidlc-gate escalate --bolt <id> --reason <text>` |
| `verification hooks are not built: run "npm ci" at the repository root` | `dist/` отсутствует при активном bolt | выполнить `npm ci` в корне репозитория |
| `aidlc-gate: run "npm ci" at the repository root` (код завершения `5`) | `dist/` отсутствует | выполнить `npm ci` в корне репозитория |
| `bolt <id> has type simple-construction-bolt; aidlc-gate works only with tdd-verified-construction-bolt` (код завершения `2`) | команда шлюза для типа bolt из upstream | указать `type: tdd-verified-construction-bolt` до старта bolt |
| `lock <path> is held by pid <pid>; gave up after <ms> ms` (код завершения `1`) | красный или зеленый шлюз держит `verification/.lock` | дождаться завершения шлюза или увеличить `AIDLC_GATE_LOCK_TIMEOUT_MS` |
| `warning: test names come from the static scan: <reason>` (`aidlc-gate lock`) | `commands.list` не задана, завершилась с ошибкой, превысила таймаут или не записала валидный вывод | ожидаемо для профиля `go`; иначе исправить команду списка (запустить ее вручную из корня репозитория) и повторить блокировку, пока фаза это позволяет |
| `warning: <file>: Go subtest names come from the static scan: <reason>` (`aidlc-gate lock`) | запуск `go test -json` для динамических имен `t.Run` не удался или динамический тест не отчитал подтесты | исправить сборку или тест, который останавливается до цикла по таблице; до этого файл блокируется с `names_source: scan` и `unresolved_titles` |
| `<file>: names source changed from runner to scan on a changed file; test names cannot be compared` (код завершения `3`) | измененный файл блокировки потерял имена от средства запуска (сбой списка, файл больше не в списке) | восстановить команду списка и повторить блокировку или записать конфликт, чтобы исправление покрыло файл |
| `stability: locked tests not reported by the runner: <ids>; re-lock the test names or amend them through aidlc-gate conflict` (код завершения `3`) | заблокированные id отсутствуют во всех отчетах повторных запусков стабильности (`unreported_tests`) | заново заблокировать имена (расширение в цикле исправлений) или записать конфликт для исправления; это не нестабильность |

Общие проверки:

```sh
npm ci
node integrations/specsmd/dist/bin/aidlc-gate.js --help
node integrations/specsmd/dist/bin/aidlc-hook.js --help
integrations/specsmd/bin/aidlc-gate status --bolt indexer-core-chunking --json
AIDLC_LOG_LEVEL=debug integrations/specsmd/bin/aidlc-gate complete-check --bolt indexer-core-chunking --json
```

## 8. Связанные документы

- [Цикл проверяемой разработки](loop.md)
- [Роли верификаторов и исполнителей](roles.md)
- [Методология AI-DLC](../aidlc/methodology.md)
- [Обзор проекта](../../../README.ru.md)
- [Реестр верификаторов и выбор ролей](registry.md)
