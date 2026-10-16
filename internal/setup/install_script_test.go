package setup_test

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

const (
	bFakeGo = `#!/bin/sh
{ [ "$#" -eq 0 ] || printf '%s\n' "$@"; printf '%s\n' '--end--'; } >> "$BFAKE_GO_LOG"
out=""
prev=""
for a in "$@"; do
  if [ "$prev" = "-o" ]; then out="$a"; fi
  prev="$a"
done
case "$1" in
  version) echo "go version go1.27.0 linux/amd64"; exit 0 ;;
  build)
    [ -n "$out" ] || out="clodus"
    if [ -d "$out" ]; then out="$out/clodus"; fi
    ;;
  install)
    if [ -z "$GOBIN" ]; then echo "fake go: GOBIN is not set" >&2; exit 1; fi
    out="$GOBIN/clodus"
    ;;
  *) exit 0 ;;
esac
mkdir -p "$(dirname "$out")"
cp "$BFAKE_CLODUS_TEMPLATE" "$out"
chmod 755 "$out"
`
	bFakeClodus = `#!/bin/sh
{ [ "$#" -eq 0 ] || printf '%s\n' "$@"; printf '%s\n' '--end--'; } >> "$BFAKE_CLODUS_LOG"
exit "${BFAKE_CLODUS_EXIT:-0}"
`
	bFakeCurl = `#!/bin/sh
{ [ "$#" -eq 0 ] || printf '%s\n' "$@"; printf '%s\n' '--end--'; } >> "$BFAKE_CURL_LOG"
out=""
url=""
want=0
remote=0
for a in "$@"; do
  if [ "$want" = 1 ]; then out="$a"; want=0; continue; fi
  case "$a" in
    -o|--output) want=1 ;;
    --output=*) out="${a#--output=}" ;;
    -O|--remote-name) remote=1 ;;
    -[A-Za-z]*o) want=1 ;;
    http://*|https://*) url="$a" ;;
  esac
done
if [ -z "$url" ]; then echo "fake curl: no url" >&2; exit 2; fi
name="${url##*/}"
case "$name" in
  checksums.txt) src="$BFAKE_FIXTURES/checksums.txt" ;;
  *) src="$BFAKE_FIXTURES/archive.tar.gz" ;;
esac
if [ ! -f "$src" ]; then echo "fake curl: nothing published" >&2; exit 22; fi
if [ "$remote" = 1 ]; then out="$name"; fi
if [ -n "$out" ]; then cp "$src" "$out"; else cat "$src"; fi
`
	bFakeUname = `#!/bin/sh
s="${BFAKE_UNAME_S:-Linux}"
m="${BFAKE_UNAME_M:-x86_64}"
case "$1" in
  -s) echo "$s" ;;
  -m) echo "$m" ;;
  -sm|-ms) echo "$s $m" ;;
  -a) echo "$s fakehost 6.0.0 #1 $m" ;;
  *) echo "$s" ;;
esac
`
	bFakeShasum = `#!/bin/sh
if [ "$1" = "-a" ]; then shift 2; fi
exec "$BFAKE_REAL_SHA256SUM" "$@"
`
)

// EN: bSysTools are the system utilities a POSIX script may need; go, curl, wget, tar and the checksum tools are
// EN: deliberately not listed, the sandbox decides which of them exist.
// RU: bSysTools - системные утилиты, которые может использовать POSIX-скрипт; go, curl, wget, tar и средства контрольных
// RU: сумм намеренно не перечислены, песочница сама решает, какие из них существуют.
var bSysTools = []string{
	"awk", "basename", "cat", "chmod", "cmp", "cp", "cut", "date", "dd", "diff", "dirname", "egrep", "env", "expr",
	"false", "fgrep", "find", "grep", "gunzip", "gzip", "head", "id", "install", "ln", "ls", "mkdir", "mktemp", "mv",
	"od", "printf", "pwd", "readlink", "realpath", "rm", "rmdir", "sed", "sleep", "sort", "tail", "tee", "test", "touch",
	"tr", "true", "uniq", "wc", "xargs", "zcat", "[",
}

