package fetch_test

import (
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/charmap"
	"golang.org/x/text/encoding/japanese"
	"golang.org/x/text/encoding/unicode"
)

// EN: encodeAs converts UTF-8 text to the given encoding for use as a served body.
// RU: encodeAs преобразует текст UTF-8 в заданную кодировку для использования как отдаваемое тело.
func encodeAs(t *testing.T, enc encoding.Encoding, s string) []byte {
	t.Helper()
	encoded, err := enc.NewEncoder().String(s)
	require.NoError(t, err)
	return []byte(encoded)
}

// EN: articleHTML builds an HTML article with the given head fragment, title and paragraph repeated twice.
// RU: articleHTML строит HTML-статью с заданным фрагментом head, заголовком и абзацем, повторенным дважды.
func articleHTML(head, title, para string) string {
	return `<!DOCTYPE html><html><head>` + head + `<title>` + title + `</title></head><body><article><h1>` + title +
		`</h1><p>` + para + `</p><p>` + para + `</p></article></body></html>`
}

// EN: HTML and plain text in a legacy charset, declared by the Content-Type header, a meta element or a byte order
// EN: mark, is decoded before extraction: the text and the title keep their letters, a body within the limit is not
// EN: truncated and the content hash is the SHA-256 of the returned text.
// RU: HTML и простой текст в устаревшей кодировке, объявленной заголовком Content-Type, элементом meta или меткой порядка
// RU: байт, декодируются до извлечения: текст и заголовок сохраняют буквы, тело в пределах лимита не усекается, а хеш
// RU: содержимого равен SHA-256 возвращенного текста.
func TestFetch_LegacyCharsetIsDecodedBeforeExtraction(t *testing.T) {
	cyrillic := strings.Repeat("Очередь сообщений хранит задачи до обработки и позволяет повторять попытки. ", 20)
	latin := strings.Repeat("The café serves a crème brûlée and a naïve résumé to every señor. ", 20)
	japanese1 := strings.Repeat("日本語の記事です。キューはメッセージを処理まで保持します。", 20)
	utf8Text := strings.Repeat("Очередь сообщений хранит задачи до обработки. ", 20)

	tests := []struct {
		name        string
		contentType string
		body        []byte
		wantText    string
		wantTitle   string
	}{
		{
			name:        "windows-1251 declared by the Content-Type header",
			contentType: "text/html; charset=windows-1251",
			body:        encodeAs(t, charmap.Windows1251, articleHTML("", "Очереди сообщений", cyrillic)),
			wantText:    "Очередь сообщений хранит задачи до обработки",
			wantTitle:   "Очереди сообщений",
		},
		{
			name:        "windows-1251 declared by the header and a meta element",
			contentType: "text/html; charset=windows-1251",
			body:        encodeAs(t, charmap.Windows1251, articleHTML(`<meta charset="windows-1251">`, "Очереди сообщений", cyrillic)),
			wantText:    "позволяет повторять попытки",
			wantTitle:   "Очереди сообщений",
		},
		{
			name:        "iso-8859-1 declared by meta charset only",
			contentType: "text/html",
			body:        encodeAs(t, charmap.ISO8859_1, articleHTML(`<meta charset="iso-8859-1">`, "Café résumé", latin)),
			wantText:    "The café serves a crème brûlée and a naïve résumé",
			wantTitle:   "Café résumé",
		},
		{
			name:        "shift_jis declared by meta http-equiv",
			contentType: "text/html",
			body: encodeAs(t, japanese.ShiftJIS, articleHTML(
				`<meta http-equiv="Content-Type" content="text/html; charset=Shift_JIS">`, "キューの記事", japanese1)),
			wantText:  "キューはメッセージを処理まで保持します",
			wantTitle: "キューの記事",
		},
		{
			name:        "utf-8 with a byte order mark",
			contentType: "text/html",
			body:        append([]byte{0xef, 0xbb, 0xbf}, articleHTML("", "Очереди сообщений", utf8Text)...),
			wantText:    "Очередь сообщений хранит задачи до обработки",
			wantTitle:   "Очереди сообщений",
		},
		{
			name:        "utf-16le with a byte order mark and no declaration",
			contentType: "text/html",
			body: encodeAs(t, unicode.UTF16(unicode.LittleEndian, unicode.UseBOM),
				articleHTML("", "Очереди сообщений", utf8Text)),
			wantText:  "Очередь сообщений хранит задачи до обработки",
			wantTitle: "Очереди сообщений",
		},
		{
			name:        "xhtml in windows-1251 declared by the header",
			contentType: "application/xhtml+xml; charset=windows-1251",
			body:        encodeAs(t, charmap.Windows1251, articleHTML("", "Очереди сообщений", cyrillic)),
			wantText:    "Очередь сообщений хранит задачи до обработки",
			wantTitle:   "Очереди сообщений",
		},
		{
			name:        "plain text in windows-1251 declared by the header",
			contentType: "text/plain; charset=windows-1251",
			body:        encodeAs(t, charmap.Windows1251, cyrillic),
			wantText:    "Очередь сообщений хранит задачи до обработки",
		},
		{
			name:        "plain text in iso-8859-1 declared by the header",
			contentType: "text/plain; charset=iso-8859-1",
			body:        encodeAs(t, charmap.ISO8859_1, latin),
			wantText:    "The café serves a crème brûlée and a naïve résumé",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler(tt.contentType, tt.body))
			settings := limits()
			require.Less(t, len(tt.body), settings.MaxBytes, "precondition: the body is within the limit")

			page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Contains(t, page.Text, tt.wantText)
			assert.Equal(t, tt.wantTitle, page.Title)
			assert.NotContains(t, page.Text, "�", "no replacement characters in decoded text")
			assert.False(t, page.Truncated, "the body is within the limit")
			assert.Equal(t, hashOf(page.Text), page.ContentHash, "the hash covers the returned text")
		})
	}
}

