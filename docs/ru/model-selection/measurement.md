# Измерение стоимости и качества

[English](../../en/model-selection/measurement.md)

## 1. Назначение

Процедура проверяет две бизнес-цели выбора моделей на фиксированном эталонном наборе bolt: поставляемые значения по
умолчанию стоят не менее чем на 25% дешевле, чем запуск каждой стадии на уровне `deep`, а качество работы не ниже.
Каждый эталонный bolt проигрывается дважды от своей базовой ревизии, один раз с назначением «все `deep`» и один раз со
значениями по умолчанию, а записи запуска обоих повторных прогонов сравниваются командой `aidlc-models report`.
Процедура выполняется в фазе Operations intent; эта страница ее определяет. Используемые команды и файлы описаны в
[Выбор моделей](guide.md) и [Справочник по конфигурации](configuration.md).

## 2. Цели и пороги

| Цель | Мера | Порог прохождения |
|------|------|-------------------|
| Меньшая стоимость | `C_defaults` = сумма `totals.cost_usd` трех повторных прогонов `defaults`; `C_deep` = то же для трех повторных прогонов `deep` | `C_defaults <= 0.75 * C_deep` (стоимость -25% или лучше) |
| Меньшая стоимость, проверка пересчетом | `aidlc-models report --bolt <id> --baseline deep` каждого повторного прогона `defaults`: сумма `actual_usd` против суммы `baseline_usd` | разница не более `-25%`; записывается рядом с измеренным результатом |
| Без потери качества: полнота (recall) верификаторов | Полнота внесенных дефектов ролей `security`, `functional` и `edge-case` на калибровочном корпусе с моделями, которые назначают значения по умолчанию | не ниже базового отчета `memory-bank/verification-calibration/reports/2026-10-08-calibration.md`: security 0.83 (5/6), functional 1.00 (4/4), edge-case 1.00 (5/5) |
| Без потери качества: первый раунд | Раунды проверки эталонного bolt высокой сложности | если повторный прогон `deep` достигает решения `done` в раунде 1, то повторный прогон `defaults` тоже |
| Полнота данных | `totals.price_unknown` и список `usage unknown` отчета каждого повторного прогона | `price unknown 0`; у каждой записи `verify.*` есть расход; стадия с неизвестным расходом неизвестна в обоих повторных прогонах bolt; иначе повторный прогон выполняется заново |

Цель по стоимости определяет измеренное сравнение. Если оно и проверка пересчетом расходятся в оценке прохождения,
записываются оба значения и причина (разное число токенов двух назначений).

Расход записывается автоматически для запусков ролей `aidlc-*` (`aidlc-hook subagent-stop` читает их транскрипты);
остальные делегированные стадии (`construction.tdd.plan`, `construction.tdd.report`) несут расход, только если его
сообщает их исполнитель. Записи без расхода одинаково исключаются из итогов обоих назначений и перечисляются как
неизмеренные. Токены самой оркестрирующей сессии не записываются и в сравнение не входят.

## 3. Эталонные bolt

Три bolt типа `tdd-verified-construction-bolt` из intent `researcher-agent`, по одному на каждый уровень сложности, чтобы
были задействованы все роли проверки и все столбцы сопоставлений стадий. Их результат — код на Go и скрипты в `cmd/`,
`internal/`, `scripts/` и `deploy/`, вне пакета инструментария `integrations/specsmd/`; поэтому повторный прогон может
использовать команды и поток AI-DLC измеряемой ревизии без изменения кода продукта bolt.

| Bolt | Оценки upstream | Уровень | Базовая ревизия | Состояние |
|------|-----------------|---------|-----------------|-----------|
| `research-gateway-fetch-charset` | 2+1+1+2 = 6 | `low` | `9f5159a` | завершен |
| `research-gateway-routing` | 3+2+2+2 = 9 | `medium` | `a68d99f` | завершен |
| `research-installer-setup` | 3+2+3+3 = 11 | `high` | родитель его первого коммита `in-progress` | запланирован; измеряется после завершения в своем intent |

Базовая ревизия bolt — родитель первого коммита, который устанавливает `status: in-progress` в его `bolt.md`:

```sh
start=$(git log --reverse --format=%H -S'status: in-progress' -- memory-bank/bolts/<bolt-id>/bolt.md | head -1)
git rev-parse --short "$start^"
```

Уровни взяты по рубрике без флагов риска; повторный прогон флаги не устанавливает.

## 4. Назначения

