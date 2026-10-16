package main_test

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestTooling_ToolsTargetInstallsPinnedGolangciLint(t *testing.T) {
	version := pinnedLintVersion(t)

	plan := dryRun(t, "tools")

	assert.Contains(t, plan, "go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@"+version)
	assert.Contains(t, dryRun(t, "check"), "golangci-lint run", "check keeps running golangci-lint run")
}

// EN: fakeLint writes a golangci-lint stand-in that prints the given version line.
// RU: fakeLint создает заменитель golangci-lint, печатающий заданную строку версии.
func fakeLint(t *testing.T, line string) string {
	t.Helper()
	dir := t.TempDir()
	script := "#!/bin/sh\necho '" + line + "'\n"
	require.NoError(t, os.WriteFile(filepath.Join(dir, "golangci-lint"), []byte(script), 0o700)) //nolint:gosec // G306: executable stub.
	return dir
}

func runLintVersion(t *testing.T, binDir string) error {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, "make", "-s", "-C", repoRoot, "lint-version")
	cmd.Env = append(os.Environ(), "PATH="+binDir+string(os.PathListSeparator)+os.Getenv("PATH"))
	out, err := cmd.CombinedOutput()
	t.Logf("make lint-version:\n%s", out)
	return err
}

func TestTooling_LintVersionAcceptsPrefixedAndUnprefixedOutput(t *testing.T) {
	version := pinnedLintVersion(t)
	bare := version[1:]
	cases := map[string]struct {
		line    string
		wantErr bool
	}{
		"unprefixed": {line: "golangci-lint has version " + bare + " built with go1.27 from abc on 2026-01-01", wantErr: false},
		"prefixed":   {line: "golangci-lint has version " + version + " built with go1.27 from abc on 2026-01-01", wantErr: false},
		"wrong":      {line: "golangci-lint has version 2.0.1 built with go1.27 from abc on 2026-01-01", wantErr: true},
		"wrong-v":    {line: "golangci-lint has version v1.64.8 built with go1.27 from abc on 2026-01-01", wantErr: true},
	}
	for name, tc := range cases {
		t.Run(name, func(t *testing.T) {
			err := runLintVersion(t, fakeLint(t, tc.line))
			if tc.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}
