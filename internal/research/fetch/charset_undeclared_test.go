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
)

// EN: asciiPrefixLen is the length in bytes of the pure ASCII head of a document: longer than the first KiB that a
// EN: charset prescan looks at.
// RU: asciiPrefixLen - длина в байтах чисто ASCII-начала документа: больше первого КиБ, на который смотрит
// RU: предварительный разбор кодировки.
const asciiPrefixLen = 1100

// EN: requireASCIIHead checks the precondition of the fixtures: the first KiB of the body holds ASCII only.
// RU: requireASCIIHead проверяет предусловие фикстур: первый КиБ тела содержит только ASCII.
func requireASCIIHead(t *testing.T, body []byte) {
	t.Helper()
	require.Greater(t, len(body), 1024)
	for i, b := range body[:1024] {
		require.Less(t, b, byte(utf8.RuneSelf), "byte %d of the head is not ASCII", i)
	}
	require.False(t, strings.ContainsRune(string(body[:1024]), utf8.RuneError))
}

// EN: An HTML page without a declared charset whose body is valid UTF-8, with an ASCII-only first KiB and Cyrillic
// EN: text later, keeps the Cyrillic text in the text, the content hash and the title (findings f-75967623a111,
// EN: f-fc2c1da09f64).
// RU: HTML-страница без объявленной кодировки с валидным UTF-8, чей первый КиБ - только ASCII, а кириллица идет позже,
// RU: сохраняет кириллицу в тексте и хеше содержимого (замечания f-75967623a111, f-fc2c1da09f64).
func TestFetch_UndeclaredUTF8HTMLWithASCIIFirstKiB(t *testing.T) {
	body := fixture(t, "undeclared-utf8-ascii-kib.html")
	requireASCIIHead(t, body)
	srv := newServer(t, staticHandler("text/html", body))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.Contains(t, page.Text, "Message queues keep tasks until they are processed")
	assert.Contains(t, page.Text, "Очередь сообщений хранит задачи до обработки и позволяет повторять неудачные попытки с задержкой.")
	assert.Equal(t, "Message queues", page.Title)
	assert.NotContains(t, page.Text, "Ð", "no mojibake")
	assert.False(t, page.Truncated)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
}

// EN: A plain text page without a declared charset, valid UTF-8 with an ASCII-only first KiB and Cyrillic text later,
// EN: is returned unchanged (findings f-75967623a111, f-fc2c1da09f64).
// RU: Страница простого текста без объявленной кодировки, валидный UTF-8 с ASCII-only первым КиБ и кириллицей позже,
// RU: возвращается без изменений (замечания f-75967623a111, f-fc2c1da09f64).
func TestFetch_UndeclaredUTF8PlainWithASCIIFirstKiB(t *testing.T) {
	body := fixture(t, "undeclared-utf8-ascii-kib.txt")
	requireASCIIHead(t, body)
	srv := newServer(t, staticHandler("text/plain", body))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.Equal(t, string(body), page.Text, "the text is the body, byte for byte")
	assert.Equal(t, hashOf(string(body)), page.ContentHash)
	assert.False(t, page.Truncated)
}

// EN: shortUTF8Phrase is Cyrillic text that starts inside the first KiB of a body.
// RU: shortUTF8Phrase - кириллический текст, который начинается в первом КиБ тела.
const shortUTF8Phrase = "Привет, мир! Очередь сообщений хранит задачи."

// EN: assertShortUTF8 serves body with the content type and checks that the Cyrillic phrase survives.
// RU: assertShortUTF8 отдает body с заданным типом содержимого и проверяет, что кириллическая фраза сохранилась.
func assertShortUTF8(t *testing.T, contentType, body string) {
	t.Helper()
	srv := newServer(t, staticHandler(contentType, []byte(body)))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.Contains(t, page.Text, shortUTF8Phrase)
	assert.False(t, page.Truncated)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
}

// EN: A short undeclared UTF-8 plain text page (the Cyrillic text starts inside the first KiB) stays UTF-8.
// RU: Короткая страница простого текста UTF-8 без объявленной кодировки (кириллица начинается в первом КиБ) остается UTF-8.
func TestFetch_UndeclaredShortUTF8CyrillicPlain(t *testing.T) {
	assertShortUTF8(t, "text/plain", shortUTF8Phrase)
}

