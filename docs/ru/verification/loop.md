# Цикл проверяемой разработки

[English](../../en/verification/loop.md)

## 1. Назначение

Руководство объясняет цикл проверяемой разработки с тестами вперед для типа bolt `tdd-verified-construction-bolt`:
что происходит на каждом из пяти этапов, как сменяются фазы цикла, что измеряют красный и зеленый шлюзы, как
блокировка тестов обнаруживает подмену, как замечания ревью проходят через журнал замечаний, когда цикл
останавливается, что утверждает человек в каждой контрольной точке и как разрешаются эскалации. Участвующие роли
описаны в [Роли верификаторов и исполнителей](roles.md); все ключи конфигурации, команды шлюза, коды завершения и
правила хуков перечислены в [Справочник по конфигурации](configuration.md). Основы AI-DLC (фазы, bolt, этапы,
`bolt-complete.cjs`) описаны в [Методология AI-DLC](../aidlc/methodology.md).

Руководство описывает поведение собранных инструментов в этой ветке. Если оно расходится с техническим дизайном
интента, документируется реализованное поведение, а расхождения перечислены в разделе 15.

## 2. Компоненты

| Компонент | Расположение | Роль в цикле |
|-----------|--------------|--------------|
| Определение типа bolt | `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` | Этапы, действия, контрольные точки; загружается `bolt-start`, когда в `bolt.md` указано `type: tdd-verified-construction-bolt` |
| Шаблоны этапов | `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/` | `vc-01-plan-template.md`, `vc-02-test-plan-template.md`, `vc-03-implementation-notes-template.md`, `vc-04-verification-report-template.md` |
| Команда шлюза | `integrations/specsmd/bin/aidlc-gate` | Детерминированное управление: состояние цикла, фазы, красный и зеленый шлюзы, блокировка тестов, журнал замечаний, решения, проверка завершения |
| Команда хуков | `integrations/specsmd/bin/aidlc-hook` | Защита записи, защита Bash, проверка выходных файлов ролей ревью, защита от остановки, контекст при возобновлении |
| Подключение хуков | `.claude/settings.json` | Связывает четыре точки входа хука с событиями сессии |
| Файлы определений ролей | `.claude/agents/aidlc-*.md` | Шесть ролей: три роли верификаторов, опровергатель замечаний, автор тестов и исполнитель |
| Общие файлы знаний | `.claude/skills/aidlc-*/SKILL.md` | Протокол ревью, формат вывода, чек-лист безопасности, таксономия граничных случаев |
| Конфигурация проекта | `memory-bank/verification.yaml` | Профили, пороги, лимиты цикла, правило блокирующих замечаний, контрольные точки, исключения |
| Состояние выполнения | `memory-bank/bolts/<bolt-id>/verification/` | Состояние цикла, журнал, блокировка тестов, конфликты, отчеты шлюзов, выходные файлы раундов |

Разделение следует одному правилу: решения, которые можно вычислить (счетчики раундов, хеши блокировки, отпечатки,
подсчет голосов, завершение), принимает `aidlc-gate` и обеспечивает `aidlc-hook`; суждения (написание тестов, кода,
ревью, опровержение) выносят роли. Сессия construction (оркестратор) запускает роли, передает пути и выполняет
команды шлюза; она никогда не отменяет результат шлюза.

`aidlc-gate` и `aidlc-hook` написаны на TypeScript и компилируются. `npm ci` в корне репозитория собирает
`integrations/specsmd/dist/`; без сборки launcher-скрипты печатают `run "npm ci" at the repository root`.

## 3. Выбор типа bolt

1. Поле frontmatter `type: tdd-verified-construction-bolt` в `bolt.md` — определяющий переключатель; `bolt-start`
   загружает файл типа, указанный в `type`.
2. Поле frontmatter `default_bolt_type: tdd-verified-construction-bolt` в `unit-brief.md` заставляет `bolt-plan`
   назначать этот тип новым bolt этого unit. Раздел 7 `CLAUDE.md` делает его типом по умолчанию для каждого unit,
   который производит исходный код; работа только с документацией и исследования сохраняют `simple-construction-bolt`
   и `spike-bolt`.
3. Необязательные переопределения для отдельного bolt задаются ключом `verification:` в `bolt.md` (см.
   [Справочник по конфигурации](configuration.md)). Они объединяются при `aidlc-gate init` и фиксируются в
   `verification/state.json`; последующие правки `bolt.md` не меняют уже идущий цикл.

`aidlc-gate` отклоняет любой другой тип bolt с кодом завершения `2`, а `aidlc-gate complete-check` возвращает для них
`0` с `applicable: false`, поэтому для типов bolt из upstream хуки бездействуют.

## 4. Этапы

Тип bolt предоставляет пять последовательных этапов AI-DLC. `bolt.md` записывает их в `stages_completed`, как для
любого типа bolt из upstream; цикл проверки и исправления идет внутри этапа 4, а его позиция хранится в
`verification/state.json`.