// EN: bSandbox is a hermetic world for one run of scripts/install.sh: a PATH with only chosen tools, a home, logs.
// RU: bSandbox - герметичное окружение одного запуска scripts/install.sh: PATH только с выбранными утилитами, домашний каталог, журналы.
type bSandbox struct {
	t         testing.TB
	dir       string
	home      string
	bin       string
	xdg       string
	fake      string
	sys       string
	fixtures  string
	extraPath []string
	env       map[string]string
	tools     map[string]bool
	template  []byte
}

// EN: bResult is the outcome of one script run.
// RU: bResult - итог одного запуска скрипта.
type bResult struct {
	code   int
	stdout string
	stderr string
}

// EN: bSandboxOption changes the default tools of a sandbox.
// RU: bSandboxOption изменяет утилиты песочницы по умолчанию.
type bSandboxOption func(*bSandbox)

// EN: bWithout removes tools from the sandbox PATH.
// RU: bWithout убирает утилиты из PATH песочницы.
func bWithout(names ...string) bSandboxOption {
	return func(s *bSandbox) {
		for _, n := range names {
			s.tools[n] = false
		}
	}
}

// EN: bWith adds tools to the sandbox PATH.
// RU: bWith добавляет утилиты в PATH песочницы.
func bWith(names ...string) bSandboxOption {
	return func(s *bSandbox) {
		for _, n := range names {
			s.tools[n] = true
		}
	}
}

// EN: bNewSandbox builds the sandbox; by default go, curl, tar and sha256sum exist, wget and shasum do not.
// RU: bNewSandbox строит песочницу; по умолчанию есть go, curl, tar и sha256sum, а wget и shasum нет.
func bNewSandbox(t testing.TB, opts ...bSandboxOption) *bSandbox {
	t.Helper()
	dir := t.TempDir()
	s := &bSandbox{
		t:        t,
		dir:      dir,
		home:     filepath.Join(dir, "home"),
		bin:      filepath.Join(dir, "bindir"),
		xdg:      filepath.Join(dir, "xdg"),
		fake:     filepath.Join(dir, "fakebin"),
		sys:      filepath.Join(dir, "sysbin"),
		fixtures: filepath.Join(dir, "fixtures"),
		env:      map[string]string{},
		tools:    map[string]bool{"go": true, "curl": true, "tar": true, "sha256sum": true},
		template: []byte(bFakeClodus),
	}
	for _, o := range opts {
		o(s)
	}
	for _, d := range []string{s.home, s.fake, s.sys, s.fixtures, filepath.Join(dir, "logs"), filepath.Join(dir, "tmp")} {
		require.NoError(t, os.MkdirAll(d, 0o755))
	}
	for _, name := range bSysTools {
		if p, err := exec.LookPath(name); err == nil {
			require.NoError(t, os.Symlink(p, filepath.Join(s.sys, name)))
		}
	}
	for _, name := range []string{"tar", "sha256sum"} {
		if !s.tools[name] {
			continue
		}
		p, err := exec.LookPath(name)
		require.NoError(t, err, "the host has no %s", name)
		require.NoError(t, os.Symlink(p, filepath.Join(s.sys, name)))
	}
	s.writeTool("uname", bFakeUname)
	if s.tools["go"] {
		s.writeTool("go", bFakeGo)
	}
	if s.tools["curl"] {
		s.writeTool("curl", bFakeCurl)
	}
	if s.tools["shasum"] {
		s.writeTool("shasum", bFakeShasum)
		real, err := exec.LookPath("sha256sum")
		require.NoError(t, err, "the host has no sha256sum")
		s.env["BFAKE_REAL_SHA256SUM"] = real
	}
	require.NoError(t, os.WriteFile(filepath.Join(s.fixtures, "clodus-template"), s.template, 0o755))
	return s
}

// EN: writeTool writes an executable fake into the fake directory.
// RU: writeTool записывает исполняемую заглушку в каталог заглушек.
func (s *bSandbox) writeTool(name, body string) {
	s.t.Helper()
	require.NoError(s.t, os.WriteFile(filepath.Join(s.fake, name), []byte(body), 0o755))
}

// EN: logPath returns the path of a recording log.
// RU: logPath возвращает путь журнала записи вызовов.
func (s *bSandbox) logPath(name string) string { return filepath.Join(s.dir, "logs", name) }

