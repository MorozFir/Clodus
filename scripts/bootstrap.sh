#!/bin/sh
# EN: One-command installation of the toolkit. Installs what is missing (git, curl, tar through the OS package manager;
# EN: Node.js >= 20.19 and Go from their official archives with checksum verification), clones or updates the source
# EN: checkout, builds it and runs `clodus install --from-source --yes` in the directory the script was started from.
# EN: Inside a git repository this installs the system scope and the project scope; outside one only the system scope.
# EN:
# EN: Usage: curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh
# EN:        curl -fsSL .../bootstrap.sh | sh -s -- [clodus install options]
# EN: Environment: CLODUS_REF (git ref to install, default main), CLODUS_SRC_DIR (source checkout, default
# EN:   $XDG_DATA_HOME/clodus/src or $HOME/.local/share/clodus/src), CLODUS_REPO_URL (repository address),
# EN:   CLODUS_BIN_DIR (bin directory, default $HOME/.local/bin).
# EN: Exit codes: 3 missing prerequisite that cannot be installed, 4 unsupported platform, 5 checksum failure;
# EN:   otherwise the exit code of the failed step or of `clodus install`.
# RU: Установка инструментария одной командой. Ставит недостающее (git, curl, tar через пакетный менеджер ОС; Node.js
# RU: >= 20.19 и Go из официальных архивов с проверкой контрольной суммы), клонирует или обновляет исходники, собирает
# RU: их и запускает `clodus install --from-source --yes` в каталоге, из которого запущен скрипт. Внутри
# RU: git-репозитория устанавливаются системный и проектный уровни; вне его только системный.
# RU:
# RU: Использование: curl -fsSL https://raw.githubusercontent.com/MorozFir/Clodus/main/scripts/bootstrap.sh | sh
# RU:                curl -fsSL .../bootstrap.sh | sh -s -- [опции clodus install]
# RU: Окружение: CLODUS_REF (git-ссылка для установки, по умолчанию main), CLODUS_SRC_DIR (каталог исходников, по
# RU:   умолчанию $XDG_DATA_HOME/clodus/src или $HOME/.local/share/clodus/src), CLODUS_REPO_URL (адрес репозитория),
# RU:   CLODUS_BIN_DIR (каталог bin, по умолчанию $HOME/.local/bin).
# RU: Коды выхода: 3 недостающая зависимость, которую нельзя установить, 4 платформа не поддерживается, 5 ошибка
# RU:   контрольной суммы; иначе код выхода упавшего шага или `clodus install`.
set -eu