| Назначение | Блок `models` проигрываемого `bolt.md` | Эффект |
|------------|-----------------------------------------|--------|
| `deep` | уровень из `aidlc-models complexity`, `pin: { tier: deep }` | Каждая стадия разрешается в уровень `deep`; пин без `stages` применяется к каждой стадии |
| `defaults` | уровень из `aidlc-models complexity`, `pin: null` | Каталог и правила проекта измеряемой ревизии |

Оба назначения используют одну измеряемую ревизию, одного клиента, одну настройку исполнителя, один обнаруженный
профиль и одну таблицу цен. Два завершенных bolt содержат устаревшее поле `executor: sonnet`; в обоих повторных прогонах
оно удаляется, чтобы не читаться как пин и не сравниваться с `models.pin`. Персональные настройки оператора задают
только `client` и `executor`: без `stages`, `tiers`, `clients`, `available_models` и `unavailable_models`, так как они
изменили бы назначение. Правила проекта не должны задавать `max_tier` ниже `deep` для стадии эталонных bolt; пометка
`clamped:` в записи `deep` делает повторный прогон недействительным.

## 5. Подготовка worktree

Предпосылки: измеряемая ревизия `<rev>` (ревизия `dev`, содержащая выбор моделей), обнаруженный профиль клиента с
кандидатом для каждого уровня, цена для каждой обнаруженной модели, выполненный вход клиента, Node.js и npm, Go и
`golangci-lint` для продукта эталонных bolt и временный каталог `<scratch>` вне репозитория.

По одному отсоединенному worktree на назначение и bolt (всего шесть); из них ничего не коммитится, не сливается и не
отправляется:

```sh
for bolt in research-gateway-fetch-charset research-gateway-routing research-installer-setup; do
  base=<base revision of the bolt>
  for assignment in deep defaults; do
    wt=<scratch>/$assignment--$bolt
    git worktree add --detach "$wt" "$base"
    git -C "$wt" checkout <rev> -- .specsmd .claude integrations/specsmd package.json package-lock.json \
      vitest.config.ts memory-bank/model-selection.yaml
    (cd "$wt" && npm ci)
  done
done
```

`checkout` накладывает инструментарий, поток AI-DLC, определения ролей, подключение хуков и правила проекта измеряемой
ревизии поверх базовой ревизии. Код продукта, его тесты, `go.mod`, `memory-bank/verification.yaml` (профиль `go`
продукта) и файлы планирования bolt остаются на базовой ревизии.

В каждом worktree подготовьте `bolt.md` и персональные настройки:

```sh
cd <scratch>/<assignment>--<bolt>
sed -i '/^executor: /d' memory-bank/bolts/<bolt>/bolt.md
integrations/specsmd/bin/aidlc-models complexity --bolt <bolt>
printf 'schema: aidlc-models-local/v1\nclient: claude-code\nexecutor: auto\n' > memory-bank/model-selection.local.yaml
```

Для назначения `deep` замените `pin: null` на `pin: { tier: deep }` в блоке `models` файла `bolt.md`. Затем проверьте
назначение до начала повторного прогона; каждая неинтерактивная стадия должна показывать ожидаемый уровень:

```sh
integrations/specsmd/bin/aidlc-models doctor
integrations/specsmd/bin/aidlc-models resolve --stage verify.implementer --bolt <bolt>
```

## 6. Запуск

1. В каждом worktree запустите bolt из запланированного состояния потоком разработки измеряемой ревизии:
   `/specsmd-construction-agent --unit=<unit> --bolt-id=<bolt>`. Запуск bolt замораживает назначение
   (`models/assignment.json`); каждая делегированная стадия и каждый запуск роли добавляют запись в
   `memory-bank/bolts/<bolt>/model-runs.jsonl`. Повторный прогон запускает bolt на одном и том же бэкенде исполнения в обоих назначениях
   (`aidlc-run start --backend <backend>`), чтобы ни одна стадия не выполнялась в сессии в одном назначении и на другом
   исполнителе в другом.
2. Пропустите git-шаги навыков bolt (`aidlc-git bolt start`, коммиты стадий, `integrate`): повторный прогон остается в
   своем отсоединенном worktree.
3. Подтверждайте каждую контрольную точку рекомендованным вариантом, одинаково в обоих назначениях; не редактируйте
   правила, персональные настройки и замороженное назначение во время повторного прогона.
4. Повторный прогон, остановившийся по причине вне делегированной работы (отсутствие инструмента, сбой сети, лимит
   использования), отбрасывается и запускается заново из нового worktree; повторный прогон, завершившийся эскалацией
   цикла, сохраняется и учитывается.
5. После завершения bolt сохраните отчет и исходные файлы:

