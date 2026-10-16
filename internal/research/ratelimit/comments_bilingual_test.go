package ratelimit_test

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

var (
	latinWord = regexp.MustCompile(`[A-Za-z]{2,}`)
	cyrillic  = regexp.MustCompile(`[\x{0400}-\x{04FF}]`)
)

// EN: commentBlocks returns the comment blocks of a Go source: consecutive full-line comments form one block and a
// EN: trailing comment after code is a block of its own. Directive comments are skipped.
// RU: commentBlocks возвращает блоки комментариев Go-файла: подряд идущие строки-комментарии образуют один блок, а
// RU: комментарий в конце строки с кодом - отдельный блок. Директивные комментарии пропускаются.
func commentBlocks(src string) []string {
	var blocks []string
	var cur []string
	flush := func() {
		if len(cur) > 0 {
			blocks = append(blocks, strings.Join(cur, "\n"))
			cur = nil
		}
	}
	for _, line := range strings.Split(src, "\n") {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "//") {
			text := strings.TrimSpace(strings.TrimPrefix(trimmed, "//"))
			if strings.HasPrefix(trimmed, "//go:") || strings.HasPrefix(trimmed, "//nolint") {
				flush()
				continue
			}
			cur = append(cur, text)
			continue
		}
		flush()
		if i := strings.Index(line, " //"); i >= 0 && strings.Count(line[:i], `"`)%2 == 0 && strings.Count(line[:i], "`")%2 == 0 {
			blocks = append(blocks, strings.TrimSpace(line[i+3:]))
		}
	}
	flush()
	return blocks
}

func TestTestFiles_EveryCommentBlockIsBilingual(t *testing.T) {
	files, err := filepath.Glob("*_test.go")
	require.NoError(t, err)
	files = append(files,
		"../config/limits_test.go",
		"../tools/subcommands_test.go",
		"../ratelimit_wiring_test.go",
		"../../app/research_usage_test.go",
	)
	require.Greater(t, len(files), 4)
	for _, file := range files {
		raw, err := os.ReadFile(file)
		require.NoError(t, err, file)
		for _, block := range commentBlocks(string(raw)) {
			if len(latinWord.FindAllString(block, -1)) < 2 {
				continue
			}
			assert.True(t, cyrillic.MatchString(block), "%s: comment block without a Russian line: %q", file, block)
		}
	}
}
