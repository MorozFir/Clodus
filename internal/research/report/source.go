package report

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/fetch"
)

// EN: Page is the stored text of a fetched page; Truncated reports that the stored text is cut.
// RU: Page - сохраненный текст загруженной страницы; Truncated сообщает, что сохраненный текст обрезан.
type Page struct {
	Text      string
	Truncated bool
}

// EN: Source looks up a page of the session fetch log by URL.
// RU: Source ищет страницу в журнале загрузок сессии по URL.
type Source interface {
	Lookup(ctx context.Context, url string) (page Page, found bool, err error)
}

type fetchLogSource struct {
	log     *fetch.Log
	session string
}

// EN: NewFetchLogSource returns a Source over the entries of one session of the fetch log.
// RU: NewFetchLogSource возвращает Source над записями одной сессии журнала загрузок.
func NewFetchLogSource(log *fetch.Log, session string) Source {
	return &fetchLogSource{log: log, session: session}
}

// EN: Lookup implements Source.
// RU: Lookup реализует Source.
func (s *fetchLogSource) Lookup(_ context.Context, _ string) (Page, bool, error) {
	return Page{}, false, ErrNotImplemented
}
