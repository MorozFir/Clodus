package guard_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

const minFragment = 40

// EN: findIn runs Find and requires that it does not fail.
// RU: findIn выполняет Find и требует, чтобы он не завершался ошибкой.
func findIn(t *testing.T, idx *guard.Index, text string) (string, bool) {
	t.Helper()
	path, found, err := idx.Find(t.Context(), text)
	require.NoError(t, err)
	return path, found
}

func TestIndex_FindsVerbatimFragmentAtThreshold(t *testing.T) {
	idx := guard.NewIndex(newMemSource("ledger/store.go", ledgerSource), minFragment)

	path, found := findIn(t, idx, frag(ledgerSource, 30, minFragment))

	assert.True(t, found, "a fragment of exactly the minimal length is a hit")
	assert.Equal(t, "ledger/store.go", path)
	longer, foundLonger := findIn(t, idx, "unrelated words "+frag(ledgerSource, 30, minFragment+25)+" more unrelated words")
	assert.True(t, foundLonger, "a longer fragment with surrounding text is a hit")
	assert.Equal(t, "ledger/store.go", longer)
}

func TestIndex_FindsFragmentWithDifferentWhitespace(t *testing.T) {
	src := newMemSource("a.go", "func  (s *Store)\tReconcile(ctx   context.Context,\n\t\tbatch []Entry) error {\n\n\treturn nil\n}\n")
	idx := guard.NewIndex(src, minFragment)

	path, found := findIn(t, idx, "func (s *Store) Reconcile(ctx context.Context, batch []Entry) error { return nil }")

	assert.True(t, found, "whitespace runs are equal")
	assert.Equal(t, "a.go", path)
}

func TestIndex_ReportsFirstTrackedPath(t *testing.T) {
	src := newMemSource("a.go", ledgerSource, "b.go", ledgerSource, "c.go", "something else entirely\n")
	idx := guard.NewIndex(src, minFragment)

	path, found := findIn(t, idx, frag(ledgerSource, 40, 80))

	assert.True(t, found)
	assert.Equal(t, "a.go", path, "the first tracked file that contains the fragment is reported")
}

func TestIndex_FragmentOneBelowThresholdPasses(t *testing.T) {
	idx := guard.NewIndex(newMemSource("a.go", ledgerSource), minFragment)

	_, belowFound := findIn(t, idx, frag(ledgerSource, 30, minFragment-1))
	_, atFound := findIn(t, idx, frag(ledgerSource, 30, minFragment))

	assert.False(t, belowFound, "one character below the threshold passes")
	assert.True(t, atFound, "the same text at the threshold is a hit")
}

func TestIndex_ShortQueryNeverHits(t *testing.T) {
	idx := guard.NewIndex(newMemSource("a.go", "short\n"), minFragment)

	_, found := findIn(t, idx, "short")
	_, empty := findIn(t, idx, "")
	_, spaces := findIn(t, idx, "   \n\t  ")
	_, fileHit := findIn(t, idx, norm(ledgerSource))

	assert.False(t, found, "a whole file shorter than the threshold cannot be matched")
	assert.False(t, empty)
	assert.False(t, spaces)
	assert.False(t, fileHit, "text that is not in any tracked file passes")
}

func TestIndex_CountsCharactersNotBytes(t *testing.T) {
	cyrillic := strings.Repeat("привет мир ", 8)
	idx := guard.NewIndex(newMemSource("ru.txt", cyrillic), minFragment)

	_, below := findIn(t, idx, frag(cyrillic, 0, minFragment-1))
	_, at := findIn(t, idx, frag(cyrillic, 0, minFragment))

	assert.False(t, below, "39 characters take 70 bytes and are still below the threshold")
	assert.True(t, at)
}

func TestIndex_ReflectsAddedFile(t *testing.T) {
	src := newMemSource("a.go", "package a\n")
	idx := guard.NewIndex(src, minFragment)
	query := frag(ledgerSource, 0, 90)
	_, before := findIn(t, idx, query)

	src.put("new/store.go", ledgerSource)
	path, after := findIn(t, idx, query)

	assert.False(t, before)
	assert.True(t, after, "a file added after the index was built is found by the next query")
	assert.Equal(t, "new/store.go", path)
}

func TestIndex_ReflectsEditedFile(t *testing.T) {
	oldText := "alpha bravo charlie delta echo foxtrot golf hotel india juliet kilo lima mike november oscar papa\n"
	newText := "quebec romeo sierra tango uniform victor whiskey xray yankee zulu one two three four five six seven\n"
	oldQuery := frag(oldText, 15, 75)
	newQuery := frag(newText, 15, 75)

	t.Run("source with stat", func(t *testing.T) {
		src := newMemSource("a.go", oldText)
		idx := guard.NewIndex(src, minFragment)
		_, oldBefore := findIn(t, idx, oldQuery)

		src.put("a.go", newText)
		_, oldAfter := findIn(t, idx, oldQuery)
		_, newAfter := findIn(t, idx, newQuery)

		assert.True(t, oldBefore)
		assert.False(t, oldAfter, "the removed text is no longer found")
		assert.True(t, newAfter, "the new text is found")
	})
	t.Run("source without stat", func(t *testing.T) {
		src := newMemSource("a.go", oldText)
		idx := guard.NewIndex(plainSource{inner: src}, minFragment)
		_, oldBefore := findIn(t, idx, oldQuery)

		src.put("a.go", newText)
		_, oldAfter := findIn(t, idx, oldQuery)
		_, newAfter := findIn(t, idx, newQuery)

		assert.True(t, oldBefore)
		assert.False(t, oldAfter, "without size and time every file is read again")
		assert.True(t, newAfter)
	})
}