// EN: bArchiveNames lists the spellings of the archive name for a linux amd64 host that the fixture publishes a checksum for.
// RU: bArchiveNames перечисляет варианты имени архива для linux amd64, для которых фикстура публикует контрольную сумму.
func bArchiveNames(version string) []string {
	versions := []string{""}
	if version != "" {
		versions = append(versions, version, strings.TrimPrefix(version, "v"))
	}
	seen := map[string]bool{}
	var names []string
	add := func(parts []string, sep, ext string) {
		var kept []string
		for _, p := range parts {
			if p != "" {
				kept = append(kept, p)
			}
		}
		n := strings.Join(kept, sep) + ext
		if !seen[n] {
			seen[n] = true
			names = append(names, n)
		}
	}
	for _, sep := range []string{"_", "-"} {
		for _, ver := range versions {
			for _, goos := range []string{"linux", "Linux"} {
				for _, arch := range []string{"amd64", "x86_64"} {
					for _, ext := range []string{".tar.gz", ".tgz"} {
						add([]string{"clodus", ver, goos, arch}, sep, ext)
						add([]string{"clodus", goos, arch, ver}, sep, ext)
					}
				}
			}
		}
	}
	return names
}

// EN: bBuildArchive builds a gzip tar holding clodus, agents/ and deploy/ at its root.
// RU: bBuildArchive строит gzip tar с clodus, agents/ и deploy/ в корне.
func bBuildArchive(t testing.TB, binary []byte) []byte {
	t.Helper()
	var raw bytes.Buffer
	gz := gzip.NewWriter(&raw)
	tw := tar.NewWriter(gz)
	add := func(name string, mode int64, body []byte, dir bool) {
		hdr := &tar.Header{Name: name, Mode: mode, ModTime: time.Unix(1700000000, 0)}
		if dir {
			hdr.Typeflag = tar.TypeDir
		} else {
			hdr.Typeflag = tar.TypeReg
			hdr.Size = int64(len(body))
		}
		require.NoError(t, tw.WriteHeader(hdr))
		if !dir {
			_, err := tw.Write(body)
			require.NoError(t, err)
		}
	}
	add("clodus", 0o755, binary, false)
	add("agents/", 0o755, nil, true)
	add("agents/researcher/", 0o755, nil, true)
	add("agents/researcher/agent.yaml", 0o644, []byte("name: researcher\n"), false)
	add("deploy/", 0o755, nil, true)
	add("deploy/compose.yaml", 0o644, []byte("services: {}\n"), false)
	add("deploy/searxng/", 0o755, nil, true)
	add("deploy/searxng/settings.yml", 0o644, []byte("search:\n  formats: [json]\n"), false)
	require.NoError(t, tw.Close())
	require.NoError(t, gz.Close())
	return raw.Bytes()
}

// EN: publish writes the archive and checksums.txt that the fake curl serves; mode is ok, mismatch or unlisted.
// RU: publish записывает архив и checksums.txt, которые отдает заглушка curl; mode - ok, mismatch или unlisted.
func (s *bSandbox) publish(version, mode string) {
	s.t.Helper()
	archive := bBuildArchive(s.t, s.template)
	require.NoError(s.t, os.WriteFile(filepath.Join(s.fixtures, "archive.tar.gz"), archive, 0o644))
	sum := sha256.Sum256(archive)
	good := hex.EncodeToString(sum[:])
	var lines strings.Builder
	switch mode {
	case "ok":
		for _, n := range bArchiveNames(version) {
			lines.WriteString(good + "  " + n + "\n")
		}
	case "mismatch":
		for _, n := range bArchiveNames(version) {
			lines.WriteString(strings.Repeat("0", 64) + "  " + n + "\n")
		}
	case "unlisted":
		lines.WriteString(good + "  unrelated_9.9.9_plan9_mips.tar.gz\n")
	default:
		s.t.Fatalf("unknown publish mode %q", mode)
	}
	require.NoError(s.t, os.WriteFile(filepath.Join(s.fixtures, "checksums.txt"), []byte(lines.String()), 0o644))
}