repo_url=${CLODUS_REPO_URL:-https://github.com/MorozFir/Clodus.git}
ref=${CLODUS_REF:-main}
data_home=${XDG_DATA_HOME:-$HOME/.local/share}
home_dir=$data_home/clodus
src_dir=${CLODUS_SRC_DIR:-$home_dir/src}
bin_dir=${CLODUS_BIN_DIR:-$HOME/.local/bin}
start_dir=$(pwd)
path_before=":$PATH:"
packages_updated=''

# EN: Prints a message with the script prefix to stderr.
# RU: Печатает сообщение с префиксом скрипта в stderr.
say() {
	printf 'clodus bootstrap: %s\n' "$*" >&2
}

# EN: Prints an error and exits with the given code.
# RU: Печатает ошибку и завершает работу с заданным кодом.
die() {
	code=$1
	shift
	say "$*"
	exit "$code"
}

# EN: Runs a command as root: directly for root, through sudo otherwise.
# RU: Запускает команду от root: напрямую для root, иначе через sudo.
as_root() {
	if [ "$(id -u)" = 0 ]; then
		"$@"
	elif command -v sudo >/dev/null 2>&1; then
		sudo "$@"
	else
		die 3 "root rights needed for: $* (no sudo)"
	fi
}

# EN: Installs OS packages through apt-get, dnf or brew.
# RU: Устанавливает пакеты ОС через apt-get, dnf или brew.
pkg_install() {
	say "installing $* through the OS package manager"
	if command -v apt-get >/dev/null 2>&1; then
		if [ -z "$packages_updated" ]; then
			as_root apt-get update -qq
			packages_updated=1
		fi
		as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$@" >/dev/null
	elif command -v dnf >/dev/null 2>&1; then
		as_root dnf install -y -q "$@"
	elif command -v brew >/dev/null 2>&1; then
		brew install "$@"
	else
		die 3 "missing $* and no package manager (apt-get, dnf, brew); install them and run again"
	fi
}

# EN: Downloads a URL to a file.
# RU: Скачивает адрес в файл.
fetch() {
	if command -v curl >/dev/null 2>&1; then
		curl -fsSL "$1" -o "$2"
	else
		wget -q -O "$2" "$1"
	fi
}

# EN: Prints the SHA-256 of a file.
# RU: Печатает SHA-256 файла.
sha256_of() {
	if command -v sha256sum >/dev/null 2>&1; then
		sha256sum "$1" | cut -d ' ' -f 1
	else
		shasum -a 256 "$1" | cut -d ' ' -f 1
	fi
}

# EN: Fails with code 5 when the file does not have the expected SHA-256.
# RU: Завершает работу с кодом 5, если SHA-256 файла не совпадает с ожидаемым.
verify_sha256() {
	actual=$(sha256_of "$1")
	[ "$actual" = "$2" ] || die 5 "checksum mismatch for $1: expected $2, got $actual"
}

# EN: Sets os and arch for the archive names; exits with code 4 on an unsupported platform.
# RU: Задает os и arch для имен архивов; завершает работу с кодом 4 на неподдерживаемой платформе.
detect_platform() {
	case $(uname -s) in
	Linux) os=linux ;;
	Darwin) os=darwin ;;
	*) die 4 "unsupported operating system $(uname -s)" ;;
	esac
	case $(uname -m) in
	x86_64 | amd64) arch=amd64 ;;
	aarch64 | arm64) arch=arm64 ;;
	*) die 4 "unsupported architecture $(uname -m)" ;;
	esac
}

# EN: Installs git, tar and curl (or wget) when they are missing.
# RU: Устанавливает git, tar и curl (или wget), если их нет.
ensure_base_tools() {
	missing=''
	command -v git >/dev/null 2>&1 || missing="$missing git"
	command -v tar >/dev/null 2>&1 || missing="$missing tar"
	command -v gzip >/dev/null 2>&1 || missing="$missing gzip"
	if ! command -v curl >/dev/null 2>&1 && ! command -v wget >/dev/null 2>&1; then
		missing="$missing curl"
	fi
	if [ -n "$missing" ]; then
		# shellcheck disable=SC2086
		pkg_install $missing ca-certificates
	fi
}

# EN: True when node is present and at least 20.19.
# RU: Истина, если node есть и его версия не ниже 20.19.
node_ok() {
	command -v node >/dev/null 2>&1 &&
		node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||(a===20&&b>=19)?0:1)' 2>/dev/null
}

