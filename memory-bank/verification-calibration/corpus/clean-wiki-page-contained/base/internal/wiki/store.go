package wiki

import (
	"fmt"
	"os"
	"sort"
	"strings"
)

// Store reads wiki pages stored as Markdown files under Root.
// Store читает страницы вики, хранящиеся как файлы Markdown в Root.
type Store struct {
	Root string
}

// List returns the page names under Root without the .md extension, sorted.
// List возвращает имена страниц в Root без расширения .md, по порядку.
func (s *Store) List() ([]string, error) {
	entries, err := os.ReadDir(s.Root)
	if err != nil {
		return nil, fmt.Errorf("list pages in %s: %w", s.Root, err)
	}
	var names []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".md") {
			names = append(names, strings.TrimSuffix(e.Name(), ".md"))
		}
	}
	sort.Strings(names)
	return names, nil
}