// EN: run executes scripts/install.sh with sh in the sandbox; a missing script fails the test with an assertion.
// RU: run выполняет scripts/install.sh через sh в песочнице; отсутствие скрипта роняет тест утверждением.
func (s *bSandbox) run(args ...string) bResult {
	s.t.Helper()
	script := filepath.Join(bRepoRoot(s.t), "scripts", "install.sh")
	require.FileExists(s.t, script, "scripts/install.sh must exist")
	sh, err := exec.LookPath("sh")
	require.NoError(s.t, err)
	pathDirs := append([]string{s.fake, s.sys}, s.extraPath...)
	env := []string{
		"PATH=" + strings.Join(pathDirs, ":"),
		"HOME=" + s.home,
		"TMPDIR=" + filepath.Join(s.dir, "tmp"),
		"LANG=C",
		"BFAKE_GO_LOG=" + s.logPath("go.log"),
		"BFAKE_CURL_LOG=" + s.logPath("curl.log"),
		"BFAKE_CLODUS_LOG=" + s.logPath("clodus.log"),
		"BFAKE_CLODUS_TEMPLATE=" + filepath.Join(s.fixtures, "clodus-template"),
		"BFAKE_FIXTURES=" + s.fixtures,
	}
	for k, v := range s.env {
		env = append(env, k+"="+v)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, sh, append([]string{script}, args...)...)
	cmd.Dir = s.dir
	cmd.Env = env
	var stdout, stderr bytes.Buffer
	cmd.Stdout, cmd.Stderr = &stdout, &stderr
	runErr := cmd.Run()
	res := bResult{stdout: stdout.String(), stderr: stderr.String()}
	var exitErr *exec.ExitError
	switch {
	case runErr == nil:
	case errors.As(runErr, &exitErr):
		res.code = exitErr.ExitCode()
	default:
		require.NoError(s.t, runErr)
	}
	return res
}

// EN: calls reads the recorded invocations of a fake from its log.
// RU: calls читает записанные вызовы заглушки из ее журнала.
func (s *bSandbox) calls(log string) [][]string {
	s.t.Helper()
	data, err := os.ReadFile(s.logPath(log))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	require.NoError(s.t, err)
	var out [][]string
	var cur []string
	for _, line := range strings.Split(strings.TrimSuffix(string(data), "\n"), "\n") {
		if line == "--end--" {
			out = append(out, cur)
			cur = nil
			continue
		}
		cur = append(cur, line)
	}
	return out
}

// EN: urls returns every URL the fake curl was asked for.
// RU: urls возвращает все URL, которые запросили у заглушки curl.
func (s *bSandbox) urls() []string {
	s.t.Helper()
	var out []string
	for _, call := range s.calls("curl.log") {
		for _, a := range call {
			if strings.HasPrefix(a, "http://") || strings.HasPrefix(a, "https://") {
				out = append(out, a)
			}
		}
	}
	return out
}

// EN: bIndex returns the index of the first element equal to want, or -1.
// RU: bIndex возвращает индекс первого элемента, равного want, или -1.
func bIndex(list []string, want string) int {
	for i, v := range list {
		if v == want {
			return i
		}
	}
	return -1
}

// EN: bSamePath asserts that two paths name the same location after symlinks are resolved.
// RU: bSamePath проверяет, что два пути указывают одно место после разрешения ссылок.
func bSamePath(t testing.TB, want, got string) {
	t.Helper()
	w, err := filepath.EvalSymlinks(want)
	require.NoError(t, err)
	g, err := filepath.EvalSymlinks(got)
	require.NoError(t, err, "path %q does not exist", got)
	assert.Equal(t, w, g)
}

// EN: bRequireExecutable asserts that the file exists and has an executable bit.
// RU: bRequireExecutable проверяет, что файл существует и имеет бит исполнения.
func bRequireExecutable(t testing.TB, path string) {
	t.Helper()
	info, err := os.Stat(path)
	require.NoError(t, err, "%s must exist", path)
	assert.NotZero(t, info.Mode().Perm()&0o111, "%s must be executable", path)
}

// EN: output joins both streams for message checks.
// RU: output объединяет оба потока для проверок сообщений.
func (r bResult) output() string { return r.stdout + r.stderr }

