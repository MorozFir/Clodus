package fetch_test

import (
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/text/encoding/charmap"
	"golang.org/x/text/encoding/japanese"
	"golang.org/x/text/encoding/unicode"

	"github.com/MorozFir/clodus/internal/research/fetch"
)

const (
	cyrillicSentence = "Очередь сообщений хранит задачи до обработки и позволяет повторять попытки. "
	designSentence   = "The team and the reader of this article are in the habit of reading the notes on the design of the system. "
	englishSentence  = "The message queue stores tasks until they are processed and allows retrying failed attempts. "
)

// EN: A declared charset wins over the content of the bytes: the Content-Type parameter beats a meta element, and the
// EN: header charset is used for HTML, XHTML and plain text alike.
// RU: Объявленная кодировка важнее содержимого байт: параметр Content-Type важнее элемента meta, а кодировка из заголовка
// RU: применяется к HTML, XHTML и простому тексту одинаково.
func TestFetch_DeclaredCharsetFromHeaderWins(t *testing.T) {
	cyrillic := strings.Repeat(cyrillicSentence, 20)
	tests := []struct {
		name        string
		contentType string
		body        []byte
		wantText    string
	}{
		{
			name:        "html windows-1251 in the header",
			contentType: "text/html; charset=windows-1251",
			body:        encodeAs(t, charmap.Windows1251, articleHTML("", "Очереди сообщений", cyrillic)),
			wantText:    "Очередь сообщений хранит задачи до обработки",
		},
		{
			name:        "header windows-1251 beats a contradicting meta iso-8859-1",
			contentType: "text/html; charset=windows-1251",
			body:        encodeAs(t, charmap.Windows1251, articleHTML(`<meta charset="iso-8859-1">`, "Очереди сообщений", cyrillic)),
			wantText:    "позволяет повторять попытки",
		},
		{
			name:        "header utf-8 beats a contradicting meta windows-1251",
			contentType: "text/html; charset=utf-8",
			body:        []byte(articleHTML(`<meta charset="windows-1251">`, "Очереди сообщений", cyrillic)),
			wantText:    "Очередь сообщений хранит задачи до обработки",
		},
		{
			name:        "header charset in upper case with quotes",
			contentType: `text/plain; charset="WINDOWS-1251"`,
			body:        encodeAs(t, charmap.Windows1251, cyrillic),
			wantText:    "Очередь сообщений хранит задачи до обработки",
		},
		{
			name:        "plain text shift_jis in the header",
			contentType: "text/plain; charset=shift_jis",
			body:        encodeAs(t, japanese.ShiftJIS, strings.Repeat("日本語の記事です。キューはメッセージを処理まで保持します。", 20)),
			wantText:    "キューはメッセージを処理まで保持します",
		},
		{
			name:        "plain text iso-8859-1 in the header",
			contentType: "text/plain; charset=iso-8859-1",
			body:        encodeAs(t, charmap.ISO8859_1, strings.Repeat("The café serves a crème brûlée to every señor. ", 20)),
			wantText:    "The café serves a crème brûlée to every señor.",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler(tt.contentType, tt.body))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Contains(t, page.Text, tt.wantText)
			assert.NotContains(t, page.Text, "�", "no replacement characters in decoded text")
			assert.False(t, page.Truncated)
			assert.Equal(t, hashOf(page.Text), page.ContentHash)
		})
	}
}