// EN: A UTF-8 page with stray invalid bytes inside the limit keeps its valid text, is not truncated and the text stays
// EN: valid UTF-8 within the limit.
// RU: Страница UTF-8 с посторонними невалидными байтами в пределах лимита сохраняет валидный текст, не усекается, а текст
// RU: остается валидным UTF-8 в пределах лимита.
func TestFetch_UTF8PageWithInvalidBytesKeepsValidText(t *testing.T) {
	para := strings.Repeat("Очередь сообщений хранит задачи до обработки. ", 10)
	doc := []byte(articleHTML("", "Очереди", para+"\xff\xfe "+para))
	srv := newServer(t, staticHandler("text/html; charset=utf-8", doc))
	settings := limits()
	settings.MaxBytes = len(doc)

	page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.Contains(t, page.Text, "Очередь сообщений хранит задачи до обработки")
	assert.Equal(t, "Очереди", page.Title)
	assert.False(t, page.Truncated, "the body is exactly at the limit")
	assert.LessOrEqual(t, len(page.Text), settings.MaxBytes)
	assert.True(t, strings.ToValidUTF8(page.Text, "") == page.Text, "the text is valid UTF-8")
}

// EN: A body within the limit whose decoded text is longer than the limit (single-byte letters become two-byte runes)
// EN: is cut on a rune boundary and reported as truncated: the flag is true whenever the returned text is incomplete.
// RU: Тело в пределах лимита, чей декодированный текст длиннее лимита (однобайтовые буквы становятся двухбайтовыми
// RU: рунами), обрезается по границе руны и помечается усеченным: флаг истинен, когда возвращенный текст неполон.
func TestFetch_DecodedGrowthOverLimitIsTruncated(t *testing.T) {
	full := strings.Repeat("Очередь ", 8)
	body := encodeAs(t, charmap.Windows1251, full)
	srv := newServer(t, staticHandler("text/plain; charset=windows-1251", body))
	settings := limits()
	settings.MaxBytes = len(body)

	page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.True(t, page.Truncated, "the decoded text was cut, so it is incomplete")
	assert.LessOrEqual(t, len(page.Text), settings.MaxBytes)
	assert.True(t, strings.HasPrefix(full, page.Text), "the text is a prefix of the whole decoded text: %q", page.Text)
	assert.True(t, strings.HasPrefix(page.Text, "Очередь"), "the text starts with the decoded words: %q", page.Text)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
}