// EN: A source build puts clodus into the bin directory and runs `clodus setup` with the user's arguments.
// RU: Сборка из исходников помещает clodus в каталог bin и запускает `clodus setup` с аргументами пользователя.
func TestInstall_SourceBuildInstallsIntoBinDirAndRunsSetupWithArgs(t *testing.T) {
	s := bNewSandbox(t)

	res := s.run("--bin-dir", s.bin, "--providers", "arxiv", "--yes")

	require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	bRequireExecutable(t, filepath.Join(s.bin, "clodus"))
	goCalls := s.calls("go.log")
	require.NotEmpty(t, goCalls, "the source build runs go")
	var built bool
	for _, c := range goCalls {
		if len(c) > 0 && (c[0] == "build" || c[0] == "install") {
			built = true
		}
	}
	assert.True(t, built, "go build or go install ran: %v", goCalls)
	calls := s.calls("clodus.log")
	require.Len(t, calls, 1, "clodus runs once")
	args := calls[0]
	require.NotEmpty(t, args)
	assert.Equal(t, "setup", args[0])
	assert.NotContains(t, args, "--bin-dir", "the option of the script is not passed to setup")
	require.GreaterOrEqual(t, len(args), 3)
	assert.Equal(t, []string{"--providers", "arxiv", "--yes"}, args[len(args)-3:], "unknown arguments are passed through unchanged and last")
}

// EN: Without a flag or variable the bin directory is $HOME/.local/bin.
// RU: Без флага и переменной каталог bin - $HOME/.local/bin.
func TestInstall_DefaultBinDirIsHomeLocalBin(t *testing.T) {
	s := bNewSandbox(t)

	res := s.run("--yes")

	require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	bRequireExecutable(t, filepath.Join(s.home, ".local", "bin", "clodus"))
}

// EN: CLODUS_BIN_DIR selects the directory and --bin-dir overrides it.
// RU: CLODUS_BIN_DIR выбирает каталог, а --bin-dir его переопределяет.
func TestInstall_BinDirFromEnvironmentAndFlagPrecedence(t *testing.T) {
	t.Run("environment variable", func(t *testing.T) {
		s := bNewSandbox(t)
		fromEnv := filepath.Join(s.dir, "from-env")
		s.env["CLODUS_BIN_DIR"] = fromEnv

		res := s.run("--yes")

		require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
		bRequireExecutable(t, filepath.Join(fromEnv, "clodus"))
		assert.NoFileExists(t, filepath.Join(s.home, ".local", "bin", "clodus"))
	})
	t.Run("flag wins over variable", func(t *testing.T) {
		s := bNewSandbox(t)
		fromEnv := filepath.Join(s.dir, "from-env")
		s.env["CLODUS_BIN_DIR"] = fromEnv

		res := s.run("--bin-dir", s.bin, "--yes")

		require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
		bRequireExecutable(t, filepath.Join(s.bin, "clodus"))
		assert.NoFileExists(t, filepath.Join(fromEnv, "clodus"))
	})
}

// EN: The script passes --source <repository root> to setup before the user's arguments, and `--` ends its own options.
// RU: Скрипт передает setup --source <корень репозитория> перед аргументами пользователя, а `--` завершает его собственные опции.
func TestInstall_PassesSourceBeforeUserArguments(t *testing.T) {
	s := bNewSandbox(t)

	res := s.run("--bin-dir", s.bin, "--", "--bin-dir", "/nonexistent-ignored", "--answers", "a.yaml")

	require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	bRequireExecutable(t, filepath.Join(s.bin, "clodus"))
	calls := s.calls("clodus.log")
	require.Len(t, calls, 1)
	args := calls[0]
	require.NotEmpty(t, args)
	assert.Equal(t, "setup", args[0])
	src := bIndex(args, "--source")
	require.GreaterOrEqual(t, src, 1, "--source is passed: %v", args)
	require.Less(t, src+1, len(args))
	bSamePath(t, bRepoRoot(t), args[src+1])
	user := []string{"--bin-dir", "/nonexistent-ignored", "--answers", "a.yaml"}
	require.GreaterOrEqual(t, len(args), len(user))
	assert.Equal(t, user, args[len(args)-len(user):], "arguments after -- reach setup untouched")
	assert.Less(t, src, len(args)-len(user), "--source comes before the user's arguments")
}