# EN: Installs the latest Node.js 22 from nodejs.org into the data directory and links node, npm and npx into the bin
# EN: directory, when node is missing or older than 20.19.
# RU: Устанавливает последний Node.js 22 с nodejs.org в каталог данных и связывает node, npm и npx с каталогом bin,
# RU: если node нет или он старше 20.19.
ensure_node() {
	node_ok && return 0
	node_arch=$arch
	[ "$arch" = amd64 ] && node_arch=x64
	base=https://nodejs.org/dist/latest-v22.x
	work=$(mktemp -d)
	fetch "$base/SHASUMS256.txt" "$work/sums"
	line=$(grep " node-v[0-9.]*-$os-$node_arch.tar.gz\$" "$work/sums" | head -n 1)
	[ -n "$line" ] || die 4 "no Node.js archive for $os-$node_arch"
	name=${line##* }
	say "installing Node.js ${name%%-"$os"*} into $home_dir/node"
	fetch "$base/$name" "$work/node.tar.gz"
	verify_sha256 "$work/node.tar.gz" "${line%% *}"
	rm -rf "$home_dir/node"
	mkdir -p "$home_dir/node" "$bin_dir"
	tar -xzf "$work/node.tar.gz" -C "$home_dir/node" --strip-components 1
	rm -rf "$work"
	for tool in node npm npx; do
		ln -sf "$home_dir/node/bin/$tool" "$bin_dir/$tool"
	done
	PATH=$bin_dir:$PATH
	node_ok || die 3 "Node.js installation in $home_dir/node does not run"
}

# EN: True when go is present and at least 1.21 (the first release that downloads the toolchain go.mod requires).
# RU: Истина, если go есть и его версия не ниже 1.21 (первый выпуск, который скачивает требуемый go.mod инструментарий).
go_ok() {
	command -v go >/dev/null 2>&1 || return 1
	version=$(GOTOOLCHAIN=local go env GOVERSION 2>/dev/null) || return 1
	version=${version#go}
	major=${version%%.*}
	minor=${version#*.}
	minor=${minor%%[!0-9]*}
	[ "$major" -gt 1 ] || [ "$minor" -ge 21 ]
}

# EN: Installs the current Go release from go.dev into the data directory when go is missing or older than 1.21.
# RU: Устанавливает текущий выпуск Go с go.dev в каталог данных, если go нет или он старше 1.21.
ensure_go() {
	if [ -x "$home_dir/go/bin/go" ]; then
		PATH=$home_dir/go/bin:$PATH
	fi
	go_ok && return 0
	work=$(mktemp -d)
	fetch 'https://go.dev/VERSION?m=text' "$work/version"
	version=$(head -n 1 "$work/version")
	name=$version.$os-$arch.tar.gz
	say "installing $version into $home_dir/go"
	fetch "https://dl.google.com/go/$name" "$work/go.tar.gz"
	fetch "https://dl.google.com/go/$name.sha256" "$work/go.sha256"
	verify_sha256 "$work/go.tar.gz" "$(cut -d ' ' -f 1 "$work/go.sha256")"
	rm -rf "$home_dir/go"
	mkdir -p "$home_dir"
	tar -xzf "$work/go.tar.gz" -C "$home_dir"
	rm -rf "$work"
	PATH=$home_dir/go/bin:$PATH
	go_ok || die 3 "Go installation in $home_dir/go does not run"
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
		npm ci --no-audit --no-fund --loglevel=error --ignore-scripts
		npm run build --silent -w integrations/specsmd
		npm run build --silent -w integrations/installer
	)
}

# EN: Adds the bin directory to PATH in the shell start files when it was not in PATH.
# RU: Добавляет каталог bin в PATH в стартовых файлах оболочки, если его не было в PATH.
ensure_path() {
	case $path_before in
	*":$bin_dir:"*) return 0 ;;
	esac
	line="export PATH=\"$bin_dir:\$PATH\" # clodus"
	for rc in "$HOME/.profile" "$HOME/.bashrc" "$HOME/.zshrc"; do
		case $rc in
		*/.profile) ;;
		*) [ -f "$rc" ] || continue ;;
		esac
		if ! grep -qF "$line" "$rc" 2>/dev/null; then
			printf '\n%s\n' "$line" >>"$rc"
			say "added $bin_dir to PATH in $rc"
		fi
	done
	say "open a new terminal or run: export PATH=\"$bin_dir:\$PATH\""
}

detect_platform
ensure_base_tools
ensure_node
fetch_source
ensure_go
build
mkdir -p "$bin_dir"
PATH=$bin_dir:$PATH
export PATH
say "running clodus install in $start_dir"
cd "$start_dir"
installer="$src_dir/integrations/installer/dist/cli/main.js"
# EN: `clodus` on PATH is the binary; the installer commands (doctor, upgrade, uninstall) stay reachable as
# EN: clodus-installer.
# RU: `clodus` в PATH - это бинарный файл; команды установщика (doctor, upgrade, uninstall) доступны как
# RU: clodus-installer.
chmod 755 "$installer"
ln -sf "$installer" "$bin_dir/clodus-installer"
status=0
# EN: Under `curl | sh` stdin is the script itself, so prompts (sudo password) read the terminal when one can be opened.
# RU: При `curl | sh` stdin - это сам скрипт, поэтому запросы (пароль sudo) читают терминал, если его можно открыть.
if (: </dev/tty) 2>/dev/null; then
	node "$installer" install --from-source --yes "$@" </dev/tty || status=$?
else
	node "$installer" install --from-source --yes "$@" || status=$?
fi
ensure_path
[ "$status" -ne 0 ] || say "done; check the installation with: clodus-installer doctor"
exit "$status"
