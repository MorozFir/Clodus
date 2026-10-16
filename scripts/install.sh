#!/bin/sh
# EN: Bootstrap of clodus: builds the binary from this checkout (needs Go) or downloads a release archive with checksum
# EN: verification (--from-release), installs it into a bin directory and runs `clodus setup`.
# EN: The script makes no choice of providers, services or clients; that is the job of `clodus setup`.
# EN:
# EN: Usage: install.sh [--bin-dir DIR] [--from-release [--version TAG]] [--] [clodus setup arguments]
# EN: Environment: CLODUS_BIN_DIR (bin directory, default $HOME/.local/bin), CLODUS_RELEASE_BASE_URL (release address),
# EN:   XDG_DATA_HOME (data directory of a release install, default $HOME/.local/share).
# EN: Exit codes: 2 usage or environment error, 3 missing prerequisite, 4 unsupported platform, 5 checksum failure.
# RU: Начальная установка clodus: собирает бинарный файл из этого репозитория (нужен Go) или скачивает архив релиза с
# RU: проверкой контрольной суммы (--from-release), устанавливает его в каталог bin и запускает `clodus setup`.
# RU: Скрипт не выбирает провайдеры, сервисы и клиенты; это задача `clodus setup`.
# RU:
# RU: Использование: install.sh [--bin-dir КАТАЛОГ] [--from-release [--version ТЕГ]] [--] [аргументы clodus setup]
# RU: Окружение: CLODUS_BIN_DIR (каталог bin, по умолчанию $HOME/.local/bin), CLODUS_RELEASE_BASE_URL (адрес релиза),
# RU:   XDG_DATA_HOME (каталог данных установки релиза, по умолчанию $HOME/.local/share).
# RU: Коды выхода: 2 ошибка использования или окружения, 3 нет зависимости, 4 платформа не поддерживается, 5 ошибка контрольной суммы.
set -eu

release_repo_url='https://github.com/MorozFir/clodus/releases'
tmp_dir=''

# EN: Prints a message with the script prefix to stderr.
# RU: Печатает сообщение с префиксом скрипта в stderr.
say() {
	printf 'clodus install: %s\n' "$*" >&2
}

# EN: Prints an error and exits with the given code.
# RU: Печатает ошибку и завершает работу с заданным кодом.
die() {
	code=$1
	shift
	say "$*"
	exit "$code"
}

# EN: Names the missing prerequisite and exits with code 3.
# RU: Называет отсутствующую зависимость и завершает работу с кодом 3.
need_missing() {
	printf 'clodus install: missing prerequisite: %s\n' "$1" >&2
	exit 3
}

# EN: Removes the temporary directory.
# RU: Удаляет временный каталог.
cleanup() {
	if [ -n "$tmp_dir" ] && [ -d "$tmp_dir" ]; then
		rm -rf "$tmp_dir"
	fi
}

# EN: Reports whether a command is available.
# RU: Сообщает, доступна ли команда.
have() {
	command -v "$1" >/dev/null 2>&1
}

bin_dir=${CLODUS_BIN_DIR:-}
from_release=0
version=''

# EN: Options of the script are consumed; every other argument is kept in order for `clodus setup`; arguments after
# EN: `--` are kept untouched.
# RU: Опции скрипта потребляются; остальные аргументы сохраняются по порядку для `clodus setup`; аргументы после
# RU: `--` сохраняются без изменений.
n=$#
while [ "$n" -gt 0 ]; do
	arg=$1
	shift
	n=$((n - 1))
	case $arg in
	--)
		break
		;;
	--bin-dir)
		[ "$n" -ge 1 ] || die 2 'option --bin-dir needs a directory'
		bin_dir=$1
		shift
		n=$((n - 1))
		;;
	--bin-dir=*)
		bin_dir=${arg#--bin-dir=}
		;;
	--from-release)
		from_release=1
		;;
	--version)
		[ "$n" -ge 1 ] || die 2 'option --version needs a release tag'
		version=$1
		shift
		n=$((n - 1))
		;;
	--version=*)
		version=${arg#--version=}
		;;
	*)
		set -- "$@" "$arg"
		;;
	esac
done
i=0
while [ "$i" -lt "$n" ]; do
	set -- "$@" "$1"
	shift
	i=$((i + 1))
done

if [ -z "$bin_dir" ]; then
	[ -n "${HOME:-}" ] || die 2 'HOME is not set and no bin directory is given'
	bin_dir=$HOME/.local/bin