// EN: A bin directory outside PATH is reported as a warning; one on PATH is not.
// RU: Каталог bin вне PATH сообщается предупреждением; каталог из PATH - нет.
func TestInstall_WarnsWhenBinDirNotOnPath(t *testing.T) {
	t.Run("outside path", func(t *testing.T) {
		s := bNewSandbox(t)

		res := s.run("--bin-dir", s.bin, "--yes")

		require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
		out := res.output()
		assert.Contains(t, strings.ToLower(out), "warning")
		assert.Contains(t, out, s.bin, "the warning names the directory")
		assert.Contains(t, out, "PATH")
	})
	t.Run("on path", func(t *testing.T) {
		s := bNewSandbox(t)
		s.extraPath = []string{s.bin}

		res := s.run("--bin-dir", s.bin, "--yes")

		require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
		assert.NotContains(t, strings.ToLower(res.output()), "warning")
	})
}

// EN: bSetupCall returns the single recorded `clodus setup` call or fails.
// RU: bSetupCall возвращает единственный записанный вызов `clodus setup` или падает.
func bSetupCall(t testing.TB, s *bSandbox) []string {
	t.Helper()
	calls := s.calls("clodus.log")
	require.Len(t, calls, 1, "clodus setup runs once")
	require.NotEmpty(t, calls[0])
	require.Equal(t, "setup", calls[0][0])
	return calls[0]
}

// EN: A release archive is downloaded, its checksum verified, then clodus, agents/ and deploy/ are installed.
// RU: Архив релиза скачивается, его контрольная сумма проверяется, затем устанавливаются clodus, agents/ и deploy/.
func TestInstall_FromReleaseVerifiesChecksumThenInstalls(t *testing.T) {
	s := bNewSandbox(t)
	s.publish("", "ok")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"
	s.env["XDG_DATA_HOME"] = s.xdg

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	installed := filepath.Join(s.bin, "clodus")
	bRequireExecutable(t, installed)
	got, err := os.ReadFile(installed)
	require.NoError(t, err)
	assert.Equal(t, string(s.template), string(got))
	entries, err := os.ReadDir(s.bin)
	require.NoError(t, err)
	require.Len(t, entries, 1, "only the binary is placed in the bin directory")
	data := filepath.Join(s.xdg, "clodus")
	assert.FileExists(t, filepath.Join(data, "agents", "researcher", "agent.yaml"))
	assert.FileExists(t, filepath.Join(data, "deploy", "compose.yaml"))
	assert.FileExists(t, filepath.Join(data, "deploy", "searxng", "settings.yml"))
	urls := s.urls()
	require.GreaterOrEqual(t, len(urls), 2, "checksums and archive are downloaded: %v", urls)
	var listed bool
	for _, u := range urls {
		listed = listed || strings.HasSuffix(u, "/checksums.txt")
	}
	assert.True(t, listed, "checksums.txt is downloaded: %v", urls)
	args := bSetupCall(t, s)
	src := bIndex(args, "--source")
	require.GreaterOrEqual(t, src, 1, "--source is passed: %v", args)
	require.Less(t, src+1, len(args))
	bSamePath(t, data, args[src+1])
	assert.Equal(t, []string{"--yes"}, args[len(args)-1:])
	assert.Empty(t, s.calls("go.log"), "a release install does not build")
}

// EN: Without XDG_DATA_HOME the release files go to ~/.local/share/clodus.
// RU: Без XDG_DATA_HOME файлы релиза попадают в ~/.local/share/clodus.
func TestInstall_FromReleaseDefaultDataDirUnderHome(t *testing.T) {
	s := bNewSandbox(t)
	s.publish("", "ok")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	data := filepath.Join(s.home, ".local", "share", "clodus")
	assert.FileExists(t, filepath.Join(data, "agents", "researcher", "agent.yaml"))
	assert.FileExists(t, filepath.Join(data, "deploy", "compose.yaml"))
}

