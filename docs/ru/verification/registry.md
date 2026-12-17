# Реестр верификаторов и выбор ролей

[English](../../en/verification/registry.md)

## 1. Назначение

Реестр верификаторов делает набор ролей ревью цикла проверяемой разработки настраиваемым. Три встроенные роли
`security`, `functional` и `edge-case` зарегистрированы всегда; проект добавляет пользовательские роли в
`memory-bank/verification.yaml`, а разработчик выбирает роли, которые запускает каждый болт. Сами роли описаны в
[Роли верификаторов и исполнителей](roles.md), цикл — в [Цикл проверяемой разработки](loop.md).

## 2. Ключи реестра

Ключи `memory-bank/verification.yaml`:

| Ключ | Значение | По умолчанию |
|------|----------|--------------|
| `verifiers` | Список пользовательских ролей `{ id, agent, description }` | пусто |
| `default_roles` | Предлагаемый выбор в вопросе при планировании болта; сам по себе не применяется | `[security, functional, edge-case]` |
| `required_roles` | Роли, которые должен содержать каждый выбор | `[security]` |

Правила записи `verifiers`:

- `id` — kebab-case, не `security`, `functional`, `edge-case`, `refuter` и не `gate`; идентификаторы уникальны.
- `agent` — имя определения агента `.claude/agents/<agent>.md`; имена уникальны и отличаются от имен встроенных
  агентов.
- `description` — непустой однострочный текст.
- Неизвестные ключи отклоняются.

Пользовательская роль получает стадию модели `verify.<id>` (уровень `standard`); `memory-bank/model-selection.yaml`
может переопределить ее в разделе `stages`. У пользовательской роли нет специальных правил отчета: действует только
общая форма `aidlc-findings/v1`.

## 3. Выбор ролей для болта

Роли верификаторов болта `tdd-verified-construction-bolt` выбирает разработчик, на каждом уровне автономности, включая
`autonomous`; координатор, агент и рабочий их никогда не выбирают. `bolt-plan` задает по одному вопросу с
множественным выбором на каждый болт этого типа и предлагает зарегистрированные роли: встроенные и `id` каждой записи
`verifiers`. Роли из `required_roles` обязательны, а `default_roles` предлагается только как рекомендуемый выбор; если в
`bolt.md` нет ролей, он не применяется.

Ответ записывается в `bolt.md` как `verification.roles` и `verification.roles_selected_by` (имя разработчика):

```yaml
verification:
  roles: [security, functional]
  roles_selected_by: alice
```

Выбор должен быть непустым, содержать только зарегистрированные роли и каждую роль из `required_roles`.
`tdd-verified-construction-bolt`, в чьем `bolt.md` нет `verification.roles` или `verification.roles_selected_by`, либо
чей `roles_selected_by` пуст или равен одному из `coordinator`, `agent`, `worker`, `auto`, `default` (сравнение без
учета регистра после обрезки пробелов), не проходит `aidlc-gate init` до записи чего-либо; сообщение называет
отсутствующий ключ и говорит, что роли выбирает разработчик при планировании болта; `verification/state.json` не
создается.

При корректном выборе `init` сохраняет роли и `roles_selected_by` в снимке `verification/state.json`, поэтому
запущенный болт сохраняет выбор, с которым стартовал; последующее изменение `bolt.md` или конфигурации проекта не меняет
запущенный цикл. `expect`, `ingest` и `status` используют выбранные роли, а `status` печатает селектора рядом со
списком верификаторов (`verifiers: security, functional (selected by alice)`); этап проверки запускает по одному
запуску на каждую выбранную роль. Лимит `verifiers_per_bolt` применяется координатором к выбранным ролям. Болт,
добавленный в план или выделенный во время конструирования, получает тот же вопрос до `aidlc-run start`.

## 4. Обязательные роли

`required_roles` защищает от выбора, который отбрасывает обязательное ревью. При значении по умолчанию `[security]`
болт, выбравший только `functional`, отклоняется при `init`. Проект, которому нужен `functional` в каждом болте,
задает `required_roles: [security, functional]`.

## 5. Навык aidlc-verifier-create

Навык `.claude/skills/aidlc-verifier-create/SKILL.md` создает верификатор:

1. Спрашивает id, область проверки, что считается замечанием, планку доказательств и уровень модели.
2. Отклоняет id, который не в kebab-case, совпадает со встроенной, зарезервированной или зарегистрированной ролью,
   либо у которого уже есть определение агента; существующее определение никогда не перезаписывается.
3. Пишет `.claude/agents/aidlc-<id>-verifier.md` со структурой разделов `aidlc-verifier-protocol`, выводом
   `aidlc-findings/v1` и инструментами `Read, Grep, Glob, Bash, Write`.
4. Добавляет запись в `verifiers` и по запросу `verify.<id>` в `stages` файла `memory-bank/model-selection.yaml`.
5. Запускает `aidlc-gate verifier check --id <id>` и показывает результат.

## 6. Пример

Добавление роли `performance`.

`memory-bank/verification.yaml`:

```yaml
verifiers:
  - { id: performance, agent: aidlc-performance-verifier, description: "Performance review" }
default_roles: [security, functional, edge-case]
required_roles: [security]
```

`memory-bank/model-selection.yaml` (необязательно):

```yaml
stages:
  verify.performance: { tier: deep }
```

Проверка:

```text
$ aidlc-gate verifier check --id performance
verifier performance: registry entry, agent definition and model stage are in place
```

Выбор роли для одного болта в `bolt.md`:

```yaml
verification:
  roles: [security, performance]
  roles_selected_by: alice
```

## 7. Эксплуатационные заметки

- Зарегистрированный верификатор без определения агента или стадии модели не проходит `aidlc-gate verifier check`;
  запускайте проверку после каждого изменения реестра.
- Удаление роли из реестра не меняет снимок запущенного болта.
- Снимок, записанный до появления `roles_selected_by`, по-прежнему читается; `status` печатает его роли без селектора.
