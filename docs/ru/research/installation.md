# Установка

[English](../../en/research/installation.md)

Инструментарий целиком, включая бинарный файл `clodus` и регистрации MCP, устанавливается командой
`npx clodus install`; см. [Установка](../install/README.md). Эта страница описывает автономный поток
`scripts/install.sh`.

## 1. Предварительные требования

| Что нужно | Когда |
|-----------|-------|
| Go | `scripts/install.sh` собирает `clodus` из репозитория (режим по умолчанию) |
| `curl` или `wget`, `sha256sum` или `shasum`, `tar` | `scripts/install.sh --from-release` |
| Docker с плагином compose | управляемый SearXNG (`--searxng managed`) |
| `gh` | необязательно: читает токен GitHub командой `gh auth token` |
| `claude` и/или `codex` в пути | регистрируемые клиенты (`clodus setup --check` сообщает о них) |

## 2. `scripts/install.sh`

Скрипт устанавливает бинарный файл, затем запускает `clodus setup` со всеми оставшимися аргументами. Сам он не выбирает
ни провайдеров, ни сервисы, ни клиентов.

```sh
scripts/install.sh [--bin-dir КАТАЛОГ] [--from-release [--version ТЕГ]] [--] [аргументы clodus setup]
```

| Опция или переменная | Значение |
|----------------------|----------|
| `--bin-dir КАТАЛОГ`, `CLODUS_BIN_DIR` | Каталог для бинарного файла; по умолчанию `$HOME/.local/bin` |
| `--from-release` | Скачать `clodus_<os>_<arch>.tar.gz` по адресу релиза вместо сборки; проверяет SHA-256 из `checksums.txt`; помещает `agents/` и `deploy/` в `$XDG_DATA_HOME/clodus` (по умолчанию `$HOME/.local/share/clodus`) |
| `--version ТЕГ` | Тег релиза для `--from-release`; по умолчанию последний релиз |
| `CLODUS_RELEASE_BASE_URL` | Переопределяет адрес релиза |
| `--` | Все, что после него, передается в `clodus setup` без изменений |

Коды завершения: 2 ошибка использования или окружения, 3 нет зависимости, 4 платформа не поддерживается, 5 ошибка
контрольной суммы.

Без `--from-release` бинарный файл собирается командой `go build ./cmd/clodus`, а `clodus setup` читает `agents/` и
`deploy/` из репозитория. Платформы установки из релиза: Linux и macOS, amd64 и arm64.

## 3. `clodus setup`

`clodus setup` спрашивает перечисленные ниже варианты, применяет их и печатает измененные файлы. Команда
идемпотентна: повторный запуск с теми же ответами ничего не меняет.

| Выбор | Значения |
|-------|----------|
| SearXNG | `none`, `managed` (контейнер из `deploy/compose.yaml`) или URL существующего экземпляра |
| Провайдеры | `arxiv`, `deepwiki`, `context7`, `github-search` |
| Источник ключа для провайдера с ключом | Context7: `env`, `prompt`, `skip`; GitHub: `env`, `gh`, `skip` |
| Клиенты | `claude`, `codex` |

Интерактивный запуск (без флагов): по одному вопросу в строке на стандартном вводе. Неинтерактивный запуск: `--yes`
вместе с источником ответов — либо `--answers FILE`, либо флаги `--searxng`, `--providers` и `--clients`.

```sh
clodus setup --clients claude --searxng managed --providers arxiv,deepwiki,context7,github-search --yes
clodus setup --answers answers.yaml --yes
```

Флаги:

| Флаг | Значение |
|------|----------|
| `--answers FILE` | Файл ответов (ниже) |
| `--yes` | Не задавать вопросов; требует источник ответов |
| `--searxng VALUE` | `none`, `managed` или URL экземпляра |
| `--allow-public-searxng` | Разрешить хост SearXNG, который не является loopback или частным |
| `--providers LIST` | Id провайдеров через запятую |
| `--clients LIST` | Клиенты через запятую |
| `--check` | Сообщить состояние каждого компонента; ничего не пишет и не запускает; завершается с ошибкой, если компонент не в порядке |
| `--json` | Вместе с `--check`: напечатать отчет в JSON |
| `--purge-credentials` | Удалить записи keychain провайдеров, исключенных из выбора |
| `--source DIR` | Каталог с `agents/` и `deploy/`; по умолчанию корень проекта, если там есть `agents/researcher/agent.yaml`, иначе `$XDG_DATA_HOME/clodus` |
| `--root DIR` | Корень проекта; по умолчанию `.` |
| `--codex-config PATH` | Файл конфигурации Codex; по умолчанию `$CODEX_HOME/config.toml`, иначе `$HOME/.codex/config.toml` |
| `--binary NAME` | Имя или путь бинарного файла, записываемые в регистрацию клиента; по умолчанию `clodus` |

### Файл ответов

```yaml
version: 1
searxng:
  mode: managed        # none | managed | external
  # url: http://127.0.0.1:18080   # обязателен для external
  # allow_public: false           # только для external
providers: [arxiv, deepwiki, context7, github-search]
credentials:
  context7: env        # env | prompt | skip
  github-search: gh    # env | gh | skip
clients: [claude]
```

