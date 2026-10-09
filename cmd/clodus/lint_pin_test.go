package main_test

import (
	"context"
	"os/exec"
	"regexp"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: dryRun returns the commands that `make -n <target>` would execute.
// RU: dryRun возвращает команды, которые выполнил бы `make -n <target>`.
func dryRun(t *testing.T, target string) string {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	out, err := exec.CommandContext(ctx, "make", "-n", "-C", repoRoot, target).CombinedOutput()
	require.NoError(t, err, "make -n %s:\n%s", target, out)
	return string(out)
}

func pinnedLintVersion(t *testing.T) string {
	t.Helper()
	m := regexp.MustCompile(`(?m)^GOLANGCI_LINT_VERSION\s*[:?]?=\s*(v\d+\.\d+\.\d+)`).FindStringSubmatch(readRepoFile(t, "Makefile"))
	require.NotNil(t, m, "GOLANGCI_LINT_VERSION is pinned in the Makefile")
	return m[1]
}

func TestTooling_LintTargetUsesPinnedGolangciLintVersion(t *testing.T) {
	version := pinnedLintVersion(t)

	plan := dryRun(t, "lint")

	assert.Contains(t, plan, version, "the lint target must run or verify golangci-lint %s", version)
}

func TestTooling_CheckTargetUsesPinnedGolangciLintVersion(t *testing.T) {
	version := pinnedLintVersion(t)

	plan := dryRun(t, "check")

	assert.Contains(t, plan, version, "the check target must run or verify golangci-lint %s", version)
}