// EN: A byte order mark declares the charset when the header names none: UTF-8, UTF-16 little and big endian, for HTML
// EN: and plain text; the mark itself is not part of the text.
// RU: Метка порядка байт объявляет кодировку, когда заголовок ее не называет: UTF-8, UTF-16 с прямым и обратным порядком,
// RU: для HTML и простого текста; сама метка в текст не входит.
func TestFetch_DeclaredCharsetFromBOMWins(t *testing.T) {
	cyrillic := strings.Repeat(cyrillicSentence, 20)
	doc := articleHTML("", "Очереди сообщений", cyrillic)
	tests := []struct {
		name        string
		contentType string
		body        []byte
		wantTitle   string
	}{
		{"html utf-8 bom", "text/html", append([]byte{0xef, 0xbb, 0xbf}, doc...), "Очереди сообщений"},
		{
			"html utf-16le bom", "text/html",
			encodeAs(t, unicode.UTF16(unicode.LittleEndian, unicode.UseBOM), doc), "Очереди сообщений",
		},
		{
			"html utf-16be bom", "text/html",
			encodeAs(t, unicode.UTF16(unicode.BigEndian, unicode.UseBOM), doc), "Очереди сообщений",
		},
		{"plain text utf-8 bom", "text/plain", append([]byte{0xef, 0xbb, 0xbf}, cyrillic...), ""},
		{
			"plain text utf-16le bom", "text/plain",
			encodeAs(t, unicode.UTF16(unicode.LittleEndian, unicode.UseBOM), cyrillic), "",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler(tt.contentType, tt.body))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Contains(t, page.Text, "Очередь сообщений хранит задачи до обработки")
			assert.Equal(t, tt.wantTitle, page.Title)
			assert.False(t, strings.HasPrefix(page.Text, "\uFEFF"), "the byte order mark is not part of the text")
			assert.NotContains(t, page.Text, "�")
			assert.False(t, page.Truncated)
		})
	}
}

// EN: A meta element declares the charset when neither the header nor a byte order mark does: meta charset and the
// EN: http-equiv form, with the legacy name of the charset.
// RU: Элемент meta объявляет кодировку, когда ее не объявляют ни заголовок, ни метка порядка байт: meta charset и форма
// RU: http-equiv с устаревшим именем кодировки.
func TestFetch_DeclaredCharsetFromMetaWins(t *testing.T) {
	cyrillic := strings.Repeat(cyrillicSentence, 20)
	japaneseText := strings.Repeat("日本語の記事です。キューはメッセージを処理まで保持します。", 20)
	tests := []struct {
		name      string
		body      []byte
		wantText  string
		wantTitle string
	}{
		{
			name:      "meta charset windows-1251",
			body:      encodeAs(t, charmap.Windows1251, articleHTML(`<meta charset="windows-1251">`, "Очереди сообщений", cyrillic)),
			wantText:  "Очередь сообщений хранит задачи до обработки",
			wantTitle: "Очереди сообщений",
		},
		{
			name: "meta http-equiv windows-1251",
			body: encodeAs(t, charmap.Windows1251, articleHTML(
				`<meta http-equiv="Content-Type" content="text/html; charset=windows-1251">`, "Очереди сообщений", cyrillic)),
			wantText:  "позволяет повторять попытки",
			wantTitle: "Очереди сообщений",
		},
		{
			name: "meta http-equiv shift_jis",
			body: encodeAs(t, japanese.ShiftJIS, articleHTML(
				`<meta http-equiv="Content-Type" content="text/html; charset=Shift_JIS">`, "キューの記事", japaneseText)),
			wantText:  "キューはメッセージを処理まで保持します",
			wantTitle: "キューの記事",
		},
		{
			name:      "meta charset utf-8 with ascii first kibibyte",
			body:      []byte(articleHTML(`<meta charset="utf-8">`, "Queues", strings.Repeat(englishSentence, 20)+cyrillic)),
			wantText:  "Очередь сообщений хранит задачи до обработки",
			wantTitle: "Queues",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler("text/html", tt.body))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Contains(t, page.Text, tt.wantText)
			assert.Equal(t, tt.wantTitle, page.Title)
			assert.NotContains(t, page.Text, "�")
			assert.False(t, page.Truncated)
		})
	}
}

