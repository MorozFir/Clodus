#!/bin/sh
# EN: One-command installation of the toolkit: clones or updates the source checkout, builds the installer and runs
# EN: `clodus install --from-source` in the directory the script was started from. Inside a git repository this installs
# EN: the system scope and the project scope; outside one only the system scope.
# EN:
# EN: Usage: curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh
# EN:        curl -fsSL .../bootstrap.sh | sh -s -- [clodus install options]
# EN: Environment: CLODUS_REF (git ref to install, default main), CLODUS_SRC_DIR (source checkout, default
# EN:   $XDG_DATA_HOME/clodus/src or $HOME/.local/share/clodus/src), CLODUS_REPO_URL (repository address).
# EN: Exit codes: 3 missing prerequisite; otherwise the exit code of the failed step or of `clodus install`.
# RU: Установка инструментария одной командой: клонирует или обновляет исходники, собирает установщик и запускает
# RU: `clodus install --from-source` в каталоге, из которого запущен скрипт. Внутри git-репозитория устанавливаются
# RU: системный и проектный уровни; вне его только системный.
# RU:
# RU: Использование: curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh
# RU:                curl -fsSL .../bootstrap.sh | sh -s -- [опции clodus install]
# RU: Окружение: CLODUS_REF (git-ссылка для установки, по умолчанию main), CLODUS_SRC_DIR (каталог исходников, по
# RU:   умолчанию $XDG_DATA_HOME/clodus/src или $HOME/.local/share/clodus/src), CLODUS_REPO_URL (адрес репозитория).
# RU: Коды выхода: 3 нет зависимости; иначе код выхода упавшего шага или `clodus install`.
set -eu

repo_url=${CLODUS_REPO_URL:-https://github.com/MorozFir/Clodus.git}
ref=${CLODUS_REF:-main}
data_home=${XDG_DATA_HOME:-$HOME/.local/share}
src_dir=${CLODUS_SRC_DIR:-$data_home/clodus/src}
start_dir=$(pwd)

# EN: Prints a message with the script prefix to stderr.
# RU: Печатает сообщение с префиксом скрипта в stderr.
say() {
	printf 'clodus bootstrap: %s\n' "$*" >&2
}

# EN: Checks the prerequisites and exits with code 3 listing every missing one.
# RU: Проверяет зависимости и завершает работу с кодом 3, перечислив все отсутствующие.
check_prerequisites() {
	missing=''
	for tool in git node npm go; do
		command -v "$tool" >/dev/null 2>&1 || missing="$missing $tool"
	done
	if [ -n "$missing" ]; then
		say "missing prerequisites:$missing (needs git, Node >= 20.19 with npm, Go)"
		exit 3
	fi
}

# EN: Clones the checkout at the ref, or moves an existing checkout to the ref.
# RU: Клонирует исходники на ссылке или переводит существующий каталог на ссылку.
fetch_source() {
	if [ -d "$src_dir/.git" ]; then
		say "updating $src_dir to $ref"
		git -C "$src_dir" fetch --quiet --depth 1 origin "$ref"
		git -C "$src_dir" checkout --quiet --force FETCH_HEAD
	else
		say "cloning $repo_url ($ref) into $src_dir"
		mkdir -p "$(dirname "$src_dir")"
		git clone --quiet --depth 1 --branch "$ref" "$repo_url" "$src_dir"
	fi
}

# EN: Installs the dependencies and builds the toolkit packages.
# RU: Устанавливает зависимости и собирает пакеты инструментария.
build() {
	say "building in $src_dir"
	(
		cd "$src_dir"
		npm ci --no-audit --no-fund --loglevel=error
		npm run build --silent -w integrations/specsmd
		npm run build --silent -w integrations/installer
	)
}

check_prerequisites
fetch_source
build
say "running clodus install in $start_dir"
cd "$start_dir"
installer="$src_dir/integrations/installer/dist/cli/main.js"
# EN: Under `curl | sh` stdin is the script itself, so confirmations would read end of input and decline;
# EN: the terminal is used for stdin when one can be opened.
# RU: При `curl | sh` stdin - это сам скрипт, и подтверждения прочитали бы конец ввода и отказали;
# RU: если терминал можно открыть, stdin берется из него.
if (: </dev/tty) 2>/dev/null; then
	exec node "$installer" install --from-source "$@" </dev/tty
fi
exec node "$installer" install --from-source "$@"
