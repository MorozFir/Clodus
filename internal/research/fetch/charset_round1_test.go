package fetch_test

import (
	"math/rand"
	"net/http"
	"strings"
	"sync"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"golang.org/x/text/encoding/charmap"
	"golang.org/x/text/encoding/japanese"
)

// EN: fetchRecovering fetches the URL and reports a panic of the fetch code as a test error instead of a crash.
// RU: fetchRecovering загружает URL и сообщает о панике кода загрузки как об ошибке теста, а не как о падении.
func fetchRecovering(t *testing.T, srvURL string, f func(string) (string, error)) (text string, panicked bool) {
	t.Helper()
	defer func() {
		if r := recover(); r != nil {
			panicked = true
			t.Errorf("fetch panicked: %v", r)
		}
	}()
	text, err := f(srvURL)
	if err != nil {
		t.Errorf("fetch failed: %v", err)
	}
	return text, false
}

// EN: A meta http-equiv Content-Type whose content holds invalid UTF-8 bytes before "charset" does not panic and
// EN: declares the charset exactly as written: the windows-1251 body is decoded as windows-1251 (finding f-3c72f2a7232e).
// RU: Meta http-equiv Content-Type, чей content содержит невалидные байты UTF-8 перед "charset", не вызывает панику и
// RU: объявляет кодировку ровно как записано: тело windows-1251 декодируется как windows-1251 (замечание f-3c72f2a7232e).
func TestFetch_MetaContentWithInvalidBytesBeforeCharsetIsDecoded(t *testing.T) {
	para := strings.Repeat("Очередь сообщений хранит задачи до обработки. ", 10)
	head := "<meta http-equiv=\"Content-Type\" content=\"\xcf\xf0\xe8\xe2\xe5\xf2\xfb charset=windows-1251\">"
	body := append([]byte("<!DOCTYPE html><html><head>"+head+"<title>"), encodeAs(t, charmap.Windows1251, "Очереди</title></head><body><article><p>"+para+"</p><p>"+para+"</p></article></body></html>")...)
	srv := newServer(t, staticHandler("text/html", body))
	fetcher := fetcherFor(limits(), srv)

	text, panicked := fetchRecovering(t, srv.URL, func(u string) (string, error) {
		page, err := fetcher.Fetch(fetchCtx(t), u)
		return page.Text, err
	})

	if !panicked {
		assert.Contains(t, text, "Очередь сообщений хранит задачи до обработки.")
	}
}

// EN: A meta content whose letters change length when lower-cased (U+023A) before "charset" keeps the declared
// EN: charset: an ISO-8859-2 body is decoded as ISO-8859-2 (finding f-3c72f2a7232e).
// RU: Meta content, буквы которого меняют длину при приведении к нижнему регистру (U+023A) перед "charset", сохраняет
// RU: объявленную кодировку: тело ISO-8859-2 декодируется как ISO-8859-2 (замечание f-3c72f2a7232e).
func TestFetch_MetaContentWithCaseExpandingLetterBeforeCharsetIsDecoded(t *testing.T) {
	phrase := "Příliš žluťoučký kůň úpěl ďábelské ódy."
	para := strings.Repeat(phrase+" ", 10)
	head := "<meta http-equiv=\"Content-Type\" content=\"text/html; \u023a\u023a\u023a\u023a charset=iso-8859-2\">"
	body := append([]byte("<!DOCTYPE html><html><head>"+head+"<title>"), encodeAs(t, charmap.ISO8859_2, "Fronta</title></head><body><article><p>"+para+"</p><p>"+para+"</p></article></body></html>")...)
	srv := newServer(t, staticHandler("text/html", body))
	fetcher := fetcherFor(limits(), srv)

	text, panicked := fetchRecovering(t, srv.URL, func(u string) (string, error) {
		page, err := fetcher.Fetch(fetchCtx(t), u)
		return page.Text, err
	})

	if !panicked {
		assert.Contains(t, text, phrase)
	}
}

