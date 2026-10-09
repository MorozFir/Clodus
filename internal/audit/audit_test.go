package audit_test

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/audit"
)

var hexDigest = regexp.MustCompile(`^[0-9a-f]{64}$`)

// EN: readLines returns the lines of the audit log and checks that the file ends with a newline.
// RU: readLines возвращает строки журнала аудита и проверяет, что файл оканчивается переводом строки.
func readLines(t *testing.T, dir string) []string {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, "audit.log"))
	require.NoError(t, err)
	if len(data) == 0 {
		return nil
	}
	require.True(t, bytes.HasSuffix(data, []byte("\n")), "the log must end with a newline")
	return strings.Split(strings.TrimSuffix(string(data), "\n"), "\n")
}

func TestHashArgs_IsHexSHA256(t *testing.T) {
	cases := map[string][]byte{
		"empty":   {},
		"nil":     nil,
		"json":    []byte(`{"url":"https://example.invalid/page"}`),
		"binary":  {0x00, 0xff, 0x10, 0x0a},
		"unicode": []byte("документ"),
	}
	for name, raw := range cases {
		t.Run(name, func(t *testing.T) {
			sum := sha256.Sum256(raw)

			got := audit.HashArgs(raw)

			assert.Equal(t, hex.EncodeToString(sum[:]), got)
		})
	}
}

func TestWrite_AppendsOneJSONLine(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })

	first := audit.Event{Tool: "web_fetch", ArgsHash: audit.HashArgs([]byte(`{"url":"https://a.invalid"}`)), Status: "ok"}
	require.NoError(t, logger.Write(ctx, first))

	lines := readLines(t, dir)
	require.Len(t, lines, 1)
	var rec map[string]any
	require.NoError(t, json.Unmarshal([]byte(lines[0]), &rec))
	assert.Len(t, rec, 4, "exactly the fields ts, tool, args_hash, status")
	assert.Equal(t, "web_fetch", rec["tool"])
	assert.Equal(t, first.ArgsHash, rec["args_hash"])
	assert.Equal(t, "ok", rec["status"])
	ts, ok := rec["ts"].(string)
	require.True(t, ok, "ts must be a string")
	parsed, err := time.Parse(time.RFC3339, ts)
	require.NoError(t, err)
	assert.WithinDuration(t, time.Now(), parsed, time.Minute)

	// EN: A second event is appended, the first line stays untouched.
	// RU: Второе событие дописывается, первая строка остается нетронутой.
	second := audit.Event{Tool: "rag_search", ArgsHash: audit.HashArgs([]byte(`{}`)), Status: "error"}
	require.NoError(t, logger.Write(ctx, second))
	after := readLines(t, dir)
	require.Len(t, after, 2)
	assert.Equal(t, lines[0], after[0])
	var rec2 map[string]any
	require.NoError(t, json.Unmarshal([]byte(after[1]), &rec2))
	assert.Equal(t, "rag_search", rec2["tool"])
	assert.Equal(t, "error", rec2["status"])
}

func TestWrite_FileMode0600(t *testing.T) {
	dir := t.TempDir()
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })
	require.NoError(t, logger.Write(context.Background(), audit.Event{Tool: "t", ArgsHash: audit.HashArgs(nil), Status: "ok"}))

	info, err := os.Stat(filepath.Join(dir, "audit.log"))

	require.NoError(t, err)
	assert.Equal(t, os.FileMode(0o600), info.Mode().Perm())
}

func TestWrite_NoArgumentContent(t *testing.T) {
	dir := t.TempDir()
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })
	secret := `{"url":"https://private.invalid/token=s3cr3t-value","query":"confidential phrase"}`

	require.NoError(t, logger.Write(context.Background(), audit.Event{
		Tool: "web_fetch", ArgsHash: audit.HashArgs([]byte(secret)), Status: "ok",
	}))

	raw, err := os.ReadFile(filepath.Join(dir, "audit.log"))
	require.NoError(t, err)
	assert.NotContains(t, string(raw), "s3cr3t-value")
	assert.NotContains(t, string(raw), "confidential phrase")
	assert.NotContains(t, string(raw), "private.invalid")
	var rec map[string]any
	require.NoError(t, json.Unmarshal(bytes.TrimSpace(raw), &rec))
	assert.Regexp(t, hexDigest, rec["args_hash"])
}