// EN: Same for HTML.
// RU: То же для HTML.
func TestFetch_UndeclaredShortUTF8CyrillicHTML(t *testing.T) {
	assertShortUTF8(t, "text/html", articleHTML("", "Привет", strings.Repeat(shortUTF8Phrase+" ", 6)))
}

// EN: For any valid UTF-8 text without a declared charset, Fetch returns that text unchanged as plain text, wherever
// EN: the first non-ASCII byte lies (generator: ASCII head of 0..2500 bytes, then a random mix of Cyrillic, Greek, CJK
// EN: and emoji runes).
// RU: Для любого валидного UTF-8 текста без объявленной кодировки Fetch возвращает этот текст без изменений как простой
// RU: текст, где бы ни лежал первый не-ASCII байт (генератор: ASCII-начало 0..2500 байт, затем случайная смесь рун
// RU: кириллицы, греческого, CJK и эмодзи).
func TestFetch_PropertyUndeclaredValidUTF8PlainIsUnchanged(t *testing.T) {
	rng := rand.New(rand.NewSource(20261031))
	alphabets := [][]rune{
		[]rune("абвгдеёжзийклмнопрстуфхцчшщъыьэюя"),
		[]rune("αβγδεζηθικλμνξοπρστυφχψω"),
		[]rune("日本語中文字漢"),
		[]rune("🚀🎉😀"),
		[]rune("éüñçß"),
	}
	bodies := make([]string, 0, 60)
	for range 60 {
		var sb strings.Builder
		for range rng.Intn(2500) {
			sb.WriteByte(byte('a' + rng.Intn(26)))
		}
		alphabet := alphabets[rng.Intn(len(alphabets))]
		for range 1 + rng.Intn(120) {
			if rng.Intn(6) == 0 {
				sb.WriteByte(' ')
			}
			sb.WriteRune(alphabet[rng.Intn(len(alphabet))])
		}
		bodies = append(bodies, sb.String())
	}
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var index int
		_, _ = fmt.Sscanf(r.URL.Path, "/body/%d", &index)
		w.Header().Set("Content-Type", "text/plain")
		_, _ = fmt.Fprint(w, bodies[index])
	}))
	for index, body := range bodies {
		require.True(t, utf8.ValidString(body), "generator precondition")

		page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), fmt.Sprintf("%s/body/%d", srv.URL, index))

		require.NoError(t, err, "body %d", index)
		assert.True(t, body == page.Text, "body %d (%d bytes) is returned unchanged", index, len(body))
		assert.False(t, page.Truncated, "body %d", index)
	}
}

// EN: Without any declaration a body that is not valid UTF-8 is sniffed as a legacy charset (windows-1251 fixture) and
// EN: the Cyrillic text is preserved, as HTML.
// RU: Без всякого объявления тело, не являющееся валидным UTF-8, определяется как устаревшая кодировка (фикстура
// RU: windows-1251), кириллица сохраняется в HTML.
func TestFetch_UndeclaredWindows1251HTMLIsSniffed(t *testing.T) {
	assertSniffedHTML(t, "windows-1251.html", "Очередь сообщений хранит задачи до обработки и позволяет повторять неудачные попытки с задержкой.", "Очереди сообщений")
}

// EN: Same for windows-1251 served as plain text.
// RU: То же для windows-1251, отданной как простой текст.
func TestFetch_UndeclaredWindows1251PlainIsSniffed(t *testing.T) {
	assertSniffedPlain(t, "windows-1251.html", "Очередь сообщений хранит задачи до обработки и позволяет повторять неудачные попытки с задержкой.")
}

// EN: Same for an ISO-8859-1 fixture (accented Latin letters), as HTML.
// RU: То же для фикстуры ISO-8859-1 (латинские буквы с диакритикой), в HTML.
func TestFetch_UndeclaredISO88591HTMLIsSniffed(t *testing.T) {
	assertSniffedHTML(t, "iso-8859-1.html", "The café serves a crème brûlée to every señor and señora.", "Café résumé")
}

// EN: Same for ISO-8859-1 as plain text.
// RU: То же для ISO-8859-1 как простого текста.
func TestFetch_UndeclaredISO88591PlainIsSniffed(t *testing.T) {
	assertSniffedPlain(t, "iso-8859-1.html", "The café serves a crème brûlée to every señor and señora.")
}