// EN: For any bytes in the content of a meta http-equiv Content-Type, Fetch does not panic.
// EN: Generator: 300 contents of 0..40 random bytes drawn from arbitrary bytes, "charset", "=", spaces, quotes and
// EN: U+023A, fixed seed 20261041 (finding f-3c72f2a7232e).
// RU: Для любых байт в content элемента meta http-equiv Content-Type Fetch не паникует.
// RU: Генератор: 300 значений content из 0..40 случайных байт из произвольных байт, "charset", "=", пробелов, кавычек и
// RU: U+023A, фиксированное зерно 20261041 (замечание f-3c72f2a7232e).
func TestFetch_PropertyMetaContentBytesNeverPanic(t *testing.T) {
	rng := rand.New(rand.NewSource(20261041))
	pieces := []string{"charset", "CHARSET", "=", " ", "\t", ";", "Ⱥ", "ⱥ", "İ", "windows-1251", "utf-8", "koi8-r"}
	var mu sync.Mutex
	var current []byte
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		mu.Lock()
		body := current
		mu.Unlock()
		w.Header().Set("Content-Type", "text/html")
		_, _ = w.Write(body)
	}))
	fetcher := fetcherFor(limits(), srv)

	for i := 0; i < 300; i++ {
		var content []byte
		for n := rng.Intn(41); n > 0; n-- {
			if rng.Intn(3) == 0 {
				content = append(content, pieces[rng.Intn(len(pieces))]...)
			} else {
				content = append(content, byte(rng.Intn(256)))
			}
		}
		content = []byte(strings.NewReplacer(`"`, "", "<", "", ">", "").Replace(string(content)))
		body := append([]byte(`<html><head><meta http-equiv="Content-Type" content="`), content...)
		body = append(body, []byte(`"></head><body><p>`+strings.Repeat("Text of the page. ", 8)+`</p></body></html>`)...)
		mu.Lock()
		current = body
		mu.Unlock()

		func() {
			defer func() {
				if r := recover(); r != nil {
					t.Errorf("iteration %d: panic %v on content %q", i, r, content)
				}
			}()
			_, _ = fetcher.Fetch(fetchCtx(t), srv.URL)
		}()
	}
}

// EN: asciiHeadBytes is the length of the pure ASCII head of the bodies below: larger than the 32 KiB that the charset
// EN: sniffer scores.
// RU: asciiHeadKiB - длина чисто ASCII-начала тел ниже: больше 32 КиБ, по которым оценивает кодировку анализатор.
const asciiHeadBytes = 40 * 1024

// EN: longASCIIHead returns about asciiHeadBytes of English sentences.
// RU: longASCIIHead возвращает около asciiHeadBytes английских предложений.
func longASCIIHead() string {
	sentence := "Message queues keep tasks until they are processed and allow retries. "
	return strings.Repeat(sentence, asciiHeadBytes/len(sentence)+1)
}

// EN: A page without a declared charset in a legacy encoding whose non-ASCII text starts after more than 32 KiB of
// EN: ASCII keeps that text (finding f-57764475dfa8).
// RU: Страница без объявленной кодировки в устаревшей кодировке, чей не-ASCII текст начинается после более чем 32 КиБ
// RU: ASCII, сохраняет этот текст (замечание f-57764475dfa8).
func TestFetch_UndeclaredLegacyTextAfterLongASCIIHeadIsSniffed(t *testing.T) {
	tests := []struct {
		name string
		enc  func(string) []byte
		want string
		text string
	}{
		{
			name: "ShiftJIS",
			enc:  func(s string) []byte { return encodeAs(t, japanese.ShiftJIS, s) },
			text: "日本語の記事です。キューはメッセージを処理まで保持します。",
		},
		{
			name: "ISO88591",
			enc:  func(s string) []byte { return encodeAs(t, charmap.ISO8859_1, s) },
			text: "Le café sert une crème brûlée à la française près de l'église, où l'été commence tôt.",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name+"Plain", func(t *testing.T) {
			body := tt.enc(longASCIIHead() + "\n" + tt.text + "\n")
			require.Greater(t, len(body), 32*1024)
			srv := newServer(t, staticHandler("text/plain", body))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Contains(t, page.Text, tt.text)
			assert.False(t, page.Truncated)
		})
		t.Run(tt.name+"HTML", func(t *testing.T) {
			html := "<!DOCTYPE html><html><head><title>Queues</title></head><body><article><p>" + longASCIIHead() +
				"</p><p>" + tt.text + "</p></article></body></html>"
			body := tt.enc(html)
			require.Greater(t, len(body), 32*1024)
			srv := newServer(t, staticHandler("text/html", body))

			page, err := fetcherFor(limits(), srv).Fetch(fetchCtx(t), srv.URL)

			require.NoError(t, err)
			assert.Contains(t, page.Text, tt.text)
			assert.False(t, page.Truncated)
		})
	}
}