// EN: An English UTF-8 page with one to three multibyte characters is not decoded a second time by the extractor
// EN: (finding f-d12c814b5dde): declared by the header and by meta, or not declared at all, the characters survive.
// RU: Английская страница UTF-8 с одним-тремя многобайтовыми символами не декодируется извлекателем второй раз (замечание
// RU: f-d12c814b5dde): объявлена заголовком и meta или не объявлена вовсе, символы сохраняются.
func TestFetch_EnglishUTF8WithFewMultibyteCharsIsNotReDecoded(t *testing.T) {
	tests := []struct {
		name        string
		contentType string
		meta        string
		phrase      string
	}{
		{"declared, one multibyte character", "text/html; charset=utf-8", `<meta charset="utf-8">`, "The café is open."},
		{"declared, two multibyte characters", "text/html; charset=utf-8", `<meta charset="utf-8">`, "The café is open — daily."},
		{"declared, three multibyte characters", "text/html; charset=utf-8", `<meta charset="utf-8">`, "The café is open — daily ©."},
		{"undeclared, one multibyte character", "text/html", "", "The café is open."},
		{"undeclared, three multibyte characters", "text/html", "", "The café is open — daily ©."},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			doc := articleHTML(tt.meta, "Design notes", strings.Repeat(designSentence, 15)+tt.phrase)
			srv := newServer(t, staticHandler(tt.contentType, []byte(doc)))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Contains(t, page.Text, tt.phrase)
			assert.NotContains(t, page.Text, "Ã", "no mojibake from a second decoding")
			assert.False(t, page.Truncated)
		})
	}
}

// EN: Extract parses HTML that is already UTF-8 as UTF-8: a few multibyte characters in an English page are kept
// EN: (finding f-d12c814b5dde).
// RU: Extract разбирает HTML, который уже в UTF-8, как UTF-8: несколько многобайтовых символов в английской странице
// RU: сохраняются (замечание f-d12c814b5dde).
func TestExtract_EnglishUTF8WithFewMultibyteCharsKeepsThem(t *testing.T) {
	doc := articleHTML(`<meta charset="utf-8">`, "Design notes", strings.Repeat(designSentence, 15)+"The café is open.")

	title, text, err := fetch.Extract([]byte(doc), "text/html", "https://example.test/page")

	require.NoError(t, err)
	assert.Equal(t, "Design notes", title)
	assert.Contains(t, text, "The café is open.")
	assert.NotContains(t, text, "Ã")
	assert.True(t, utf8.ValidString(text))
}

// EN: When the declared charset contradicts the bytes (declared UTF-8, body windows-1251) the declared charset is
// EN: used: the text is valid UTF-8, invalid sequences are replaced by the replacement character, the ASCII part is intact, nothing panics and the page is not truncated.
// RU: Когда объявленная кодировка противоречит байтам (объявлен UTF-8, тело в windows-1251), используется объявленная
// RU: кодировка: текст остается валидным UTF-8, невалидные последовательности заменены символом замены, ASCII-часть цела, паники нет, страница не усечена.
func TestFetch_DeclaredUTF8ButBodyWindows1251ReplacesInvalidSequences(t *testing.T) {
	mixed := strings.Repeat(englishSentence+cyrillicSentence, 10)
	tests := []struct {
		name        string
		contentType string
		body        []byte
	}{
		{"html", "text/html; charset=utf-8", encodeAs(t, charmap.Windows1251, articleHTML("", "Queues", mixed))},
		{"plain text", "text/plain; charset=utf-8", encodeAs(t, charmap.Windows1251, mixed)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			srv := newServer(t, staticHandler(tt.contentType, tt.body))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Equal(t, fetch.StatusOK, page.Status)
			assert.True(t, utf8.ValidString(page.Text), "the text is valid UTF-8")
			assert.Contains(t, page.Text, "\uFFFD", "invalid sequences are replaced, not silently dropped")
			assert.Contains(t, page.Text, "The message queue stores tasks until they are processed")
			assert.NotContains(t, page.Text, "Очередь сообщений хранит", "the declared charset is used, the bytes are not re-guessed")
			assert.False(t, page.Truncated)
			assert.LessOrEqual(t, len(page.Text), limits().MaxBytes)
			assert.Equal(t, hashOf(page.Text), page.ContentHash)
		})
	}
}