| # | Этап | Id этапа | Исполнитель | Артефакты | Проверка |
|---|------|----------|-------------|-----------|----------|
| 1 | Plan | `plan` | оркестратор | `vc-01-plan.md` | контрольная точка человека CP-A |
| 2 | Test | `test` | роль автора тестов, `aidlc-gate red`, `aidlc-gate lock` | тесты, заглушки, `vc-02-test-plan.md`, `verification/test-lock.json` | контрольная точка человека CP-B (утверждение оракула) |
| 3 | Implement | `implement` | роль исполнителя, `aidlc-gate green` | исходный код, `vc-03-implementation-notes.md` | автоматически: зеленый шлюз (`checkpoints.implement: human` спрашивает человека) |
| 4 | Verify | `verify` | роли верификаторов, роль опровергателя, шлюзы | `verification/round-<r>/**`, `verification/findings.json`, `review-findings.md` | автоматически; человек при эскалации |
| 5 | Report | `report` | оркестратор, `aidlc-gate render`, `aidlc-gate report`, `aidlc-gate complete-check` | `vc-04-verification-report.md` | контрольная точка человека CP-C, затем `bolt-complete.cjs` |

Этап 1, Plan. `aidlc-gate init --bolt <id>` создает `verification/` и `state.json` с фазой `planning`, записывает
`base_commit` = `HEAD` и фиксирует итоговую конфигурацию. Команда отказывает (код завершения `3`), если в
production- или тестовых файлах из области bolt есть незафиксированные изменения, потому что проверяемый diff
начинается с `base_commit`. План дословно копирует каждый критерий приемки как `<story-slug>#AC-<n>` и каждый
граничный случай истории как `<story-slug>#EC-<n>`, задает `production_globs`, `test_globs` и `stub_files`,
сопоставляет каждому критерию планируемые тесты или помечает его `manual` с причиной, формулирует инварианты как
свойства "For any ..., ... SHALL ...", перечисляет поверхность безопасности, задает бюджет цикла (`max_rounds`,
`max_extra_rounds`, обоснование) в обязательном разделе "Loop budget" и записывает остальные переопределения с
обоснованием. Бюджет согласуется в CP-A (см. раздел 12).

Этап 2, Test. Роль автора тестов пишет тесты и заглушки по критериям, никогда по коду, и единственный блок
`yaml aidlc-traceability` в `vc-02-test-plan.md` (критерий -> id тестов `<file>::<full test name>`). Красный шлюз
доказывает, что каждый планируемый тест падает по допустимой причине; блокировка замораживает тесты (разделы 6 и 7).

Этап 3, Implement. Роль исполнителя добивается прохождения заблокированных тестов общим решением и пишет
`vc-03-implementation-notes.md` (измененные файлы, решения, отклонения, без кода). Если тест противоречит историям,
она регистрирует конфликт вместо обхода теста (раздел 12). Решает зеленый шлюз (раздел 8).

Этап 4, Verify. Раунды параллельного ревью, триажа, подсчета голосов и решения с веткой исправления, которая
превращает подтвержденные замечания в новые падающие тесты (разделы 9-11).

Этап 5, Report. Оставшиеся замечания решаются с человеком, пишутся `review-findings.md` и
`vc-04-verification-report.md`, выполняются команды завершения (раздел 12).

## 5. Фазы цикла

Фаза хранится в `verification/state.json` и меняется только `aidlc-gate`, который проверяет предусловия каждого
перехода. `aidlc-hook pre-tool-use` решает, какие записи разрешены в каждой фазе.

```mermaid
stateDiagram-v2
  state "test-authoring" as test_authoring
  state "extending-tests" as extending_tests
  state "awaiting-human" as awaiting_human
  [*] --> planning: init
  planning --> test_authoring: CP-A, phase
  test_authoring --> locking: red пройден
  locking --> implementing: lock, CP-B
  locking --> test_authoring: checkpoint --reject (CP-B)
  implementing --> verifying: green пройден
  verifying --> triaging: ingest
  triaging --> deciding: tally
  deciding --> reporting: decide done
  deciding --> extending_tests: decide fix
  extending_tests --> implementing: red findings, lock
  deciding --> awaiting_human: decide escalate
  implementing --> awaiting_human: конфликт, попытки исчерпаны
  awaiting_human --> deciding: resume
  awaiting_human --> extending_tests: resume, дополнительный раунд
  awaiting_human --> aborted: abort
  reporting --> complete: CP-C, complete-check
  complete --> [*]
  aborted --> [*]
```

