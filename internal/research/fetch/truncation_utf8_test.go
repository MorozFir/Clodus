package fetch_test

import (
	"fmt"
	"math/rand"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: A body that is not longer than the limit is reported as truncated exactly when its decoded text does not fit the
// EN: limit, also when the body holds invalid UTF-8 bytes that a text decoder replaces by longer sequences; the text
// EN: never exceeds the limit.
// RU: Тело не длиннее лимита помечается усеченным ровно тогда, когда его декодированный текст не укладывается в лимит, в
// RU: том числе когда в теле есть невалидные байты UTF-8, которые декодер текста заменяет более длинными
// RU: последовательностями; текст никогда не превышает лимит.
func TestFetch_InvalidUTF8BodyWithinLimitIsTruncatedOnlyWhenDecodedTextOverflows(t *testing.T) {
	tests := []struct {
		name          string
		body          []byte
		limit         int
		wantTruncated bool
	}{
		{"latin-1 letters under the limit", []byte{0xe9, 'a', 0xe9, 'a', 0xe9, 'a'}, 24, false},
		{"single invalid byte below a roomy limit", []byte{0xff}, 4, false},
		{"invalid bytes with room for the decoded text", []byte{0xe9, 0xe9, 0xe9, 0xe9}, 16, false},
		{"valid body at the limit", []byte("abcdef"), 6, false},
		{"latin-1 letters whose decoded text exceeds the limit", []byte{0xe9, 'a', 0xe9, 'a', 0xe9, 'a'}, 8, true},
		{"invalid bytes whose decoded text exceeds the limit", []byte{0xe9, 0xe9, 0xe9, 0xe9}, 4, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			require.LessOrEqual(t, len(tt.body), tt.limit, "precondition: the body is within the limit")
			srv := newServer(t, staticHandler("text/plain", tt.body))
			settings := limits()
			settings.MaxBytes = tt.limit

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Equal(t, tt.wantTruncated, page.Truncated, "the flag is true exactly when the decoded text does not fit")
			assert.LessOrEqual(t, len(page.Text), tt.limit, "the text never exceeds the limit")
		})
	}
}

// EN: For any body of arbitrary bytes and limit L >= 1, Fetch returns text of at most L bytes; for a body longer than L
// EN: Truncated is true, and a text that was cut after decoding growth is flagged as well.
// RU: Для любого тела из произвольных байт и предела L >= 1 Fetch возвращает текст не длиннее L байт; для тела длиннее L
// RU: Truncated равен true, а текст, обрезанный после роста при декодировании, тоже помечается.
func TestFetch_PropertyArbitraryBytesTruncationAndTextBound(t *testing.T) {
	rng := rand.New(rand.NewSource(20261020))
	bodies := make([][]byte, 0, 60)
	for range 60 {
		body := make([]byte, rng.Intn(40))
		for i := range body {
			body[i] = byte(rng.Intn(256))
		}
		bodies = append(bodies, body)
	}
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var index int
		_, _ = fmt.Sscanf(r.URL.Path, "/body/%d", &index)
		w.Header().Set("Content-Type", "text/plain")
		_, _ = w.Write(bodies[index])
	}))
	for index, body := range bodies {
		limit := 1 + rng.Intn(48)
		settings := limits()
		settings.MaxBytes = limit

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), fmt.Sprintf("%s/body/%d", srv.URL, index))

		label := fmt.Sprintf("body %x limit %d", body, limit)
		require.NoError(t, err, label)
		if len(body) > limit {
			assert.True(t, page.Truncated, label)
		} else {
			whole, werr := fetcherFor(limits(), srv).Fetch(fetchCtx(t), fmt.Sprintf("%s/body/%d", srv.URL, index))
			require.NoError(t, werr, label)
			assert.Equal(t, whole.Text != page.Text, page.Truncated, label+": the flag is set when decoding growth cut the text")
		}
		assert.LessOrEqual(t, len(page.Text), limit, label)
	}
}