func TestWrite_ConcurrentWritesStayLineAtomic(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })

	const writers = 40
	var wg sync.WaitGroup
	for i := range writers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			assert.NoError(t, logger.Write(ctx, audit.Event{
				Tool: fmt.Sprintf("tool-%d", i), ArgsHash: audit.HashArgs([]byte{byte(i)}), Status: "ok",
			}))
		}()
	}
	wg.Wait()

	lines := readLines(t, dir)
	require.Len(t, lines, writers)
	seen := map[string]bool{}
	for _, line := range lines {
		var rec map[string]any
		require.NoError(t, json.Unmarshal([]byte(line), &rec), line)
		seen[rec["tool"].(string)] = true
	}
	assert.Len(t, seen, writers)
}

func TestOpen_UnwritableDirNamesPath(t *testing.T) {
	// EN: The parent of the target directory is a regular file, so the directory cannot exist.
	// RU: Родитель целевого каталога - обычный файл, поэтому каталог не может существовать.
	blocker := filepath.Join(t.TempDir(), "blocker")
	require.NoError(t, os.WriteFile(blocker, []byte("x"), 0o600))
	dir := filepath.Join(blocker, ".clodus")

	logger, err := audit.Open(dir)

	require.Error(t, err)
	assert.Nil(t, logger)
	assert.Contains(t, err.Error(), dir)
}

// EN: randomText builds a valid UTF-8 string from a set that includes JSON-significant characters.
// RU: randomText строит корректную UTF-8 строку из набора, включающего значимые для JSON символы.
func randomText(rng *rand.Rand, n int) string {
	alphabet := []rune("abcXYZ019 _-./\"\\\n\t{}[]:,éя世")
	out := make([]rune, n)
	for i := range out {
		out[i] = alphabet[rng.Intn(len(alphabet))]
	}
	return string(out)
}

// EN: Property: every Write appends exactly one JSON line and never copies a digest-sized part of the arguments.
// RU: Свойство: каждый Write дописывает ровно одну JSON-строку и не копирует часть аргументов размером с дайджест.
func TestWrite_PropertyOneLineNoArgumentContent(t *testing.T) {
	ctx := context.Background()
	dir := t.TempDir()
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })
	rng := rand.New(rand.NewSource(20261009))
	const window = 65 // EN: one byte more than the hex digest / RU: на байт больше hex-дайджеста

	for i := range 100 {
		tool := randomText(rng, 1+rng.Intn(24))
		status := randomText(rng, 1+rng.Intn(8))
		args := make([]byte, 80+rng.Intn(120))
		for j := range args {
			args[j] = byte('A' + rng.Intn(26)) // EN: letters only, no JSON escaping / RU: только буквы, без экранирования
		}

		require.NoError(t, logger.Write(ctx, audit.Event{Tool: tool, ArgsHash: audit.HashArgs(args), Status: status}))

		lines := readLines(t, dir)
		require.Len(t, lines, i+1, "iteration %d", i)
		last := lines[len(lines)-1]
		var rec map[string]any
		require.NoError(t, json.Unmarshal([]byte(last), &rec), "iteration %d", i)
		assert.Equal(t, tool, rec["tool"], "iteration %d", i)
		assert.Equal(t, status, rec["status"], "iteration %d", i)
		for start := 0; start+window <= len(args); start++ {
			if strings.Contains(last, string(args[start:start+window])) {
				t.Fatalf("iteration %d: the line contains %d bytes of the arguments", i, window)
			}
		}
	}
}
