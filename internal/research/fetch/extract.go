package fetch

import (
	"errors"

	// EN: The readability and HTML parsing modules are pinned for the implementation.
	// RU: Модули readability и разбора HTML зафиксированы для реализации.
	_ "github.com/go-shiori/go-readability"
	_ "golang.org/x/net/html"
)

// EN: ErrUnsupportedContent reports a content type the extractor does not handle; the message carries the type.
// RU: ErrUnsupportedContent сообщает о типе содержимого, который извлекатель не обрабатывает; сообщение содержит тип.
var ErrUnsupportedContent = errors.New("unsupported content")

// EN: Extract returns the title and the normalized main text of a response body of the given content type.
// RU: Extract возвращает заголовок и нормализованный основной текст тела ответа заданного типа содержимого.
func Extract(_ []byte, _, _ string) (title, text string, err error) {
	return "", "", ErrNotImplemented
}