| Фаза | Вход по | Разрешенные записи |
|------|---------|--------------------|
| `planning` | `aidlc-gate init` | документы bolt |
| `test-authoring` | `aidlc-gate phase --set test-authoring` после CP-A или `aidlc-gate checkpoint --name tests --reject` (CP-B) | glob тестов, `stub_files`, документы bolt |
| `locking` | прохождению красного шлюза | нет; только `aidlc-gate lock` |
| `implementing` | `aidlc-gate checkpoint --name tests` (CP-B) или `aidlc-gate lock` расширения | glob production-кода, `vc-03-implementation-notes.md` |
| `verifying` | прохождению зеленого шлюза | выходной файл раунда каждой роли верификатора |
| `triaging` | `aidlc-gate ingest` | файлы вердиктов роли опровергателя |
| `deciding` | `aidlc-gate tally` | нет |
| `extending-tests` | `aidlc-gate decide` с решением `fix` | glob тестов (только добавление при следующей блокировке), документы bolt |
| `awaiting-human` | эскалации, конфликту, исчерпанным попыткам, `checkpoints.implement: human` | нет до `aidlc-gate resume` или команды разрешения |
| `reporting` | `aidlc-gate decide` с решением `done` | документы bolt |
| `complete` | прохождению `aidlc-gate complete-check` после CP-C | нет |
| `aborted` | `aidlc-gate abort` | нет |

Файлы в `verification/` (`state.json`, `findings.json`, `test-lock.json`, `conflicts.json`, `gates/**`) пишет только
`aidlc-gate`, кроме документированных обновлений `state.json` хуком (раздел 15). Каждая команда шлюза принимает
`--json` и печатает объект результата с `exit_code`, `reasons` и `next`; `next` — команда, которую выполнять дальше.

## 6. Красный шлюз

`aidlc-gate red --bolt <id>` запускает планируемые тесты командой профиля `test_selected` (или `test`) и читает
машинный отчет (`vitest --reporter=json`, `go test -json`). Каждый планируемый тест получает один класс:

| Класс | Допустим | Значение |
|-------|----------|----------|
| `assertion` | да | тест выполнился и упал на проверке |
| `not-implemented` | да | ошибка содержит sentinel профиля (`NotImplementedError` в TypeScript, `ErrNotImplemented` в Go) |
| `passed` | нет | тест проходит до появления реализации |
| `build` | нет | ошибка сборки, компиляции или типов; набор, в котором не выполнился ни один тест |
| `import` | нет | ошибка разрешения модуля |
| `panic` | нет | panic или необработанное исключение, отличное от sentinel |
| `timeout` | нет | тест превысил время ожидания |
| `missing` | нет | id планируемого теста отсутствует в отчете |

Шлюз проходит (код завершения `0`), когда каждый планируемый тест выполнился и упал с допустимым классом, каждый
критерий сопоставлен тесту или помечен `manual` и ни один планируемый тест не проходит. Иначе он завершается с кодом
`3` и пишет `verification/gates/red-<round>-<attempt>.json`; автор тестов получает отчет и повторяет попытку. Попытка,
достигшая `loop.max_red_attempts` (по умолчанию 3), эскалирует: фаза `awaiting-human`, код завершения `6`.

В цикле исправления `aidlc-gate red --bolt <id> --findings` проверяет repro-тесты, связанные с замечаниями в
`extensions` блока трассируемости. Каждому замечанию рабочего набора нужен repro-тест новой эпохи блокировки.
Repro-тест, падающий по допустимой причине, связывается с замечанием и подтверждает замечание `unverified`;
проходящий repro-тест помечает замечание `not-reproduced` (оно больше не блокирующее, остается рекомендательным и
показывается в CP-C).

## 7. Блокировка тестов и обнаружение подмены

`aidlc-gate lock --bolt <id>` пишет `verification/test-lock.json` (схема `aidlc-test-lock/v1`): `epoch`, `test_globs`
и для каждого тестового файла `sha256`, имена тестов, число проверок и число маркеров пропуска, а также `amendments`.

| Блокировка | Когда | Правило |
|------------|-------|---------|
| epoch 1 | после красного шлюза этапа 2 | фиксирует утвержденный оракул |
| `extension` | после `red --findings` в цикле исправления | только добавление: ни один тестовый файл или имя теста не удалены, число проверок в файле не меньше, маркеров пропуска не больше |
| `amendment` | после конфликта, разрешенного как `test-wrong` | перечисленные тестовые файлы можно изменить один раз; утверждение записывается с `approved_by` |

Зеленый шлюз и `aidlc-gate complete-check` пересчитывают хеши всех файлов, подходящих под `test_globs`. Добавленный,
удаленный или измененный после блокировки тестовый файл — подмена: код завершения `4` и немедленная эскалация, потому
что измененный заблокированный тест обесценивает оракул. Хук запрещает запись тестовых файлов вне `test-authoring` и
`extending-tests`; хеш-блокировка ловит то, что хук не видит (интерпретаторы, скрипты, косвенная запись).

Отчет зеленого шлюза также содержит сигналы для роли функционального верификатора. Это свидетельства, а не ошибки:

| Сигнал | Обнаружение |
|--------|-------------|
| `special-casing` | строковый или числовой литерал длиной `>= 6` из тестового файла встречается в измененном production-коде |
| `catch-all-handler` | в тестовом файле больше перехватчиков всех ошибок, чем на `base_commit` (пустой `catch`, перехват promise с потерей ошибки; `recover()` и пустые ветки `if err != nil` в Go) |
| `widened-tolerance` | наибольший числовой допуск тестового файла больше, чем на `base_commit` (цифры `toBeCloseTo`, параметры `delta`/`epsilon`/`tol`, `InDelta`/`InEpsilon`) |

