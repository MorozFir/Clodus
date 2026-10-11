package guard_test

import (
	"bytes"
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

const (
	// EN: longQueryRunes is the size of the query of the work-bound tests.
	// RU: longQueryRunes - размер запроса в тестах ограничения работы.
	longQueryRunes = 200_000
	// EN: scanBudget is the generous wall-clock bound of one scan of a long query over two large files; the work of a
	// EN: bounded scan is far below it, an unbounded scan of the fixture needs several times more.
	// RU: scanBudget - щедрая граница времени одного поиска по длинному запросу над двумя большими файлами; работа
	// RU: ограниченного поиска намного ниже, неограниченному поиску по образцу нужно в несколько раз больше.
	scanBudget = 2000 * time.Millisecond
	// EN: cancelBudget is the bound of a scan whose context ends after 100 ms; one large file takes about three seconds
	// EN: to scan without a bound.
	// RU: cancelBudget - граница поиска, контекст которого завершается через 100 мс; без ограничения один большой файл
	// RU: сканируется около трех секунд.
	cancelBudget = 1000 * time.Millisecond
)

// EN: heavySource is an index source with files of the maximal default size made of one repeated letter, so that every
// EN: anchor of the long query matches almost everywhere and never completes.
// RU: heavySource - источник индекса с файлами максимального размера по умолчанию из одной повторяющейся буквы, так
// RU: что каждый якорь длинного запроса почти везде совпадает частично и нигде не завершается.
func heavySource(files int) *memSource {
	src := newMemSource()
	for i := range files {
		src.put("big"+string(rune('a'+i))+".txt", strings.Repeat("a", 1<<20))
	}
	return src
}

// EN: heavyQuery returns a query of longQueryRunes characters whose windows are almost equal to the heavy file.
// RU: heavyQuery возвращает запрос из longQueryRunes символов, окна которого почти равны тяжелому файлу.
func heavyQuery() string {
	return strings.Repeat(strings.Repeat("a", 40)+"b", longQueryRunes/41+1)[:longQueryRunes]
}

// EN: The work of one scan is bounded in the query length: a 200 000 character query against a large file finishes within
// EN: the budget.
// RU: Работа одного поиска ограничена по длине запроса: запрос из 200 000 символов по большому файлу завершается в
// RU: пределах бюджета.
func TestIndex_LongQueryScanIsBounded(t *testing.T) {
	idx := guard.NewIndex(heavySource(2), 80)
	query := heavyQuery()

	started := time.Now()
	_, found, err := idx.Find(t.Context(), query)
	elapsed := time.Since(started)

	require.NoError(t, err)
	assert.False(t, found, "the long text is not part of any file")
	assert.Less(t, elapsed, scanBudget, "the scan work does not grow with the query length without a bound")
}

// EN: The scan observes the cancellation of the context while it runs inside one large file, not only between files.
// RU: Поиск замечает отмену контекста во время работы внутри одного большого файла, а не только между файлами.
func TestIndex_LongQueryScanHonoursContext(t *testing.T) {
	idx := guard.NewIndex(heavySource(1), 80)
	_, _, warmErr := idx.Find(t.Context(), "warm up the cache of the index with a short text that is not found anywhere in it")
	require.NoError(t, warmErr)
	ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
	defer cancel()

	started := time.Now()
	_, _, err := idx.Find(ctx, heavyQuery())
	elapsed := time.Since(started)

	if err != nil {
		assert.ErrorIs(t, err, context.DeadlineExceeded, "the only accepted failure is the deadline of the context")
	}
	assert.Less(t, elapsed, cancelBudget, "the scan stops when the context ends or finishes within the bound")
}

// EN: A long query still finds a verbatim fragment of a tracked file at its start.
// RU: Длинный запрос по-прежнему находит дословный фрагмент отслеживаемого файла в своем начале.
func TestIndex_LongQueryStillFindsVerbatimFragment(t *testing.T) {
	src := newMemSource("ledger/store.go", ledgerSource, "big.txt", strings.Repeat("a", 1<<19))
	idx := guard.NewIndex(src, minFragment)
	query := frag(ledgerSource, 10, 100) + " " + heavyQuery()

	path, found, err := idx.Find(t.Context(), query)

	require.NoError(t, err)
	assert.True(t, found, "a verbatim fragment at the start of a long query is a hit")
	assert.Equal(t, "ledger/store.go", path)
}

// EN: A late NUL byte (after the first 8 KiB) does not make a file binary: the file is indexed.
// RU: Нулевой байт после первых 8 КиБ не делает файл двоичным: файл индексируется.
func TestIndex_NulAfterSniffWindowKeepsFileIndexed(t *testing.T) {
	late := ledgerSource + "\n" + strings.Repeat("x", 9000) + "\x00"
	require.Greater(t, strings.IndexByte(late, 0), 8<<10, "the fixture has its first NUL byte after the sniff window")
	idx := guard.NewIndex(newMemSource("late-nul.txt", late), minFragment)

	path, found := findIn(t, idx, frag(ledgerSource, 0, 90))

	assert.True(t, found, "a NUL byte after the first 8 KiB leaves the file indexed")
	assert.Equal(t, "late-nul.txt", path)
}

// EN: A NUL byte within the first 8 KiB makes the file binary: it is skipped, a clean copy later in the list is reported.
// RU: Нулевой байт в первых 8 КиБ делает файл двоичным: он пропускается, сообщается чистая копия дальше в списке.
func TestIndex_NulInsideSniffWindowSkipsFile(t *testing.T) {
	early := ledgerSource + "\n\x00" + strings.Repeat("x", 9000)
	require.Less(t, strings.IndexByte(early, 0), 8<<10, "the fixture has its first NUL byte inside the sniff window")
	src := newMemSource("early-nul.txt", early, "clean.txt", ledgerSource)
	idx := guard.NewIndex(src, minFragment)

	path, found := findIn(t, idx, frag(ledgerSource, 0, 90))

	assert.True(t, found)
	assert.Equal(t, "clean.txt", path, "the file with an early NUL byte is skipped")
}

// EN: When the fragment index cannot be built the check stays closed and answers with a reasoned violation; the cause goes
// EN: to the log, not to the answer.
// RU: Когда индекс фрагментов построить не удалось, проверка остается закрытой и отвечает отклонением с причиной;
// RU: причина попадает в журнал, а не в ответ.
func TestCheckQuery_IndexUnavailableIsReasonedViolation(t *testing.T) {
	const cause = "git binary vanished"
	src := newMemSource()
	src.listErr = errors.New(cause)
	var logs bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	g := guard.New(newDetector(t), guard.NewIndex(src, 80), guard.NewPolicy(guard.Settings{}, endpointsOf()), guard.WithLogger(logger))

	err := g.CheckQuery(t.Context(), webQuery("explain "+frag(ledgerSource, 10, 100)))

	requireViolation(t, err, "guard-unavailable", "guard-unavailable")
	assert.NotContains(t, err.Error(), cause, "the answer does not carry the internal cause")
	assert.Contains(t, logs.String(), cause, "the cause is logged")
}

// EN: A short query never builds the index, so an unavailable source does not reject it.
// RU: Короткий запрос не строит индекс, поэтому недоступный источник его не отклоняет.
func TestCheckQuery_ShortQueryPassesWhenIndexUnavailable(t *testing.T) {
	src := newMemSource()
	src.listErr = errors.New("git binary vanished")
	g := newGuard(t, src, 80, guard.Settings{})

	err := g.CheckQuery(t.Context(), webQuery("short clean question"))

	assert.NoError(t, err)
}

// EN: Through the router the unavailable index is the reason `guard-unavailable` of every provider; no logger is needed.
// RU: Через маршрутизатор недоступный индекс - причина `guard-unavailable` каждого провайдера; логгер не нужен.
func TestRouter_IndexUnavailableGivesGuardUnavailableReason(t *testing.T) {
	src := newMemSource()
	src.listErr = errors.New("git binary vanished")
	a := fakeFor("a")
	r := buildRig(t, guard.Settings{}, src, nil, asProviders(a))

	_, err := r.router.Route(t.Context(), webQuery("explain "+frag(ledgerSource, 10, 100)))

	assert.Equal(t, "guard-unavailable", reasonsOf(t, err)[0].Reason)
	assert.Equal(t, 0, a.Calls(), "the provider is not called while the guard is unavailable")
}
