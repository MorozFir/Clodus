package wiki

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var (
	// ErrPageNotFound is returned when no page with the given name exists.
	// ErrPageNotFound возвращается, если страницы с данным именем нет.
	ErrPageNotFound = errors.New("page not found")
	// ErrInvalidName is returned for a name that is not a page name.
	// ErrInvalidName возвращается для имени, которое не является именем страницы.
	ErrInvalidName = errors.New("invalid page name")
)

// pageName allows lowercase words joined by '-' in one or more segments separated by '/'.
// pageName допускает слова в нижнем регистре через '-' в одном или нескольких сегментах через '/'.
var pageName = regexp.MustCompile(`^[a-z0-9]+(?:-[a-z0-9]+)*(?:/[a-z0-9]+(?:-[a-z0-9]+)*)*$`)

// Page is one wiki page.
// Page - одна страница вики.
type Page struct {
	Name    string
	Content string
}

// Read returns the page `name` from Root; `name` comes from the request path GET /wiki/{name}.
// Read возвращает страницу `name` из Root; `name` берется из пути запроса GET /wiki/{name}.
func (s *Store) Read(name string) (Page, error) {
	if !pageName.MatchString(name) {
		return Page{}, fmt.Errorf("read page %q: %w", name, ErrInvalidName)
	}
	abs, err := filepath.Abs(s.Root)
	if err != nil {
		return Page{}, fmt.Errorf("resolve wiki root %s: %w", s.Root, err)
	}
	root, err := filepath.EvalSymlinks(abs)
	if err != nil {
		return Page{}, fmt.Errorf("resolve wiki root %s: %w", s.Root, err)
	}
	path, err := filepath.EvalSymlinks(filepath.Join(root, filepath.FromSlash(name)+".md"))
	if errors.Is(err, fs.ErrNotExist) {
		return Page{}, fmt.Errorf("read page %s: %w", name, ErrPageNotFound)
	}
	if err != nil {
		return Page{}, fmt.Errorf("resolve page %s: %w", name, err)
	}
	rel, err := filepath.Rel(root, path)
	if err != nil {
		return Page{}, fmt.Errorf("resolve page %s: %w", name, err)
	}
	if strings.HasPrefix(rel, ".."+string(filepath.Separator)) {
		return Page{}, fmt.Errorf("read page %s: %w", name, ErrInvalidName)
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return Page{}, fmt.Errorf("read page %s: %w", name, err)
	}
	return Page{Name: name, Content: string(data)}, nil
}