## 8. Зеленый шлюз

`aidlc-gate green --bolt <id>` выполняет шаги по порядку и записывает их в
`verification/gates/green-<round>-<attempt>.json` (схема `aidlc-gate-report/v1`):

1. `tamper`: проверка блокировки тестов. Ошибка: код завершения `4`.
2. `build`, `typecheck`, `lint`: одноименные команды профиля. Ошибка: код завершения `3`.
3. `test`: полный набор тестов. Ошибка: код завершения `3` со списком упавших тестов.
4. `stability`: тесты, добавленные или измененные в bolt, запускаются еще `thresholds.stability_runs` раз (по
   умолчанию 3); любое изменение результата проваливает шлюз.
5. `coverage`: команда профиля `coverage` пишет `lcov` (TypeScript) или Go cover profile; результат пересекается с
   добавленными и измененными строками `production_globs` с момента `base_commit`. Пороги `changed_line_coverage` (по
   умолчанию 0.8) и, если формат содержит ветвления, `changed_branch_coverage` (по умолчанию 0.75).
6. `mutation`: в этом проекте `mutation.mode` равен `advisory` и команда мутационного тестирования не настроена,
   поэтому шаг записывается как `skipped`. При настроенной команде выжившие мутанты в измененных файлах
   перечисляются в `gate_advisory` команды `aidlc-gate report` в режиме `advisory` и проваливают шлюз в режиме `gate`.
7. `reviewed_tree`: id дерева всего рабочего дерева, построенного во временном индексе на основе `base_commit`, при
   этом `memory-bank/` сохраняет содержимое `base_commit` (документы bolt и артефакты выполнения не являются
   проверяемым кодом). `git diff <base_commit> <reviewed_tree>` — это diff, который проверяют роли верификаторов.

При прохождении счетчик раундов увеличивается, а фаза становится `verifying` (или один раз `awaiting-human`, если
`checkpoints.implement: human`). При ошибке исполнитель получает отчет и повторяет попытку; попытка, достигшая
`loop.max_green_attempts` (по умолчанию 3), эскалирует с кодом завершения `6`.

## 9. Раунд проверки

Раунд `r` начинается с 1.

1. Фаза `verifying`. Оркестратор параллельно запускает верификатора безопасности, функционального верификатора и
   аудитора граничных случаев, передавая каждому id bolt, раунд, `base_commit`, `reviewed_tree`, пути историй,
   плана, плана тестов, стандартов и отчета зеленого шлюза, а также путь выходного файла
   `verification/round-<r>/<role>.json`. Каждый выходной файл можно заранее зарегистрировать командой
   `aidlc-gate expect --bolt <id> --round <r> --role <role> --agent-id <id>`.
2. Хук `subagent-stop` проверяет каждый выходной файл; отсутствующий или невалидный файл возвращается роли один раз,
   вторая ошибка помечает роль `failed` в этом раунде.
3. `aidlc-gate ingest --bolt <id> --round <r>` проверяет три отчета, применяет исключения из
   `memory-bank/verification.yaml`, вычисляет отпечатки и устраняет дубликаты замечаний, сравнивает их с раундом
   `r-1`, помечает замечания FIXED, подавляет опровергнутые отпечатки и, начиная с раунда 2, записывает новые
   замечания `low` и `info` как рекомендательные. Отсутствующий или невалидный отчет без записанной ошибки роли
   завершается с кодом `7`; `--failed-role <role>` явно записывает ошибку роли. Фаза `triaging`.
4. `aidlc-gate triage-plan --bolt <id> --json` перечисляет файлы вердиктов, которые нужно написать: замечания OPEN,
   внесенные bolt, непроверенные и с серьезностью `>= medium` или с repro. По умолчанию один вердикт `independent`;
   три вердикта по ракурсам (`reachability`, `impact`, `defenses`) для замечаний безопасности серьезности `high` или
   `critical`. Оркестратор запускает роль опровергателя на каждую пару замечание-ракурс, не более
   `loop.max_parallel_refuters` (по умолчанию 4) одновременно; каждый запуск пишет
   `verification/round-<r>/triage/<finding-id>.<lens>.json`.
5. `aidlc-gate tally --bolt <id> --round <r>` подсчитывает голоса (2 из 3 для набора ракурсов, иначе единственный
   вердикт), может только понижать серьезность и обновляет журнал. Фаза `deciding`.
6. `aidlc-gate decide --bolt <id>` возвращает `done`, `fix` или `escalate` (раздел 11).
7. Ветка исправления (`fix`, код завершения `3`): `decide` сам устанавливает фазу `extending-tests`. Роль автора тестов
   пишет падающие repro-тесты для замечаний рабочего набора и связывает их в `extensions` блока трассируемости; затем
   `aidlc-gate red --bolt <id> --findings`, `aidlc-gate lock --bolt <id>` (следующая эпоха, фаза `implementing`), роль
   исполнителя, `aidlc-gate green --bolt <id>` и раунд `r+1`.
