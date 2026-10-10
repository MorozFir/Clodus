package fetch_test

import (
	"fmt"
	"math/rand"
	"net/http"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/charmap"
	"golang.org/x/text/encoding/unicode"
)

// EN: cutAtRune returns the longest prefix of s that is at most limit bytes long and ends on a rune boundary.
// RU: cutAtRune возвращает самый длинный префикс s не более limit байт, заканчивающийся на границе руны.
func cutAtRune(s string, limit int) string {
	if len(s) <= limit {
		return s
	}
	end := limit
	for end > 0 && !utf8.RuneStart(s[end]) {
		end--
	}
	return s[:end]
}

// EN: Text that grew by decoding beyond the limit is cut on a rune boundary and the page is reported as truncated,
// EN: whether the raw body is exactly at the limit or well below it (findings f-b9b91c41c875, f-bd6e8e50a72e).
// RU: Текст, выросший при декодировании сверх лимита, обрезается по границе руны, а страница помечается усеченной -
// RU: и когда сырое тело ровно в лимит, и когда оно заметно меньше (замечания f-b9b91c41c875, f-bd6e8e50a72e).
func TestFetch_TextGrownByDecodingAndCutIsTruncated(t *testing.T) {
	full := strings.Repeat("Очередь ", 8)
	body := encodeAs(t, charmap.Windows1251, full)
	require.Greater(t, len(full), len(body), "precondition: decoding makes the text longer")
	tests := []struct {
		name  string
		limit int
	}{
		{"raw body exactly at the limit", len(body)},
		{"raw body below the limit, text above it", len(full) - 20},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			require.LessOrEqual(t, len(body), tt.limit, "precondition: the raw body fits the limit")
			srv := newServer(t, staticHandler("text/plain; charset=windows-1251", body))
			settings := limits()
			settings.MaxBytes = tt.limit

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.True(t, page.Truncated, "the returned text is incomplete")
			assert.Equal(t, cutAtRune(full, tt.limit), page.Text)
			assert.True(t, utf8.ValidString(page.Text))
			assert.Equal(t, hashOf(page.Text), page.ContentHash, "the hash covers the returned text")
		})
	}
}

// EN: An HTML page whose raw body fits the limit but whose extracted text is longer than the limit (single-byte
// EN: letters become two-byte runes) is cut to the limit and reported as truncated.
// RU: HTML-страница, чье сырое тело укладывается в лимит, а извлеченный текст длиннее лимита (однобайтовые буквы
// RU: становятся двухбайтовыми), обрезается до лимита и помечается усеченной.
func TestFetch_ExtractedTextOverLimitIsTruncated(t *testing.T) {
	para := strings.Repeat("Очередь сообщений хранит задачи до обработки. ", 12)
	body := encodeAs(t, charmap.Windows1251, articleHTML("", "Очереди", para))
	srv := newServer(t, staticHandler("text/html; charset=windows-1251", body))
	whole, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)
	require.NoError(t, err)
	settings := limits()
	settings.MaxBytes = len(body)
	require.Greater(t, len(whole.Text), settings.MaxBytes, "precondition: the extracted text is longer than the raw body")

	page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.True(t, page.Truncated, "the returned text is incomplete")
	assert.LessOrEqual(t, len(page.Text), settings.MaxBytes)
	assert.True(t, utf8.ValidString(page.Text))
	assert.Equal(t, cutAtRune(whole.Text, settings.MaxBytes), page.Text)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
}

// EN: The text is cut on a rune boundary for every limit, so it is valid UTF-8, at most the limit long, lacks at most
// EN: three bytes of the limit and is a prefix of the whole text; the page is truncated.
// RU: Текст обрезается по границе руны при любом лимите: он валиден как UTF-8, не длиннее лимита, не добирает до лимита
// RU: более трех байт и является префиксом полного текста; страница усечена.
func TestFetch_TextCutOnRuneBoundary(t *testing.T) {
	body := strings.Repeat("aé日🚀Ж", 8)
	srv := newServer(t, staticHandler("text/plain; charset=utf-8", []byte(body)))
	for limit := 1; limit < len(body); limit++ {
		settings := limits()
		settings.MaxBytes = limit

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

		label := fmt.Sprintf("limit %d", limit)
		require.NoError(t, err, label)
		assert.True(t, page.Truncated, label)
		assert.True(t, utf8.ValidString(page.Text), label)
		assert.Equal(t, cutAtRune(body, limit), page.Text, label)
	}
}

