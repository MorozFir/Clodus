package guard

import (
	"context"
	"time"
)

// EN: FileSource lists the tracked files of a repository and reads them.
// RU: FileSource перечисляет отслеживаемые файлы репозитория и читает их.
type FileSource interface {
	List(ctx context.Context) ([]string, error)
	Read(path string, limit int64) ([]byte, error)
}

// EN: StatSource is the optional part of a FileSource that reports size and modification time, so that the index can
// EN: skip unchanged files without reading them.
// RU: StatSource - необязательная часть FileSource, сообщающая размер и время изменения, чтобы индекс мог пропускать
// RU: неизмененные файлы, не читая их.
type StatSource interface {
	Stat(path string) (size int64, modTime time.Time, err error)
}

// EN: GitSource lists the files tracked by the git repository in Dir.
// RU: GitSource перечисляет файлы, отслеживаемые репозиторием git в каталоге Dir.
type GitSource struct {
	Dir string
}

// EN: List returns the tracked files (`git ls-files -z`), repository-relative.
// RU: List возвращает отслеживаемые файлы (`git ls-files -z`) относительно корня репозитория.
func (g GitSource) List(_ context.Context) ([]string, error) { return nil, ErrNotImplemented }

// EN: Read returns at most limit bytes of the file.
// RU: Read возвращает не более limit байт файла.
func (g GitSource) Read(_ string, _ int64) ([]byte, error) { return nil, ErrNotImplemented }

// EN: Stat reports the size and the modification time of the file.
// RU: Stat сообщает размер и время изменения файла.
func (g GitSource) Stat(_ string) (int64, time.Time, error) {
	return 0, time.Time{}, ErrNotImplemented
}

// EN: Index finds verbatim fragments of tracked files in a text.
// RU: Index находит в тексте дословные фрагменты отслеживаемых файлов.
type Index struct{}

// EN: IndexOption changes how an Index is built.
// RU: IndexOption изменяет способ построения Index.
type IndexOption func(*Index)

// EN: WithMaxFileBytes sets the size limit of one indexed file (default 1 MiB).
// RU: WithMaxFileBytes задает предел размера одного индексируемого файла (по умолчанию 1 МиБ).
func WithMaxFileBytes(_ int64) IndexOption { return func(*Index) {} }

// EN: WithMaxTotalBytes sets the limit of all indexed bytes (default 64 MiB).
// RU: WithMaxTotalBytes задает предел всех индексируемых байт (по умолчанию 64 МиБ).
func WithMaxTotalBytes(_ int64) IndexOption { return func(*Index) {} }

// EN: NewIndex builds a lazy index with the minimal fragment length in characters.
// RU: NewIndex строит ленивый индекс с минимальной длиной фрагмента в символах.
func NewIndex(_ FileSource, _ int, _ ...IndexOption) *Index { return &Index{} }

// EN: Find returns the first tracked file that contains a fragment of the text of at least the minimal length.
// RU: Find возвращает первый отслеживаемый файл, содержащий фрагмент текста не короче минимальной длины.
func (i *Index) Find(_ context.Context, _ string) (string, bool, error) {
	return "", false, ErrNotImplemented
}