8. Каждый раунд проверяет полный diff `base_commit..reviewed_tree`, а не только последнее исправление. Начиная с
   раунда 2 роли верификаторов также получают проекцию предыдущего журнала и сообщают состояние каждой записи:
   `still-present`, `resolved` или `cannot-tell`.

## 10. Журнал замечаний

`verification/findings.json` (схема `aidlc-findings-ledger/v1`) — источник истины по замечаниям; `review-findings.md`
формируется из него командой `aidlc-gate render` и никогда не правится вручную.

```mermaid
stateDiagram-v2
  [*] --> OPEN: ingest отчета роли
  OPEN --> REFUTED: tally, большинство за опровержение с цитатой кода
  OPEN --> FIXED: green пройден, repro-тесты проходят, нет в следующем раунде
  OPEN --> ACCEPTED: человек, finding accept (accepted или deferred)
  REFUTED --> [*]
  FIXED --> [*]
  ACCEPTED --> [*]
```

- Статусы меняются только вперед: OPEN -> FIXED, REFUTED или ACCEPTED, конечные статусы не меняются. FIXED
  устанавливает только `aidlc-gate ingest`; ACCEPTED — только `aidlc-gate finding accept` из основной сессии.
- `verification.status` фиксирует триаж: `unverified` (решающего вердикта еще нет), `confirmed`, `refuted`,
  `predates` (дефект существует на `base_commit`; рекомендательное, никогда не блокирующее) и `not-reproduced`
  (repro-тест прошел до исправления; рекомендательное, требует решения человека в CP-C).
- `fingerprint` = sha256 от категории, файла, символа и фрагмента с нормализованными пробелами; id замечания — `f-` и
  первые 12 шестнадцатеричных цифр. Номера строк не учитываются, поэтому id переживают правки. Один и тот же отпечаток
  от нескольких ролей становится одной записью с несколькими `reporters`.
- Повторно найденный отпечаток FIXED создает новую запись OPEN с `regression_of` и вызывает `oscillation`. Повторно
  найденный отпечаток REFUTED подавляется.
- Блокирующие (`LB`): OPEN, внесенные bolt, `confirmed` и одно из: серьезность `critical` или `high` с уверенностью
  `>= 0.7` (правило `blocking`), категория `ac-not-met`, процитированное нарушение стандарта, падающий repro-тест.
- Требующие repro (`RR`): OPEN, внесенные bolt, не рекомендательные замечания `unverified` с серьезностью `>= medium`,
  не требующие решения человека. Их решает repro-тест в цикле исправления: падающий repro подтверждает замечание.
- Серьезность может только понижаться вердиктами; `severity_reported` хранит исходный уровень.

## 11. Правила завершения

`aidlc-gate decide --bolt <id>` проверяет строки по порядку; побеждает первое совпадение. Рабочий набор `W(r)` =
`LB(r)` + `RR(r)` после подсчета голосов раунда `r`.

| # | Условие | Решение | Код причины | Код завершения |
|---|---------|---------|-------------|----------------|
| 1 | открытый конфликт спецификации и теста | escalate | `conflict` | `6` |
| 2 | замечание OPEN, требующее решения | escalate | `decision-needed` | `6` |
| 3 | роль верификатора `failed` в раунде `r` | escalate | `verifier-failure` | `6` |
| 4 | отпечаток FIXED найден снова | escalate | `oscillation` | `6` |
| 5 | `W(r)` пуст | done | `clean` | `0` |
| 6 | `r >= loop.max_rounds` (по умолчанию 3, плюс выданные дополнительные раунды) | escalate | `budget` | `6` |
| 7 | `r >= 2` и размер `W(r)` не меньше размера `W(r-1)` | escalate | `no-progress` | `6` |
| 8 | замечание из `W(r)` достигло `loop.max_fix_attempts` (по умолчанию 2) | escalate | `no-progress` | `6` |
| 9 | иначе | fix | `open-load-bearing` и/или `repro-required` | `3` |

`done` устанавливает фазу `reporting`; `fix` — `extending-tests`; `escalate` — `awaiting-human`. В `awaiting-human`
команда `decide` только вычисляет и ничего не записывает.

## 12. Контрольные точки и эскалация

Решения человека записывает основная сессия с `--approved-by <name>`; `aidlc-hook pre-tool-use` запрещает
`checkpoint`, `resume`, `budget`, `abort`, `finding accept` и `conflict resolve` внутри запусков ролей.

| Контрольная точка | Этап | Человек утверждает | Команда при утверждении |
|-------------------|------|--------------------|-------------------------|
| CP-A | Plan | список критериев, glob области, планируемую трассируемость, ручные критерии, переопределения | `aidlc-gate checkpoint --bolt <id> --name plan --approved-by <name>` |
| CP-B | Test | список тестов, красные свидетельства по каждому тесту, трассируемость, ручные критерии: тесты становятся оракулом приемки | `aidlc-gate checkpoint --bolt <id> --name tests --approved-by <name>` |
| CP-C | Report | отчет о проверке, решения по оставшимся замечаниям | `aidlc-gate checkpoint --bolt <id> --name report --approved-by <name>` |