func TestIndex_ReflectsRemovedFile(t *testing.T) {
	src := newMemSource("a.go", ledgerSource, "b.go", "package b\n")
	idx := guard.NewIndex(src, minFragment)
	query := frag(ledgerSource, 0, 90)
	_, before := findIn(t, idx, query)

	src.remove("a.go")
	_, after := findIn(t, idx, query)

	assert.True(t, before)
	assert.False(t, after, "a file that is no longer tracked is not matched")
}

func TestIndex_UnchangedFilesNotReread(t *testing.T) {
	other := "package other\n\nfunc Different(ctx context.Context) error { return somethingElse(ctx, otherOptions) }\n"
	src := newMemSource("a.go", ledgerSource, "b.go", other, "c.go", "package c\n")
	idx := guard.NewIndex(src, minFragment)
	query := frag(ledgerSource, 0, 90)
	_, first := findIn(t, idx, query)
	afterBuild := src.totalReads()

	_, second := findIn(t, idx, query)
	afterSecond := src.totalReads()
	readsOfA, readsOfB := src.readCount("a.go"), src.readCount("b.go")
	src.put("b.go", other+"// edited\n")
	_, third := findIn(t, idx, query)

	assert.True(t, first)
	assert.True(t, second)
	assert.True(t, third)
	assert.Positive(t, afterBuild, "the first query builds the index")
	assert.Equal(t, afterBuild, afterSecond, "nothing changed, so no file is read again")
	assert.Equal(t, readsOfA, src.readCount("a.go"), "the unchanged file is not read again after another file changed")
	assert.Greater(t, src.readCount("b.go"), readsOfB, "the edited file is read again")
}

func TestIndex_SkipsFilesOverSizeLimit(t *testing.T) {
	big := ledgerSource + strings.Repeat("// padding line that makes the file larger than the limit\n", 40)
	src := newMemSource("big.go", big, "small.go", "package small\n\nfunc Tiny(ctx context.Context) error { return smallCall(ctx, smallOptions) }\n")
	idx := guard.NewIndex(src, minFragment, guard.WithMaxFileBytes(500))

	_, bigHit := findIn(t, idx, frag(ledgerSource, 0, 90))
	path, smallHit := findIn(t, idx, "func Tiny(ctx context.Context) error { return smallCall(ctx, smallOptions) }")

	assert.False(t, bigHit, "a file over the size limit is skipped, also its beginning")
	assert.True(t, smallHit, "a file within the limit is indexed")
	assert.Equal(t, "small.go", path)
}

func TestIndex_SkipsBinaryFiles(t *testing.T) {
	text := frag(ledgerSource, 0, 90)
	src := newMemSource(
		"blob.bin", "\x00\x01\x02 "+ledgerSource,
		"late-nul.txt", ledgerSource,
	)
	idx := guard.NewIndex(src, minFragment)

	path, found := findIn(t, idx, text)

	assert.True(t, found, "the text file is indexed")
	assert.Equal(t, "late-nul.txt", path, "the binary file (NUL byte in the first 8 KiB) is skipped")
}

func TestIndex_StopsAtTotalLimit(t *testing.T) {
	var pairs []string
	for _, letter := range []string{"a", "b", "c", "d", "e"} {
		pairs = append(pairs, "f"+letter+".txt", strings.Repeat(letter, 100)+"\n")
	}
	src := newMemSource(pairs...)
	idx := guard.NewIndex(src, minFragment, guard.WithMaxTotalBytes(250))

	_, firstHit := findIn(t, idx, strings.Repeat("a", 100))
	_, lastHit := findIn(t, idx, strings.Repeat("e", 100))

	assert.True(t, firstHit, "files within the total limit are indexed")
	assert.False(t, lastHit, "files beyond the total limit are not indexed")
	assert.Less(t, src.totalReads(), 5, "reading stops at the total limit")
}

func TestIndex_ListError(t *testing.T) {
	errList := errors.New("list failed")
	src := newMemSource("a.go", ledgerSource)
	src.listErr = errList
	idx := guard.NewIndex(src, minFragment)

	path, found, err := idx.Find(t.Context(), frag(ledgerSource, 0, 90))

	require.ErrorIs(t, err, errList, "a list error is returned")
	assert.False(t, found)
	assert.Empty(t, path)
}

func TestIndex_ReadErrorSkipsFile(t *testing.T) {
	src := newMemSource("bad.go", ledgerSource, "good.go", ledgerSource)
	src.readErrs["bad.go"] = errors.New("permission denied")
	idx := guard.NewIndex(src, minFragment)

	path, found, err := idx.Find(t.Context(), frag(ledgerSource, 0, 90))

	require.NoError(t, err, "a single unreadable file is skipped")
	assert.True(t, found)
	assert.Equal(t, "good.go", path)
}

func TestIndex_ContextCancelled(t *testing.T) {
	idx := guard.NewIndex(newMemSource("a.go", ledgerSource), minFragment)
	ctx, cancel := context.WithCancel(t.Context())
	cancel()

	_, found, err := idx.Find(ctx, frag(ledgerSource, 0, 90))

	require.ErrorIs(t, err, context.Canceled)
	assert.False(t, found)
}

func TestIndex_IsLazy(t *testing.T) {
	src := newMemSource("a.go", ledgerSource)

	idx := guard.NewIndex(src, minFragment)

	assert.NotNil(t, idx)
	assert.Zero(t, src.listCalls, "constructing the index touches no file")
	assert.Zero(t, src.totalReads())
	_, found := findIn(t, idx, frag(ledgerSource, 0, 90))
	assert.True(t, found)
	assert.Positive(t, src.listCalls, "the first query lists the files")
}
