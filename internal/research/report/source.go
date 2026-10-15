package report

import (
	"context"
	"fmt"
	"sync"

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

// EN: fetchLogSource serves pages of one session from the fetch log. The entries are read on the first lookup and kept
// EN: for the life of the source, so one verification reads the log once; a source is built per verification.
// RU: fetchLogSource отдает страницы одной сессии из журнала загрузок. Записи читаются при первом обращении и хранятся
// RU: до конца жизни источника, поэтому одна проверка читает журнал один раз; источник строится на каждую проверку.
type fetchLogSource struct {
	log     *fetch.Log
	session string

	mu    sync.Mutex
	pages map[string]Page
}

// EN: NewFetchLogSource returns a Source over the entries of one session of the fetch log.
// RU: NewFetchLogSource возвращает Source над записями одной сессии журнала загрузок.
func NewFetchLogSource(log *fetch.Log, session string) Source {
	return &fetchLogSource{log: log, session: session}
}

// EN: Lookup implements Source. A URL matches the requested or the final address of an entry. The latest entry with
// EN: status ok supplies the text; a URL that was fetched only as unsupported content is found with no text.
// RU: Lookup реализует Source. URL совпадает с запрошенным или конечным адресом записи. Текст дает последняя запись
// RU: со статусом ok; URL, загруженный только как неподдерживаемое содержимое, найден без текста.
func (s *fetchLogSource) Lookup(ctx context.Context, url string) (Page, bool, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.pages == nil {
		entries, err := s.log.Entries(ctx, s.session)
		if err != nil {
			return Page{}, false, fmt.Errorf("read fetch log of session: %w", err)
		}
		s.pages = indexPages(entries)
	}
	page, found := s.pages[url]
	return page, found, nil
}

// EN: indexPages maps every requested and final address of the entries to its page.
// RU: indexPages сопоставляет каждому запрошенному и конечному адресу записей его страницу.
func indexPages(entries []fetch.Entry) map[string]Page {
	pages := make(map[string]Page, len(entries))
	for _, e := range entries {
		for _, key := range []string{e.URL, e.FinalURL} {
			if e.Status == fetch.StatusOK {
				pages[key] = pageOf(e)
			} else if _, seen := pages[key]; !seen {
				pages[key] = Page{}
			}
		}
	}
	return pages
}

// EN: pageOf converts a fetch log entry to a page; the truncation flag is set here and nowhere else. The log entry does not
// EN: carry the flag in this branch, so it is false until the integration switches it to the entry field.
// RU: pageOf преобразует запись журнала загрузок в страницу; признак обрезки задается здесь и больше нигде. Запись журнала
// RU: в этой ветке не несет признака, поэтому он равен false, пока интеграция не переключит его на поле записи.
func pageOf(e fetch.Entry) Page {
	return Page{Text: e.Text, Truncated: false}
}
