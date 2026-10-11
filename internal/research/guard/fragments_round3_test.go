package guard_test

import (
	"bytes"
	"fmt"
	"log/slog"
	"math/rand"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

// EN: findRecovered runs Find and reports a panic as a value instead of crashing the test binary.
// RU: findRecovered выполняет Find и сообщает о панике значением, не обрушивая тестовый бинарник.
func findRecovered(t *testing.T, idx *guard.Index, query string) (found bool, panicked any, err error) {
	t.Helper()
	defer func() { panicked = recover() }()
	_, found, err = idx.Find(t.Context(), query)
	return found, nil, err
}

// EN: A tracked file that ends with an invalid UTF-8 byte does not make the scan panic when the query ends with the
// EN: replacement character at the same place.
// RU: Отслеживаемый файл, оканчивающийся недопустимым байтом UTF-8, не вызывает панику поиска, когда запрос оканчивается
// RU: символом замены на том же месте.
func TestIndex_InvalidUTF8AtFileEndDoesNotPanic(t *testing.T) {
	prefix := strings.Repeat("abcdefghijklmnopqrstuvwxy", 4)
	cases := []struct {
		name string
		body string
	}{
		{"latin1_tail_byte", prefix + "\xe9"},
		{"cp1251_tail_byte", prefix + "\xff"},
		{"two_invalid_tail_bytes", prefix + "\xe9\xe8"},
		{"replacement_character_tail", prefix + "\uFFFD"},
		{"invalid_byte_before_ascii_tail", prefix + "\xe9" + "ab"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			idx := guard.NewIndex(newMemSource("legacy.txt", tc.body), 80)
			decoded := []rune(string([]rune(tc.body)))
			// EN: The last 80 characters hold the replacement characters and no window of letters only.
			// RU: Последние 80 символов содержат символы замены и не содержат окна только из букв.
			query := string(decoded[len(decoded)-80:])

			_, panicked, err := findRecovered(t, idx, query)

			assert.Nil(t, panicked, "the scan does not slice past the end of the file text")
			assert.NoError(t, err)
		})
	}
}

// EN: For any file with a random byte tail and any query cut from it, the scan does not panic, and an ASCII window of the
// EN: file is always found.
// RU: Для любого файла со случайным байтовым хвостом и любого запроса, вырезанного из него, поиск не паникует, а
// RU: ASCII-окно файла всегда находится.
func TestIndex_PropertyRandomByteTailsDoNotPanic(t *testing.T) {
	rng := rand.New(rand.NewSource(20261031))
	for iteration := range 200 {
		prefix := randomString(rng, lowerAlpha, 90+rng.Intn(60))
		tail := make([]byte, 1+rng.Intn(4))
		for k := range tail {
			tail[k] = byte(1 + rng.Intn(255))
		}
		body := prefix + string(tail)
		idx := guard.NewIndex(newMemSource("legacy.txt", body), 80)

		decoded := []rune(string([]rune(body)))
		from := rng.Intn(len(decoded) - 80)
		queries := map[string]string{
			"tail_window": string(decoded[from:]),
			"full_text":   string(decoded),
		}
		for name, query := range queries {
			_, panicked, err := findRecovered(t, idx, query)
			assert.Nil(t, panicked, "iteration %d, %s, tail %q", iteration, name, tail)
			assert.NoError(t, err, "iteration %d, %s", iteration, name)
		}

		start := rng.Intn(len(prefix) - 80)
		found, panicked, err := findRecovered(t, idx, prefix[start:start+80+rng.Intn(len(prefix)-start-79)])
		assert.Nil(t, panicked, "iteration %d, ascii window", iteration)
		assert.NoError(t, err)
		assert.True(t, found, "iteration %d: an ASCII window of the file is found, tail %q", iteration, tail)
	}
}

// EN: A workspace that is not a repository leaves the fragment guard without tracked files: queries pass, and exactly one
// EN: warn entry says so, not one per query.
// RU: Рабочий каталог вне репозитория оставляет защиту фрагментов без отслеживаемых файлов: запросы проходят, а одна
// RU: запись warn сообщает об этом, не по записи на запрос.
func TestCheckQuery_NotARepositoryWarnsOnce(t *testing.T) {
	dir := t.TempDir()
	t.Setenv("GIT_CEILING_DIRECTORIES", filepath.Dir(dir))
	var logs bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	g := guard.New(newDetector(t), guard.NewIndex(guard.GitSource{Dir: dir}, 80),
		guard.NewPolicy(guard.Settings{}, endpointsOf()), guard.WithLogger(logger))

	for i := range 3 {
		err := g.CheckQuery(t.Context(), webQuery(fmt.Sprintf("explain %d %s", i, frag(ledgerSource, 10, 100))))
		require.NoError(t, err, "without tracked files nothing is a fragment of the repository")
	}

	warns := 0
	for _, line := range strings.Split(logs.String(), "\n") {
		if strings.Contains(line, "level=WARN") {
			warns++
		}
	}
	assert.Equal(t, 1, warns, "one warn entry for the inactive fragment scan, got log:\n%s", logs.String())
	assert.NotContains(t, logs.String(), "level=ERROR", "an absent repository is not a failure")
}
