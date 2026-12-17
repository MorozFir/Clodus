package fetch

import (
	"bytes"
	"errors"
	"fmt"
	"mime"
	"net/url"
	"strings"

	readability "github.com/go-shiori/go-readability"
	"golang.org/x/net/html"
)

// EN: ErrUnsupportedContent reports a content type the extractor does not handle; the message carries the type.
// RU: ErrUnsupportedContent сообщает о типе содержимого, который извлекатель не обрабатывает; сообщение содержит тип.
var ErrUnsupportedContent = errors.New("unsupported content")

// EN: mediaType returns the media type of a Content-Type header value without parameters, in lower case.
// RU: mediaType возвращает тип носителя из значения заголовка Content-Type без параметров, в нижнем регистре.
func mediaType(contentType string) string {
	parsed, _, err := mime.ParseMediaType(contentType)
	if err != nil {
		return strings.ToLower(strings.TrimSpace(strings.SplitN(contentType, ";", 2)[0]))
	}
	return parsed
}

// EN: Extract returns the title and the normalized main text of a response body of the given content type.
// EN: HTML goes through the readability extractor, plain text is returned as is, any other type is unsupported.
// RU: Extract возвращает заголовок и нормализованный основной текст тела ответа заданного типа содержимого.
// RU: HTML проходит через извлекатель readability, простой текст возвращается как есть, остальные типы не поддерживаются.
func Extract(body []byte, contentType, pageURL string) (title, text string, err error) {
	kind := mediaType(contentType)
	switch kind {
	case "text/html", "application/xhtml+xml":
		parsed, perr := url.Parse(pageURL)
		if perr != nil {
			parsed = nil
		}
		// EN: The body is already UTF-8: parse it directly so that the extractor runs no charset detection of its own.
		// RU: Тело уже в UTF-8: разбираем его напрямую, чтобы извлекатель не определял кодировку заново.
		doc, herr := html.Parse(bytes.NewReader(body))
		if herr != nil {
			return "", "", fmt.Errorf("parse html: %w", herr)
		}
		article, rerr := readability.FromDocument(doc, parsed)
		if rerr != nil {
			return "", "", fmt.Errorf("extract main content: %w", rerr)
		}
		return normalizeLine(article.Title), normalizeText(article.TextContent), nil
	case "text/plain":
		return "", strings.ToValidUTF8(string(body), "�"), nil
	default:
		return "", "", fmt.Errorf("%w: %s", ErrUnsupportedContent, kind)
	}
}

// EN: normalizeLine collapses every run of white space to one space and trims the ends.
// RU: normalizeLine сворачивает любую последовательность пробельных символов в один пробел и обрезает края.
func normalizeLine(s string) string {
	return strings.Join(strings.Fields(s), " ")
}

// EN: normalizeText normalizes every line, drops repeated blank lines and trims the text.
// RU: normalizeText нормализует каждую строку, убирает повторяющиеся пустые строки и обрезает текст.
func normalizeText(s string) string {
	s = strings.ReplaceAll(strings.ReplaceAll(s, "\r\n", "\n"), "\r", "\n")
	lines := strings.Split(s, "\n")
	out := make([]string, 0, len(lines))
	blank := false
	for _, line := range lines {
		line = normalizeLine(line)
		if line == "" {
			blank = len(out) > 0
			continue
		}
		if blank {
			out = append(out, "")
			blank = false
		}
		out = append(out, line)
	}
	return strings.Join(out, "\n")
}