Ответ «Need changes» в контрольной точке записывается командой
`aidlc-gate checkpoint --bolt <id> --name plan|tests|report --reject --reason <text> --approved-by <name>`; `--reason`
обязателен. Каждый отказ добавляет в историю запись `checkpoint-rejected` с
`detail: "<name> rejected by <approver>: <reason>"`, а контрольная точка остается незаписанной, поэтому позже ее можно
утвердить.

| Контрольная точка | Требуемая фаза | Действие отказа |
|-------------------|----------------|-----------------|
| CP-A | `planning` | фаза остается `planning` |
| CP-B | `locking`, CP-B не записана | фаза `test-authoring`; `verification/test-lock.json` переносится в `verification/gates/test-lock-rejected-<round>-<n>.json` (следующий свободный `<n>`; без архива, если `lock` еще не выполнялся); эпоха блокировки 0; запуск red за отклоненной блокировкой считается использованной попыткой, поэтому следующий `red` получает новый номер попытки, ни один отчет red не перезаписывается, и `loop.max_red_attempts` его учитывает |
| CP-C | `reporting` | фаза остается `reporting` |

В любой другой фазе отказ завершается с кодом `2`, называет требуемую фазу и ничего не меняет.

### Бюджет цикла, согласуемый в CP-A

План bolt содержит раздел "Loop budget" с `max_rounds`, `max_extra_rounds` и обоснованием, которое следует из размера,
риска и числа критериев. Значения проекта по умолчанию: `max_rounds: 3` и `max_extra_rounds: 1`. CP-A показывает бюджет
вместе с критериями и спрашивает, подходит ли он. Если согласованный бюджет отличается от значений по умолчанию, он
записывается в переопределение `verification.loop` в `bolt.md` до `aidlc-gate init`:

```yaml
verification:
  loop: { max_rounds: 4, max_extra_rounds: 2 }
```

`init` фиксирует объединенную конфигурацию в `verification/state.json`; последующие правки `bolt.md` не меняют
запущенный цикл. Если CP-A увеличивает бюджет после `init`, запишите переопределение для учета и примените
увеличение к запущенному циклу командой `aidlc-gate budget`; уменьшение лимитов требует `aidlc-gate abort` и
`aidlc-gate init --bolt <id> --reinit`.

### Увеличение бюджета: `aidlc-gate budget`

`aidlc-gate budget --bolt <id> --add-rounds <n> --add-extra-rounds <m> --reason <text> --approved-by <name>`
увеличивает `loop.max_rounds` и `loop.max_extra_rounds` запущенного цикла. Нужна хотя бы одна величина; величины —
положительные целые числа; `--reason` и `--approved-by` не должны быть пустыми. В фазах `complete` и `aborted` команда
отклоняется. Каждое изменение добавляется в `budget_history` файла `verification/state.json` (время, утверждающий,
причина, старые и новые лимиты) и в историю цикла как `budget-raised`. `aidlc-gate status` и `aidlc-gate report`
показывают действующие лимиты и историю. Команда только увеличивает лимиты и не меняет фазу; она доступна только
человеку, хук запрещает ее внутри запусков ролей.

```sh
aidlc-gate budget --bolt indexer-core-chunking --add-extra-rounds 1 \
  --reason "one more fix round for the remaining medium finding" --approved-by "Jane Doe"
```

### Дополнительный раунд для выбранных замечаний: `resume --extra-round --fix`

`aidlc-gate resume --bolt <id> --extra-round --fix <f-id>[,<f-id>...] --approved-by <name>` выдает один дополнительный
раунд (фаза `awaiting-human` после эскалации `decide` или `reporting`) и выбирает замечания, которые в нем исправляются.
`--fix` допустим только вместе с `--extra-round`. Список очищается от пробелов и повторов, пустой элемент — ошибка
использования. Каждый идентификатор должен быть замечанием OPEN из рабочего набора: неизвестные, не OPEN,
рекомендательные и `predates_change` отклоняются, при отказе ничего не меняется. Выбор сохраняется как
`selected_for_fix` (раунд, замечания, утверждающий, время); выбранному непроверенному замечанию нужен тест воспроизведения
независимо от серьезности. Если `loop.max_extra_rounds` исчерпан, команда завершается с кодом `2` и называет вызов
`aidlc-gate budget`, который нужно выполнить сначала.

```sh
aidlc-gate resume --bolt indexer-core-chunking --extra-round --fix f-879cd561a67e,f-75e2002d0700 \
  --approved-by "Jane Doe"
```

Без `--fix` дополнительный раунд исправляет рабочий набор `W(r)`, как и раньше. Чтобы завершить без новых раундов,
вместо этого примите или отложите оставшиеся замечания.