```sh
mkdir -p <scratch>/results
integrations/specsmd/bin/aidlc-models report --bolt <bolt> --baseline deep --json \
  > <scratch>/results/<assignment>--<bolt>.json
integrations/specsmd/bin/aidlc-models report --bolt <bolt> --baseline deep \
  > <scratch>/results/<assignment>--<bolt>.txt
cp memory-bank/bolts/<bolt>/model-runs.jsonl <scratch>/results/<assignment>--<bolt>.model-runs.jsonl
cp -r memory-bank/bolts/<bolt>/verification <scratch>/results/<assignment>--<bolt>.verification
```

## 7. Отчет и оценка стоимости

Текстовый отчет имеет такой вид (заполнители в угловых скобках, таблицы стоимости сокращены):

```text
totals: runs <n> | input <tokens> | output <tokens> | cost <usd> | price unknown <n>

by stage
  <stage> | runs <n> | input <tokens> | cache write <tokens> | cache read <tokens> | output <tokens> | cost <usd>

by tier
  ...

by model
  ...

baseline: tier deep, model <model>
  baseline cost <usd>
  actual cost <usd>
  difference <usd> (<percent>%)

quality
  <bolt>: gates green <n> passed <n> failed, red <n> passed <n> failed; rounds <n>; escalations <n>; confirmed findings <n>; findings <status> <n>, ...
```

Оценка:

1. Проверьте каждый отчет по строке «Полнота данных» раздела 2; иначе выполните повторный прогон заново.
2. `C_deep` и `C_defaults` — суммы `report.totals.cost_usd` JSON-отчетов каждого назначения.
3. Снижение стоимости = `1 - C_defaults / C_deep`; цель выполнена при `0.25` и более.
4. Проверка пересчетом: суммы `report.baseline.actual_usd` и `report.baseline.baseline_usd` по трем отчетам
   `defaults`; разница в процентах = `(actual - baseline) / baseline * 100`.
5. Если снижение стоимости лежит в пределах 5 пунктов от порога, выполните оба назначения каждого bolt еще раз и
   используйте среднее двух запусков.

## 8. Оценка качества

1. Полнота верификаторов. Возьмите модели `verify.security-verifier`, `verify.functional-verifier` и
   `verify.edge-case-auditor` из `models/assignment.json` трех повторных прогонов `defaults`. Для каждой роли, чья
   назначенная модель отличается от значения `model:` в определении роли (модель базовой калибровки), выполните
   калибровку этой роли с этой моделью во временном worktree измеряемой ревизии: задайте `model:` файла
   `.claude/agents/aidlc-<role>.md` равным назначенной модели, затем запустите стенд с собственной датой:

```sh
node memory-bank/verification-calibration/tools/calibrate.mjs run --date <YYYY-MM-DD> --scratch <scratch>/calibration \
  --roles <role> --runs 1,2,3 --parallel 2
node memory-bank/verification-calibration/tools/calibrate.mjs score --date <YYYY-MM-DD>
node memory-bank/verification-calibration/tools/calibrate.mjs report --date <YYYY-MM-DD>
```

   Полнота каждой роли не должна быть ниже, чем в отчете 2026-10-08. Роль, чья назначенная модель совпадает с моделью ее
   определения, сохраняет базовый результат.
2. Первый раунд. В отчетах повторных прогонов `research-installer-setup` сравните значение `rounds` и итоговое решение
   в `verification/state.json`: если повторный прогон `deep` завершен решением `done` в раунде 1, то повторный прогон
   `defaults` должен быть `done` в раунде 1.
3. Запишите остальные сигналы качества всех повторных прогонов (результаты шлюзов, эскалации, подтвержденные
   замечания) рядом друг с другом; они не определяют цель, но объясняют неудачу.

## 9. Результат

Operations записывает датированный отчет в `memory-bank/operations/` со следующим: измеряемая ревизия, клиент и его
обнаруженный профиль, таблица цен, базовая ревизия каждого bolt, шесть файлов отчета, `C_deep`, `C_defaults`, снижение
стоимости, проверка пересчетом, таблица полноты по ролям с датами калибровки, результат первого раунда, отброшенные
повторные прогоны с причинами и вердикт по каждой цели. Worktree повторных прогонов затем удаляются командой
`git worktree remove`; их файлы не коммитятся.

## 10. Связанные документы

- [Выбор моделей](guide.md)
- [Справочник по конфигурации](configuration.md)
- [Роли верификаторов и исполнителей, калибровка](../verification/roles.md#7-калибровка)
- [Цикл проверяемой разработки](../verification/loop.md)
