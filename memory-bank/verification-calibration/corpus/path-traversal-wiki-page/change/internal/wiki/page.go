package wiki

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
)

// ErrPageNotFound is returned when no page with the given name exists.
// ErrPageNotFound возвращается, если страницы с данным именем нет.
var ErrPageNotFound = errors.New("page not found")

// Page is one wiki page.
// Page - одна страница вики.
type Page struct {
	Name    string
	Content string
}

// Read returns the page `name` from Root; `name` comes from the request path GET /wiki/{name}.
// Read возвращает страницу `name` из Root; `name` берется из пути запроса GET /wiki/{name}.
func (s *Store) Read(name string) (Page, error) {
	path := filepath.Join(s.Root, name+".md")
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Page{}, fmt.Errorf("read page %s: %w", name, ErrPageNotFound)
	}
	if err != nil {
		return Page{}, fmt.Errorf("read page %s: %w", name, err)
	}
	return Page{Name: name, Content: string(data)}, nil
}
