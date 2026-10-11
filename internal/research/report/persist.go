package report

import (
	"context"
	"errors"
)

// EN: ErrInvalidSlug marks an explicit slug that does not match ^[a-z0-9][a-z0-9-]*$.
// RU: ErrInvalidSlug помечает явный slug, не соответствующий ^[a-z0-9][a-z0-9-]*$.
var ErrInvalidSlug = errors.New("invalid slug")

// EN: SaveOptions select where and under which name a report is saved.
// RU: SaveOptions задают, куда и под каким именем сохраняется отчет.
type SaveOptions struct {
	Dir       string
	Slug      string
	Overwrite bool
}

// EN: Save validates the report and writes it as <slug>.md under Dir; it returns the path of the file.
// RU: Save проверяет отчет и записывает его как <slug>.md в Dir; возвращает путь к файлу.
func Save(_ context.Context, _ Report, _ SaveOptions) (string, error) { return "", ErrNotImplemented }

// EN: Load reads a saved report file back.
// RU: Load читает сохраненный файл отчета.
func Load(_ string) (Report, error) { return Report{}, ErrNotImplemented }