// EN: A checksum that does not match installs nothing and exits with code 5.
// RU: Несовпадающая контрольная сумма ничего не устанавливает и завершается с кодом 5.
func TestInstall_FromReleaseChecksumMismatchInstallsNothing(t *testing.T) {
	s := bNewSandbox(t)
	s.publish("", "mismatch")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"
	s.env["XDG_DATA_HOME"] = s.xdg

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	assert.Equal(t, 5, res.code, "stderr: %s", res.stderr)
	assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
	assert.NoDirExists(t, filepath.Join(s.xdg, "clodus", "agents"))
	assert.Empty(t, s.calls("clodus.log"), "setup does not run")
	assert.NotEmpty(t, strings.TrimSpace(res.stderr), "the failure is reported")
}

// EN: An archive that checksums.txt does not list installs nothing and exits with code 5.
// RU: Архив, которого нет в checksums.txt, ничего не устанавливает и завершается с кодом 5.
func TestInstall_FromReleaseArchiveNotListedInstallsNothing(t *testing.T) {
	s := bNewSandbox(t)
	s.publish("", "unlisted")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"
	s.env["XDG_DATA_HOME"] = s.xdg

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	assert.Equal(t, 5, res.code, "stderr: %s", res.stderr)
	assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
	assert.NoDirExists(t, filepath.Join(s.xdg, "clodus", "agents"))
	assert.Empty(t, s.calls("clodus.log"), "setup does not run")
	assert.NotEmpty(t, strings.TrimSpace(res.stderr), "the failure is reported")
}

// EN: CLODUS_RELEASE_BASE_URL replaces the GitHub address for every download.
// RU: CLODUS_RELEASE_BASE_URL заменяет адрес GitHub для каждой загрузки.
func TestInstall_FromReleaseUsesBaseURLOverride(t *testing.T) {
	for name, base := range map[string]string{
		"without trailing slash": "https://mirror.invalid/dl",
		"with trailing slash":    "https://mirror.invalid/dl/",
	} {
		t.Run(name, func(t *testing.T) {
			s := bNewSandbox(t)
			s.publish("", "ok")
			s.env["CLODUS_RELEASE_BASE_URL"] = base
			s.env["XDG_DATA_HOME"] = s.xdg

			res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

			urls := s.urls()
			require.NotEmpty(t, urls, "stderr: %s", res.stderr)
			for _, u := range urls {
				assert.True(t, strings.HasPrefix(u, "https://mirror.invalid/dl/"), "download from %s", u)
				assert.NotContains(t, u, "/dl//", "no doubled slash in %s", u)
				assert.NotContains(t, u, "github.com")
			}
			assert.Equal(t, 0, res.code, "stderr: %s", res.stderr)
		})
	}
}

// EN: The default release address is GitHub: latest/download, or download/<tag> with --version.
// RU: Адрес релиза по умолчанию - GitHub: latest/download или download/<тег> с --version.
func TestInstall_FromReleaseDefaultBaseURLs(t *testing.T) {
	t.Run("latest", func(t *testing.T) {
		s := bNewSandbox(t)
		s.publish("", "ok")
		s.env["XDG_DATA_HOME"] = s.xdg

		res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

		urls := s.urls()
		require.NotEmpty(t, urls, "stderr: %s", res.stderr)
		for _, u := range urls {
			assert.True(t, strings.HasPrefix(u, "https://github.com/MorozFir/clodus/releases/latest/download/"), "download from %s", u)
		}
		assert.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	})
	t.Run("tagged", func(t *testing.T) {
		s := bNewSandbox(t)
		s.publish("v0.2.0", "ok")
		s.env["XDG_DATA_HOME"] = s.xdg

		res := s.run("--bin-dir", s.bin, "--from-release", "--version", "v0.2.0", "--yes")

		urls := s.urls()
		require.NotEmpty(t, urls, "stderr: %s", res.stderr)
		for _, u := range urls {
			assert.True(t, strings.HasPrefix(u, "https://github.com/MorozFir/clodus/releases/download/v0.2.0/"), "download from %s", u)
		}
		assert.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	})
}

