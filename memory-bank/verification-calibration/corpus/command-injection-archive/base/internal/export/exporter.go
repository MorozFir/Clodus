package export

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
)

// Exporter writes wiki spaces from Root to files under OutDir.
// Exporter записывает пространства вики из Root в файлы в OutDir.
type Exporter struct {
	Root   string
	OutDir string
}

// Spaces lists the space directories under Root, sorted by name.
// Spaces перечисляет директории пространств в Root, отсортированные по имени.
func (e *Exporter) Spaces() ([]string, error) {
	entries, err := os.ReadDir(e.Root)
	if err != nil {
		return nil, fmt.Errorf("list spaces in %s: %w", e.Root, err)
	}
	var names []string
	for _, entry := range entries {
		if entry.IsDir() {
			names = append(names, entry.Name())
		}
	}
	sort.Strings(names)
	return names, nil
}

func (e *Exporter) spaceDir(space string) string {
	return filepath.Join(e.Root, space)
}