// EN: Complete text is never reported as truncated: ASCII, UTF-8 and legacy bodies whose decoded text fits the limit,
// EN: also when the limit equals the text length.
// RU: Полный текст никогда не помечается усеченным: ASCII, UTF-8 и устаревшие кодировки, чей декодированный текст
// RU: укладывается в лимит, в том числе когда лимит равен длине текста.
func TestFetch_CompleteTextIsNotTruncated(t *testing.T) {
	cyrillic := strings.Repeat("Очередь ", 8)
	tests := []struct {
		name        string
		contentType string
		body        []byte
		limit       int
		wantText    string
	}{
		{"ascii below the limit", "text/plain", []byte("complete text"), 100, "complete text"},
		{"ascii exactly at the limit", "text/plain", []byte("complete text"), len("complete text"), "complete text"},
		{"utf-8 exactly at the limit", "text/plain; charset=utf-8", []byte(cyrillic), len(cyrillic), cyrillic},
		{
			"windows-1251 with the decoded text exactly at the limit", "text/plain; charset=windows-1251",
			encodeAs(t, charmap.Windows1251, cyrillic), len(cyrillic), cyrillic,
		},
		{
			"windows-1251 well below the limit", "text/plain; charset=windows-1251",
			encodeAs(t, charmap.Windows1251, cyrillic), 1000, cyrillic,
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler(tt.contentType, tt.body))
			settings := limits()
			settings.MaxBytes = tt.limit

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.False(t, page.Truncated)
			assert.Equal(t, tt.wantText, page.Text)
		})
	}
	t.Run("html below the limit", func(t *testing.T) {
		srv := newServer(t, staticHandler("text/html; charset=utf-8", []byte(articleHTML("", "Queues", englishSentence))))
		settings := limits()
		settings.MaxBytes = 4096

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

		require.NoError(t, err)
		assert.False(t, page.Truncated)
		assert.Contains(t, page.Text, strings.TrimSpace(englishSentence))
	})
}

// EN: A body cut by the byte limit in the middle of a multi-byte sequence keeps the declared UTF-8: the incomplete
// EN: trailing sequence is ignored and dropped, the earlier text is intact and the page is truncated.
// RU: Тело, обрезанное лимитом байт посреди многобайтовой последовательности, остается объявленным UTF-8: неполная
// RU: завершающая последовательность игнорируется и отбрасывается, предыдущий текст цел, страница усечена.
func TestFetch_CutInsideMultibyteSequenceKeepsUTF8AndIsTruncated(t *testing.T) {
	tests := []struct {
		name     string
		body     string
		limit    int
		wantText string
	}{
		{"inside a two-byte rune", "abЖЖ", 3, "ab"},
		{"inside a three-byte rune", "ab日日", 4, "ab"},
		{"after one byte of a four-byte rune", "ab🚀🚀", 3, "ab"},
		{"inside a four-byte rune after three bytes", "ab🚀🚀", 5, "ab"},
		{"after a whole rune and inside the next", "абвг", 5, "аб"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler("text/plain; charset=utf-8", []byte(tt.body)))
			settings := limits()
			settings.MaxBytes = tt.limit

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Equal(t, tt.wantText, page.Text)
			assert.True(t, page.Truncated)
			assert.NotContains(t, page.Text, "�", "the cut sequence leaves no replacement character")
		})
	}
}

// EN: An HTML page cut at every offset around the first Cyrillic letters, in the middle of a multi-byte sequence or
// EN: not, still yields valid UTF-8 text within the limit and is truncated.
// RU: HTML-страница, обрезанная по каждому смещению вокруг первых кириллических букв, посреди многобайтовой
// RU: последовательности или нет, дает валидный UTF-8 в пределах лимита и помечается усеченной.
func TestFetch_HTMLCutInsideMultibyteSequenceIsTruncated(t *testing.T) {
	doc := articleHTML("", "Queues", "Start. "+strings.Repeat("Очередь сообщений хранит задачи. ", 20))
	srv := newServer(t, staticHandler("text/html; charset=utf-8", []byte(doc)))
	first := strings.Index(doc, "Очередь")
	require.Positive(t, first)
	for limit := first; limit < first+40; limit++ {
		settings := limits()
		settings.MaxBytes = limit

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

		label := fmt.Sprintf("limit %d", limit)
		require.NoError(t, err, label)
		assert.True(t, page.Truncated, label)
		assert.True(t, utf8.ValidString(page.Text), label)
		assert.NotContains(t, page.Text, "�", label)
		assert.LessOrEqual(t, len(page.Text), limit, label)
	}
}