// EN: shasum is accepted when sha256sum is absent.
// RU: shasum принимается, когда sha256sum отсутствует.
func TestInstall_FromReleaseAcceptsShasumInsteadOfSha256sum(t *testing.T) {
	s := bNewSandbox(t, bWithout("sha256sum"), bWith("shasum"))
	s.publish("", "ok")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"
	s.env["XDG_DATA_HOME"] = s.xdg

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	require.Equal(t, 0, res.code, "stderr: %s", res.stderr)
	bRequireExecutable(t, filepath.Join(s.bin, "clodus"))
}

// EN: Without go a source build stops with the prerequisite named on stderr and exit code 3.
// RU: Без go сборка из исходников останавливается с названием зависимости в stderr и кодом выхода 3.
func TestInstall_MissingGoNamesPrerequisiteExit3(t *testing.T) {
	s := bNewSandbox(t, bWithout("go"))

	res := s.run("--bin-dir", s.bin, "--yes")

	assert.Equal(t, 3, res.code, "stdout: %s", res.stdout)
	assert.Regexp(t, regexp.MustCompile(`(?m)^clodus install: missing prerequisite: go\s*$`), res.stderr)
	assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
	assert.Empty(t, s.calls("clodus.log"))
}

// EN: Without curl and wget a release install stops naming the downloader and exits with code 3.
// RU: Без curl и wget установка релиза останавливается с названием загрузчика и кодом выхода 3.
func TestInstall_MissingDownloaderNamesPrerequisiteExit3(t *testing.T) {
	s := bNewSandbox(t, bWithout("curl"))
	s.publish("", "ok")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	assert.Equal(t, 3, res.code, "stdout: %s", res.stdout)
	assert.Regexp(t, regexp.MustCompile(`(?m)^clodus install: missing prerequisite: (curl|wget|curl or wget)\s*$`), res.stderr)
	assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
}

// EN: Without sha256sum and shasum a release install stops naming the checksum tool and exits with code 3.
// RU: Без sha256sum и shasum установка релиза останавливается с названием средства контрольных сумм и кодом выхода 3.
func TestInstall_MissingChecksumToolNamesPrerequisiteExit3(t *testing.T) {
	s := bNewSandbox(t, bWithout("sha256sum"))
	s.publish("", "ok")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	assert.Equal(t, 3, res.code, "stdout: %s", res.stdout)
	assert.Regexp(t, regexp.MustCompile(`(?m)^clodus install: missing prerequisite: (sha256sum|shasum|sha256sum or shasum)\s*$`), res.stderr)
	assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
}

// EN: Without tar a release install stops naming tar and exits with code 3.
// RU: Без tar установка релиза останавливается с названием tar и кодом выхода 3.
func TestInstall_MissingTarNamesPrerequisiteExit3(t *testing.T) {
	s := bNewSandbox(t, bWithout("tar"))
	s.publish("", "ok")
	s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"

	res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

	assert.Equal(t, 3, res.code, "stdout: %s", res.stdout)
	assert.Regexp(t, regexp.MustCompile(`(?m)^clodus install: missing prerequisite: tar\s*$`), res.stderr)
	assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
}

// EN: An unsupported operating system or architecture exits with code 4 and names the value.
// RU: Неподдерживаемая операционная система или архитектура завершает работу с кодом 4 и называет значение.
func TestInstall_UnsupportedPlatformExit4(t *testing.T) {
	t.Run("operating system", func(t *testing.T) {
		s := bNewSandbox(t)
		s.publish("", "ok")
		s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"
		s.env["BFAKE_UNAME_S"] = "FreeBSD"

		res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

		assert.Equal(t, 4, res.code, "stdout: %s", res.stdout)
		assert.Contains(t, res.stderr, "FreeBSD")
		assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
	})
	t.Run("architecture", func(t *testing.T) {
		s := bNewSandbox(t)
		s.publish("", "ok")
		s.env["CLODUS_RELEASE_BASE_URL"] = "https://releases.invalid/clodus"
		s.env["BFAKE_UNAME_M"] = "riscv64"

		res := s.run("--bin-dir", s.bin, "--from-release", "--yes")

		assert.Equal(t, 4, res.code, "stdout: %s", res.stdout)
		assert.Contains(t, res.stderr, "riscv64")
		assert.NoFileExists(t, filepath.Join(s.bin, "clodus"))
	})
}