fi
# EN: A relative bin directory is relative to the caller's directory; fix it before any change of directory.
# RU: Относительный каталог bin отсчитывается от каталога вызывающего; фиксируем его до смены каталога.
case $bin_dir in
/*) ;;
*) bin_dir=$PWD/$bin_dir ;;
esac

# EN: Source build: the repository root is the parent of the directory that holds this script.
# RU: Сборка из исходников: корень репозитория - родитель каталога с этим скриптом.
install_from_source() {
	have go || need_missing go
	script_dir=$(cd "$(dirname "$0")" && pwd)
	repo_root=$(cd "$script_dir/.." && pwd)
	[ -f "$repo_root/go.mod" ] || die 2 "no source checkout at $repo_root; use --from-release"
	mkdir -p "$bin_dir"
	say "building clodus from $repo_root"
	(cd "$repo_root" && go build -trimpath -o "$bin_dir/clodus" ./cmd/clodus) || die 1 'go build failed'
	source_dir=$repo_root
}

# EN: Downloads a URL into a file with curl or wget.
# RU: Скачивает URL в файл через curl или wget.
download() {
	if have curl; then
		curl -fsSL -o "$2" "$1"
	else
		wget -q -O "$2" "$1"
	fi
}

# EN: Prints the SHA-256 digest of a file.
# RU: Печатает SHA-256 файла.
sha256_of() {
	if have sha256sum; then
		sha256sum "$1" | cut -d ' ' -f 1
	else
		shasum -a 256 "$1" | cut -d ' ' -f 1
	fi
}

# EN: Release install: download, verify the checksum, unpack, then place the binary and the data directories.
# RU: Установка релиза: загрузка, проверка контрольной суммы, распаковка, затем размещение бинарного файла и каталогов данных.
install_from_release() {
	have curl || have wget || need_missing 'curl or wget'
	have sha256sum || have shasum || need_missing 'sha256sum or shasum'
	have tar || need_missing tar

	uname_s=$(uname -s)
	uname_m=$(uname -m)
	case $uname_s in
	Linux) goos=linux ;;
	Darwin) goos=darwin ;;
	*) die 4 "unsupported operating system: $uname_s" ;;
	esac
	case $uname_m in
	x86_64 | amd64) goarch=amd64 ;;
	arm64 | aarch64) goarch=arm64 ;;
	*) die 4 "unsupported architecture: $uname_m" ;;
	esac

	if [ -n "${CLODUS_RELEASE_BASE_URL:-}" ]; then
		base_url=${CLODUS_RELEASE_BASE_URL%/}
	elif [ -z "$version" ] || [ "$version" = latest ]; then
		base_url=$release_repo_url/latest/download
	else
		base_url=$release_repo_url/download/$version
	fi

	archive_name=clodus_${goos}_${goarch}.tar.gz
	tmp_dir=$(mktemp -d "${TMPDIR:-/tmp}/clodus-install.XXXXXX") || die 2 'cannot create a temporary directory'
	trap cleanup EXIT HUP INT TERM

	say "downloading $archive_name from $base_url"
	download "$base_url/checksums.txt" "$tmp_dir/checksums.txt" || die 5 'cannot download checksums.txt'
	download "$base_url/$archive_name" "$tmp_dir/$archive_name" || die 5 "cannot download $archive_name"

	expected=$(awk -v name="$archive_name" '$2 == name || $2 == "*" name { print $1; exit }' "$tmp_dir/checksums.txt")
	[ -n "$expected" ] || die 5 "$archive_name is not listed in checksums.txt"
	actual=$(sha256_of "$tmp_dir/$archive_name")
	[ "$actual" = "$expected" ] || die 5 "checksum mismatch for $archive_name"

	if tar -tzf "$tmp_dir/$archive_name" | grep -E '^/|(^|/)\.\.(/|$)' >/dev/null 2>&1; then
		die 5 "$archive_name holds an unsafe path"
	fi
	mkdir "$tmp_dir/unpack"
	tar -xzf "$tmp_dir/$archive_name" -C "$tmp_dir/unpack" || die 1 "cannot unpack $archive_name"
	[ -f "$tmp_dir/unpack/clodus" ] || die 5 "$archive_name holds no clodus binary"
	[ -d "$tmp_dir/unpack/agents" ] || die 5 "$archive_name holds no agents directory"
	[ -d "$tmp_dir/unpack/deploy" ] || die 5 "$archive_name holds no deploy directory"

	data_dir=${XDG_DATA_HOME:-}
	if [ -z "$data_dir" ]; then
		[ -n "${HOME:-}" ] || die 2 'HOME is not set and no XDG_DATA_HOME is given'
		data_dir=$HOME/.local/share
	fi
	data_dir=$data_dir/clodus

	mkdir -p "$bin_dir" "$data_dir"
	cp "$tmp_dir/unpack/clodus" "$bin_dir/.clodus.new.$$"
	chmod 755 "$bin_dir/.clodus.new.$$"
	mv -f "$bin_dir/.clodus.new.$$" "$bin_dir/clodus"
	for part in agents deploy; do
		rm -rf "${data_dir:?}/$part"
		cp -R "$tmp_dir/unpack/$part" "$data_dir/$part"
	done
	source_dir=$data_dir
}

source_dir=''
if [ "$from_release" -eq 1 ]; then
	install_from_release
else
	install_from_source
fi

case ":${PATH:-}:" in
*":$bin_dir:"*) ;;
*) say "warning: $bin_dir is not in PATH; add it to PATH to run clodus by name" ;;
esac

say "installed $bin_dir/clodus"
cleanup
trap - EXIT HUP INT TERM
exec "$bin_dir/clodus" setup --source "$source_dir" "$@"