// EN: An undeclared UTF-8 body cut by the limit in the middle of a multi-byte sequence stays UTF-8: the validity check
// EN: ignores the incomplete trailing sequence, the Cyrillic text after the ASCII head is preserved up to the cut.
// RU: Тело UTF-8 без объявленной кодировки, обрезанное лимитом посреди многобайтовой последовательности, остается UTF-8:
// RU: проверка валидности игнорирует неполный хвост, кириллица после ASCII-начала сохраняется до места обрезки.
func TestFetch_UndeclaredUTF8CutMidSequenceStaysUTF8(t *testing.T) {
	body := strings.Repeat("a", asciiPrefixLen) + strings.Repeat("Очередь сообщений. ", 10)
	srv := newServer(t, staticHandler("text/plain", []byte(body)))
	for limit := asciiPrefixLen + 1; limit < asciiPrefixLen+10; limit++ {
		settings := limits()
		settings.MaxBytes = limit

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

		label := fmt.Sprintf("limit %d", limit)
		require.NoError(t, err, label)
		assert.True(t, page.Truncated, label)
		assert.Equal(t, cutAtRune(body, limit), page.Text, label)
	}
}

// EN: For any plain text body in a declared charset (UTF-8, windows-1251, ISO-8859-1, UTF-16 with a byte order mark)
// EN: and limit L >= 1, Fetch returns valid UTF-8 text of at most L bytes that is a prefix of the whole text, and
// EN: Truncated is true exactly when the returned text is shorter than the whole decoded text (generator: random
// EN: runes of the charset alphabet, L from 1 up to the whole text length plus a margin).
// RU: Для любого тела простого текста в объявленной кодировке (UTF-8, windows-1251, ISO-8859-1, UTF-16 с меткой порядка
// RU: байт) и предела L >= 1 Fetch возвращает валидный UTF-8 не длиннее L байт, являющийся префиксом полного текста, а
// RU: Truncated равен true ровно тогда, когда возвращенный текст короче полного декодированного (генератор: случайные
// RU: руны алфавита кодировки, L от 1 до длины полного текста плюс запас).
func TestFetch_PropertyTruncatedIffTextIncomplete(t *testing.T) {
	type charsetCase struct {
		contentType string
		enc         encoding.Encoding
		alphabet    []rune
	}
	cases := []charsetCase{
		{"text/plain; charset=utf-8", nil, []rune("abc def абвгде 日本語 🚀é")},
		{"text/plain; charset=windows-1251", charmap.Windows1251, []rune("abc def абвгдежзи ЖЗИ")},
		{"text/plain; charset=iso-8859-1", charmap.ISO8859_1, []rune("abc def éüñçà ÉÜ")},
		{"text/plain", unicode.UTF16(unicode.LittleEndian, unicode.UseBOM), []rune("abc def абв 日本 é")},
	}
	rng := rand.New(rand.NewSource(20261032))
	type sample struct {
		contentType string
		body        []byte
		whole       string
	}
	samples := make([]sample, 0, 80)
	for range 80 {
		c := cases[rng.Intn(len(cases))]
		runes := make([]rune, 1+rng.Intn(60))
		for i := range runes {
			runes[i] = c.alphabet[rng.Intn(len(c.alphabet))]
		}
		whole := string(runes)
		body := []byte(whole)
		if c.enc != nil {
			encoded, err := c.enc.NewEncoder().String(whole)
			require.NoError(t, err)
			body = []byte(encoded)
		}
		samples = append(samples, sample{c.contentType, body, whole})
	}
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var index int
		_, _ = fmt.Sscanf(r.URL.Path, "/body/%d", &index)
		w.Header().Set("Content-Type", samples[index].contentType)
		_, _ = w.Write(samples[index].body)
	}))
	for index, s := range samples {
		limit := 1 + rng.Intn(len(s.whole)+8)
		settings := limits()
		settings.MaxBytes = limit

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), fmt.Sprintf("%s/body/%d", srv.URL, index))

		label := fmt.Sprintf("sample %d (%s) limit %d of %d text bytes", index, s.contentType, limit, len(s.whole))
		require.NoError(t, err, label)
		assert.True(t, utf8.ValidString(page.Text), label)
		assert.LessOrEqual(t, len(page.Text), limit, label)
		assert.True(t, strings.HasPrefix(s.whole, page.Text), label)
		assert.Equal(t, page.Text != s.whole, page.Truncated, label)
		if len(s.whole) > limit {
			assert.True(t, page.Truncated, label)
		}
	}
}