Варианты при эскалации (фаза `awaiting-human`; сводка для контрольной точки берется из
`aidlc-gate decide --bolt <id> --json`):

1. Дать еще один раунд: `aidlc-gate resume --bolt <id> --extra-round [--fix <f-id>[,<f-id>...]] --approved-by <name>`,
   не более `loop.max_extra_rounds` (по умолчанию 1) на bolt; фаза `extending-tests`. Если дополнительных раундов не
   осталось, сначала увеличьте бюджет (пункт 2).
2. Увеличить бюджет: `aidlc-gate budget --bolt <id> --add-rounds <n> --add-extra-rounds <m> --reason <text> --approved-by <name>`.
3. Принять или отложить замечания: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <name>`
   или `--kind deferred --follow-up <text>`; для замечания `critical` дополнительно нужен `--force-critical`. Затем
   `aidlc-gate resume --bolt <id> --approved-by <name>` возвращает в `deciding`.
4. Разрешить конфликт: `aidlc-gate conflict resolve --bolt <id> --conflict <c-id> --as <resolution> --approved-by <name>`.
5. Остановить bolt: `aidlc-gate abort --bolt <id> --reason <text> --approved-by <name>` устанавливает фазу `aborted` и
   `status: blocked` в `bolt.md`; дальше — `bolt-replan` или inception. `aidlc-gate init --bolt <id> --reinit`
   начинает заново и сохраняет старый каталог как `verification.aborted-<timestamp>/`.

Канал конфликтов. Если заблокированный тест противоречит историям или дизайну, роль исполнителя выполняет
`aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>` и останавливается; фаза становится
`awaiting-human`. Варианты разрешения:

| Разрешение | Результат |
|------------|-----------|
| `test-wrong` | фаза `extending-tests` с правом изменения тестового файла; следующая блокировка записывает `amendment` |
| `spec-wrong` | bolt прерывается; следующий шаг — `bolt-replan` или inception |
| `implementation-wrong` | фаза `implementing`; тест остается |

Этап 5 решает открытые рекомендательные замечания (подтвержденные medium и `not-reproduced`): исправить сейчас (один
дополнительный раунд, при необходимости с `--fix`), принять или отложить. Для завершения нужны CP-C и `aidlc-gate complete-check` с кодом
завершения `0`: фаза `reporting`, последнее решение `done`, последний зеленый шлюз пройден и его `reviewed_tree` равен
дереву, вычисленному сейчас, нет блокирующих замечаний OPEN, нет замечаний OPEN, требующих решения, каждое замечание
OPEN medium или `not-reproduced` решено человеком, нет открытого конфликта, блокировка цела. Только после этого
выполняется `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`; хук запрещает его, пока `complete-check` не
проходит.

## 13. Артефакты выполнения

```text
memory-bank/bolts/<bolt-id>/
  bolt.md
  vc-01-plan.md  vc-02-test-plan.md  vc-03-implementation-notes.md  vc-04-verification-report.md
  review-findings.md
  verification/
    .lock
    state.json  findings.json  test-lock.json  conflicts.json
    gates/red-<round>-<attempt>.json  gates/green-<round>-<attempt>.json
    round-<r>/security.json  round-<r>/functional.json  round-<r>/edge-case.json
    round-<r>/triage/<finding-id>.<lens>.json
```

`stages_completed[].artifact` для пяти этапов: `vc-01-plan.md`, `vc-02-test-plan.md`, `vc-03-implementation-notes.md`,
`review-findings.md` и `vc-04-verification-report.md`.

## 14. Сквозной пример

Пример следует сценарию `integrations/specsmd/test/e2e/fix-converges.test.ts`: одно замечание роли функционального
верификатора в раунде 1 (критерий приемки не выполнен для пустого ввода) подтверждается, воспроизводится новым тестом
в эпохе блокировки 2, исправляется и отсутствует в раунде 2. Bolt — `indexer-core-chunking` из unit `indexer-core`.

1. Спланировать bolt в inception и указать тип в `bolt.md` (или унаследовать его из `default_bolt_type`):

```yaml
---
id: indexer-core-chunking
unit: indexer-core
intent: rag-indexing
type: tdd-verified-construction-bolt
status: planned
stories: [chunk-markdown-files]
---
```

2. Начать construction в рабочей ветке bolt и зафиксировать все изменения в области bolt:

```sh
npm ci
git status --short
```

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking
```

3. Этап 1: цикл инициализируется, `vc-01-plan.md` пишется и утверждается в CP-A:

```sh
aidlc-gate init --bolt indexer-core-chunking
aidlc-gate checkpoint --bolt indexer-core-chunking --name plan --approved-by hana
aidlc-gate phase --bolt indexer-core-chunking --set test-authoring
```

4. Этап 2: роль автора тестов пишет тесты и `vc-02-test-plan.md`; красный шлюз проходит, тесты блокируются (эпоха 1)
   и утверждаются в CP-B, что устанавливает фазу `implementing`:

```sh
aidlc-gate red --bolt indexer-core-chunking
aidlc-gate lock --bolt indexer-core-chunking
aidlc-gate checkpoint --bolt indexer-core-chunking --name tests --approved-by hana
```

5. Этап 3: роль исполнителя пишет код; зеленый шлюз проходит и открывает раунд 1:

```sh
aidlc-gate green --bolt indexer-core-chunking
```

6. Этап 4, раунд 1: три роли верификаторов пишут отчеты; функциональный отчет содержит одно замечание категории
   `ac-not-met`. Прием отчетов, триаж (один вердикт `independent`: `confirm`), подсчет и решение:

```sh
aidlc-gate ingest --bolt indexer-core-chunking --round 1
aidlc-gate triage-plan --bolt indexer-core-chunking --json
aidlc-gate tally --bolt indexer-core-chunking --round 1
aidlc-gate decide --bolt indexer-core-chunking --json
```

`decide` возвращает решение `fix`, причину `open-load-bearing`, код завершения `3` и устанавливает фазу
`extending-tests`; теперь хук разрешает тестовые файлы и запрещает production-файлы.

7. Цикл исправления: роль автора тестов добавляет падающий repro-тест для пустого ввода и связывает его в `extensions`
   с `epoch: 2`; красный шлюз в режиме замечаний доказывает, что тест падает, блокировка пишет эпоху 2
   (`kind: extension`), роль исполнителя исправляет код, а зеленый шлюз открывает раунд 2:

```sh
aidlc-gate red --bolt indexer-core-chunking --findings
aidlc-gate lock --bolt indexer-core-chunking
aidlc-gate green --bolt indexer-core-chunking
```

8. Раунд 2: роли верификаторов не сообщают замечаний; прием отчетов помечает замечание FIXED (`resolution.by: gate`),
   план триажа пуст, а `decide` возвращает `done` с причиной `clean` и кодом завершения `0` (фаза `reporting`):

```sh
aidlc-gate ingest --bolt indexer-core-chunking --round 2
aidlc-gate triage-plan --bolt indexer-core-chunking --json
aidlc-gate tally --bolt indexer-core-chunking --round 2
aidlc-gate decide --bolt indexer-core-chunking --json
```

9. Этап 5: сформировать журнал, написать `vc-04-verification-report.md` по данным отчета, утвердить в CP-C и
   завершить:

```sh
aidlc-gate render --bolt indexer-core-chunking
aidlc-gate report --bolt indexer-core-chunking --json
aidlc-gate checkpoint --bolt indexer-core-chunking --name report --approved-by hana
aidlc-gate complete-check --bolt indexer-core-chunking
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking
```

Команды используют имя launcher-скрипта `aidlc-gate`; из корня репозитория это
`integrations/specsmd/bin/aidlc-gate`.

## 15. Эксплуатационные замечания

- Возобновление: выполнить `aidlc-gate status --bolt <id> --json` и следовать `next`. Хук `session-start` добавляет ту
  же сводку (bolt, фаза, раунд, число открытых блокирующих замечаний, следующий шаг) после возобновления, сжатия или
  очистки сессии.
- Хук `stop` один раз на вход в фазу не дает основной сессии остановиться, пока bolt находится в автоматической фазе
  (`implementing`, `verifying`, `triaging`, `deciding`, `extending-tests`), и называет следующую команду или
  `aidlc-gate escalate --bolt <id> --reason <text>`.
- Хуки бездействуют, если в рабочем дереве сессии нет активного проверяемого bolt.
- Защита Bash работает по возможности; для тестовых файлов последний рубеж — хеш-блокировка.
- Поведение, которое отличается от технического дизайна интента или расширяет его и документируется здесь как
  реализованное:
  1. `aidlc-hook` также пишет `state.json` (счетчик остановок и отметку `failed` в `pending_outputs`, маркер
     остановки, запись истории) под той же блокировкой `verification/.lock` атомарной записью; хук, не получивший
     блокировку за 3 секунды, ничего не пишет и разрешает остановку.
  2. `reviewed_tree` охватывает все рабочее дерево, а `memory-bank/` остается в состоянии `base_commit`.
  3. Код причины `repro-required` и рабочий набор `W` = `LB` + `RR` в строках 5-9 таблицы завершения.
  4. `decide` сам устанавливает `extending-tests` при `fix` и только читает в `awaiting-human`.
  5. Мутационное тестирование рекомендательное и не настроено; выжившие мутанты попали бы в `gate_advisory`, а не в
     журнал.
  6. Параметры команд сверх дизайна: `init --reinit`, `ingest --failed-role`, `finding accept --force-critical`,
     `expect --role refuter`.
- Калибровка ролей верификаторов на внедренных дефектах описана в [Роли верификаторов и исполнителей](roles.md).

## 16. Связанные документы

- [Роли верификаторов и исполнителей](roles.md)
- [Справочник по конфигурации](configuration.md)
- [Методология AI-DLC](../aidlc/methodology.md)
- [Вендоринг и обновление](../aidlc/vendoring.md)
- [Обзор проекта](../../../README.ru.md)