Файл (не более 64 КиБ) читается строго: неизвестные ключи, неверная версия или id вне каталога отклоняются. Ключи,
введенные в интерактивном диалоге, никогда не читаются из файла и не записываются в файл.

### Что меняет запуск

| Цель | Изменение |
|------|-----------|
| `.clodus/config.yaml` | Секция `research`: `providers`, `order` по классам, `limits` и, если выбран SearXNG, `searxng`. Остальные ключи и комментарии сохраняются |
| `.mcp.json` | Claude Code: сервер `clodus` = `clodus serve --mcp` (stdio); другие серверы сохраняются |
| `.claude/agents/researcher.md` | Форма researcher для Claude Code |
| `config.toml` Codex | Таблица `[mcp_servers.clodus]` с `command` и `args`; однократная резервная копия `config.toml.clodus.bak` записывается перед первым изменением |
| `.codex/researcher/SKILL.md` | Форма researcher для Codex CLI |

Порядок работы: проверка предусловий (Docker для управляемого SearXNG), запуск SearXNG и проверка его состояния, ключи,
регистрация клиентов, в конце файл конфигурации. Неудачная проверка состояния останавливает запуск до записи ключей и
файлов.

## 4. Каталог провайдеров

| Id | Классы | Секрет | Опубликованное ограничение, применяемое по умолчанию |
|----|--------|--------|--------------------------------------------------------|
| `arxiv` | paper | нет | 1 запрос в 3 с |
| `deepwiki` | docs, code | нет | 60 за 60 с (не опубликовано, консервативное значение) |
| `context7` | docs | бесплатный ключ | 60 за 60 с и 32 в сутки (бесплатный тариф, 1000 вызовов в месяц) |
| `github-search` | code | необязательный токен | 10 за 60 с (ограничение поиска без аутентификации) |
| `searxng` (сервис) | web, docs, paper | нет | нет (self-hosted) |

## 5. Ключи

Только бесплатные ключи. Секрет читается сначала из переменной окружения `CLODUS_<NAME>`, затем из системного хранилища
ключей (keychain, сервис `clodus`).

| Провайдер | Имя секрета | Переменная окружения | Обязателен |
|-----------|-------------|----------------------|------------|
| `context7` | `context7-api-key` | `CLODUS_CONTEXT7_API_KEY` | да: без него провайдер отключен (`no-credential`); ключ — бесплатный ключ Context7 |
| `github-search` | `github-token` | `CLODUS_GITHUB_TOKEN` | нет: без токена поиск работает под меньшим ограничением без аутентификации |

- `prompt` сохраняет введенный ключ в keychain. Если keychain недоступен, setup печатает переменную, которую нужно
  задать, и продолжает работу.
- `gh` сохраняет вывод `gh auth token`.
- Ключ не попадает ни в файл, ни в журнал, ни в вывод, ни в текст ошибки. Файл конфигурации принимает секреты только в
  виде ссылок `cred:<name>`.
- `clodus config --check` сообщает, доступен ли keychain. `clodus setup --check` сообщает о каждом секрете: `ok`, если он
  задан в окружении или хранится в keychain, иначе `missing` (отсутствие токена GitHub — это `ok`).

## 6. Self-hosted SearXNG

SearXNG — единственный сервис релиза. Он запускается только с профилем compose `searxng`:

```sh
docker compose -f deploy/compose.yaml --profile searxng up -d --wait searxng
```

`clodus setup --searxng managed` выполняет эту команду (ограничение времени 3 минуты), затем проверяет экземпляр.

- Образ `searxng/searxng:2026.10.15-b00212a83` закреплен на теге версии.
- Контейнер использует сеть хоста (`network_mode: host`), поэтому его исходящий трафик идет по маршрутам и правилам
  firewall хоста, включая VPN. В Docker Desktop нужно включить host networking.
- Сервер слушает только `127.0.0.1:18080`; значение `research.searxng.base_url` по умолчанию —
  `http://127.0.0.1:18080`. По умолчанию экземпляр доступен только локально.
- `deploy/searxng/settings.yml` монтируется только для чтения: JSON-вывод включен, limiter и прокси изображений
  выключены, включены Bing и Yahoo, движки, отклоняющие автоматические запросы, выключены.
- Проверка состояния контейнера выполняет JSON-поиск, поэтому `healthy` означает, что формат JSON включен и движки
  отвечают. Первый запуск может занять около 40 с, если внешние DNS-запросы при загрузке образа истекают по времени.
- Остановка: `docker compose -f deploy/compose.yaml --profile searxng down`.

Существующий экземпляр подключается через `--searxng URL`. URL должен быть http или https, не должен содержать учетных
данных и должен указывать на loopback или частный хост; любой другой хост требует `--allow-public-searxng`
(`allow_public: true`). Экземпляр должен отдавать JSON (`json` в `search.formats` его `settings.yml`); если это не так,
проверка состояния сообщит об этом.

## 7. Проверка

```sh
clodus setup --check            # бинарный файл, SearXNG, ключи, клиенты
clodus setup --check --json
clodus agent check              # отображенные формы клиентов равны каноническому определению
clodus research web-search "sqlite maximum database size" --limit 3
```