// EN: Same for a Shift_JIS fixture (Japanese text), as HTML.
// RU: То же для фикстуры Shift_JIS (японский текст), в HTML.
func TestFetch_UndeclaredShiftJISHTMLIsSniffed(t *testing.T) {
	assertSniffedHTML(t, "shift_jis.html", "キューはメッセージを処理まで保持し、失敗した処理を遅延付きで再試行します。", "キューの記事")
}

// EN: Same for Shift_JIS as plain text.
// RU: То же для Shift_JIS как простого текста.
func TestFetch_UndeclaredShiftJISPlainIsSniffed(t *testing.T) {
	assertSniffedPlain(t, "shift_jis.html", "キューはメッセージを処理まで保持し、失敗した処理を遅延付きで再試行します。")
}

// EN: assertSniffedHTML serves a fixture as HTML without a charset declaration and checks that the text and title are preserved.
// RU: assertSniffedHTML отдает фикстуру как HTML без объявления кодировки и проверяет сохранность текста и заголовка.
func assertSniffedHTML(t *testing.T, name, wantText, wantTitle string) {
	t.Helper()
	body := fixture(t, name)
	require.False(t, utf8.Valid(body), "precondition: the fixture is not valid UTF-8")
	srv := newServer(t, staticHandler("text/html", body))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.Contains(t, page.Text, wantText)
	assert.Equal(t, wantTitle, page.Title)
	assert.NotContains(t, page.Text, "�")
	assert.False(t, page.Truncated)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
}

// EN: assertSniffedPlain serves a fixture as plain text without a charset declaration and checks that the text is preserved.
// RU: assertSniffedPlain отдает фикстуру как простой текст без объявления кодировки и проверяет сохранность текста.
func assertSniffedPlain(t *testing.T, name, wantText string) {
	t.Helper()
	body := fixture(t, name)
	require.False(t, utf8.Valid(body), "precondition: the fixture is not valid UTF-8")
	srv := newServer(t, staticHandler("text/plain", body))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.Contains(t, page.Text, wantText)
	assert.NotContains(t, page.Text, "�")
	assert.False(t, page.Truncated)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
}

// EN: Degenerate bodies do not break decoding: an empty plain text body gives empty text with the hash of the empty
// EN: string, a body of a byte order mark only gives empty text, and arbitrary binary-looking bytes give valid UTF-8.
// RU: Вырожденные тела не ломают декодирование: пустое тело простого текста дает пустой текст с хешем пустой строки, тело
// RU: из одной метки порядка байт дает пустой текст, а произвольные байты дают валидный UTF-8.
func TestFetch_DegenerateBodiesDecodeWithoutError(t *testing.T) {
	t.Run("empty_body", func(t *testing.T) { assertDegenerate(t, nil, "", true) })
	t.Run("utf8_byte_order_mark_only", func(t *testing.T) { assertDegenerate(t, []byte{0xef, 0xbb, 0xbf}, "", true) })
	t.Run("utf16_byte_order_mark_only", func(t *testing.T) { assertDegenerate(t, []byte{0xff, 0xfe}, "", true) })
	t.Run("odd_length_utf16_body", func(t *testing.T) { assertDegenerate(t, []byte{0xff, 0xfe, 'a', 0x00, 'b'}, "", false) })
	t.Run("binary_looking_bytes", func(t *testing.T) {
		assertDegenerate(t, []byte{0x00, 0x80, 0xff, 0xfe, 0x81, 0x9f, 0xc3, 0x28, 0xe2, 0x82}, "", false)
	})
}

// EN: assertDegenerate serves body as plain text and checks that decoding gives valid UTF-8 and, if exact, wantText.
// RU: assertDegenerate отдает body как простой текст и проверяет валидный UTF-8 и, если exact, равенство wantText.
func assertDegenerate(t *testing.T, body []byte, wantText string, wantExact bool) {
	t.Helper()
	srv := newServer(t, staticHandler("text/plain", body))

	page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

	require.NoError(t, err)
	assert.True(t, utf8.ValidString(page.Text))
	assert.False(t, page.Truncated)
	assert.Equal(t, hashOf(page.Text), page.ContentHash)
	if wantExact {
		assert.Equal(t, wantText, page.Text)
	}
}
