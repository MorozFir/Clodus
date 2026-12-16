package main_test

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"
)

const repoRoot = "../.."

func readRepoFile(t *testing.T, rel string) string {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(repoRoot, rel))
	require.NoError(t, err, "%s must exist at the repository root", rel)
	return string(data)
}

func TestTooling_MakefileCheckTarget(t *testing.T) {
	makefile := readRepoFile(t, "Makefile")

	assert.Regexp(t, regexp.MustCompile(`(?m)^check:`), makefile, "a check target is declared")
	assert.Regexp(t, regexp.MustCompile(`(?m)^GOLANGCI_LINT_VERSION\s*[:?]?=\s*v\d+\.\d+\.\d+`), makefile, "golangci-lint is pinned")
	assert.Regexp(t, regexp.MustCompile(`(?m)^GOFUMPT_VERSION\s*[:?]?=\s*v\d+\.\d+\.\d+`), makefile, "gofumpt is pinned")
	assert.Contains(t, makefile, "internal/cli.Version", "version is injected through ldflags")
	assert.Contains(t, makefile, "internal/cli.Commit", "commit is injected through ldflags")

	// EN: A dry run shows what `make check` executes without running the checks.
	// RU: Пробный запуск показывает, что выполняет `make check`, не запуская проверки.
	if _, err := exec.LookPath("make"); err != nil {
		t.Fatalf("make is required to inspect the check target: %v", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	out, err := exec.CommandContext(ctx, "make", "-n", "-C", repoRoot, "check").CombinedOutput()
	require.NoError(t, err, "make -n check:\n%s", out)
	plan := string(out)
	assert.Contains(t, plan, "go vet ./...")
	assert.Contains(t, plan, "golangci-lint run")
	assert.Contains(t, plan, "go test -race ./...")
}

func TestTooling_GolangciConfigEnablesStandardLinters(t *testing.T) {
	raw := readRepoFile(t, ".golangci.yml")
	var cfg struct {
		Linters struct {
			Enable []string `yaml:"enable"`
		} `yaml:"linters"`
		Formatters struct {
			Enable []string `yaml:"enable"`
		} `yaml:"formatters"`
	}
	require.NoError(t, yaml.Unmarshal([]byte(raw), &cfg))

	enabled := map[string]bool{}
	for _, name := range cfg.Linters.Enable {
		enabled[name] = true
	}
	for _, name := range []string{
		"govet", "staticcheck", "errcheck", "revive", "gosec",
		"gocritic", "errorlint", "wrapcheck", "bodyclose", "misspell",
	} {
		assert.True(t, enabled[name], "linter %s must be enabled", name)
	}
	formatters := map[string]bool{}
	for _, name := range append(cfg.Formatters.Enable, cfg.Linters.Enable...) {
		formatters[name] = true
	}
	assert.True(t, formatters["gofumpt"], "gofumpt must be enabled")
	assert.True(t, formatters["goimports"], "goimports must be enabled")
	assert.Contains(t, raw, "github.com/MorozFir/clodus", "goimports local prefix is the module path")
}

func TestTooling_NpmWorkspaceDoesNotIncludeGo(t *testing.T) {
	var pkg struct {
		Workspaces []string `json:"workspaces"`
	}
	require.NoError(t, json.Unmarshal([]byte(readRepoFile(t, "package.json")), &pkg))
	assert.Equal(t, []string{"integrations/specsmd", "integrations/installer"}, pkg.Workspaces)

	goMod := readRepoFile(t, "go.mod")
	assert.Regexp(t, regexp.MustCompile(`(?m)^module github\.com/MorozFir/clodus$`), goMod)

	// EN: The root vendor/ directory must not exist: upstream sources live in third_party/specsmd, and a root vendor/ would switch Go tooling into vendor mode.
	// RU: Корневого каталога vendor/ быть не должно: исходники апстрима лежат в third_party/specsmd, а корневой vendor/ переключил бы инструменты Go в режим vendor.
	_, err := os.Stat(filepath.Join(repoRoot, "vendor"))
	require.True(t, os.IsNotExist(err), "the repository root must not contain vendor/")
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, "go", "list", "./...")
	cmd.Dir = repoRoot
	// EN: The flags are cleared so that the result does not depend on a -mod override of the caller.
	// RU: Флаги сбрасываются, чтобы результат не зависел от переопределения -mod у вызывающей стороны.
	cmd.Env = append(os.Environ(), "GOFLAGS=")
	out, err := cmd.CombinedOutput()
	require.NoError(t, err, "go list ./... without a root vendor directory:\n%s", out)
	packages := strings.Fields(string(out))
	assert.Contains(t, packages, "github.com/MorozFir/clodus/cmd/clodus")
	assert.Contains(t, packages, "github.com/MorozFir/clodus/internal/app")
	for _, p := range packages {
		assert.NotContains(t, p, "integrations/specsmd", "the npm workspace holds no Go packages")
	}
}
