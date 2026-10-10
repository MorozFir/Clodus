package fetch_test

import (
	"fmt"
	"math/rand"
	"net/http"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: A body that is not longer than the limit is never reported as truncated, also when it holds invalid UTF-8 bytes
// EN: that a text decoder would replace by longer sequences; the text never exceeds the limit.
// RU: Тело не длиннее лимита никогда не помечается усеченным, в том числе когда в нем есть невалидные байты UTF-8,
// RU: которые декодер текста заменил бы более длинными последовательностями; текст никогда не превышает лимит.
func TestFetch_InvalidUTF8BodyWithinLimitIsNotTruncated(t *testing.T) {
	tests := []struct {
		name  string
		body  []byte
		limit int
	}{
		{"latin-1 letters under the limit", []byte{0xe9, 'a', 0xe9, 'a', 0xe9, 'a'}, 8},
		{"single invalid byte at the limit", []byte{0xff}, 1},
		{"invalid bytes exactly at the limit", []byte{0xe9, 0xe9, 0xe9, 0xe9}, 4},
		{"valid body at the limit", []byte("abcdef"), 6},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			require.LessOrEqual(t, len(tt.body), tt.limit, "precondition: the body is within the limit")
			srv := newServer(t, staticHandler("text/plain", tt.body))
			settings := limits()
			settings.MaxBytes = tt.limit

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.False(t, page.Truncated, "the body is not longer than the limit")
			assert.LessOrEqual(t, len(page.Text), tt.limit, "the text never exceeds the limit")
		})
	}
}

// EN: For any body of arbitrary bytes and limit L >= 1 with len(body) <= L, Fetch returns Truncated == false and text of
// EN: at most L bytes; for a longer body Truncated is true and the text is still at most L bytes.
// RU: Для любого тела из произвольных байт и предела L >= 1 при len(body) <= L Fetch возвращает Truncated == false и
// RU: текст не длиннее L байт; для более длинного тела Truncated равен true, а текст по-прежнему не длиннее L байт.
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
		assert.Equal(t, len(body) > limit, page.Truncated, label)
		assert.LessOrEqual(t, len(page.Text), limit, label)
	}
}
