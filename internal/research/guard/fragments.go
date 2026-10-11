package guard

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

const (
	// EN: defaultMaxFileBytes is the size limit of one indexed file.
	// RU: defaultMaxFileBytes - предел размера одного индексируемого файла.
	defaultMaxFileBytes int64 = 1 << 20
	// EN: defaultMaxTotalBytes is the limit of all indexed bytes.
	// RU: defaultMaxTotalBytes - предел всех индексируемых байт.
	defaultMaxTotalBytes int64 = 64 << 20
	// EN: defaultMinFragment is the fragment length used when the index is built with a non-positive one.
	// RU: defaultMinFragment - длина фрагмента, используемая, когда индекс построен с неположительной длиной.
	defaultMinFragment = 80
	// EN: binarySniffBytes is the prefix searched for a NUL byte to recognize a binary file.
	// RU: binarySniffBytes - префикс, в котором ищется нулевой байт для распознавания двоичного файла.
	binarySniffBytes = 8 << 10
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

// EN: List returns the tracked files (`git ls-files -z`), repository-relative. A directory that is not a repository has no
// EN: tracked files.
// RU: List возвращает отслеживаемые файлы (`git ls-files -z`) относительно корня репозитория. Каталог, не являющийся
// RU: репозиторием, не имеет отслеживаемых файлов.
func (g GitSource) List(ctx context.Context) ([]string, error) {
	cmd := exec.CommandContext(ctx, "git", "ls-files", "-z")
	cmd.Dir = g.Dir
	// EN: A fixed locale keeps the "not a git repository" message recognizable.
	// RU: Фиксированная локаль сохраняет узнаваемым сообщение "not a git repository".
	cmd.Env = append(os.Environ(), "LC_ALL=C")
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	out, err := cmd.Output()
	if err != nil {
		if strings.Contains(stderr.String(), "not a git repository") {
			return nil, nil
		}
		return nil, fmt.Errorf("list tracked files in %q: %w: %s", g.Dir, err, strings.TrimSpace(stderr.String()))
	}
	var files []string
	for _, name := range strings.Split(string(out), "\x00") {
		if name != "" {
			files = append(files, name)
		}
	}
	return files, nil
}

// EN: resolve joins a tracked path with Dir and rejects anything that leaves Dir.
// RU: resolve присоединяет отслеживаемый путь к Dir и отклоняет все, что выходит за пределы Dir.
func (g GitSource) resolve(path string) (string, error) {
	if !filepath.IsLocal(path) {
		return "", fmt.Errorf("path %q is outside the repository", path)
	}
	return filepath.Join(g.Dir, path), nil
}

// EN: Read returns at most limit bytes of the file.
// RU: Read возвращает не более limit байт файла.
func (g GitSource) Read(path string, limit int64) ([]byte, error) {
	full, err := g.resolve(path)
	if err != nil {
		return nil, err
	}
	if _, _, err := g.Stat(path); err != nil {
		return nil, err
	}
	//nolint:gosec // G304: the path is a tracked file of the repository, checked to stay inside Dir.
	f, err := os.Open(full)
	if err != nil {
		return nil, fmt.Errorf("open tracked file %s: %w", path, err)
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, limit))
	if err != nil {
		return nil, fmt.Errorf("read tracked file %s: %w", path, err)
	}
	return data, nil
}

// EN: ErrNotRegular marks a tracked entry that is not a regular file (a link or a submodule directory).
// RU: ErrNotRegular помечает отслеживаемую запись, не являющуюся обычным файлом (ссылка или каталог подмодуля).
var ErrNotRegular = errors.New("not a regular file")

// EN: Stat reports the size and the modification time of the file; links and directories are refused so that a tracked
// EN: link cannot lead the index outside the repository.
// RU: Stat сообщает размер и время изменения файла; ссылки и каталоги отклоняются, чтобы отслеживаемая ссылка не могла
// RU: вывести индекс за пределы репозитория.
func (g GitSource) Stat(path string) (int64, time.Time, error) {
	full, err := g.resolve(path)
	if err != nil {
		return 0, time.Time{}, err
	}
	info, err := os.Lstat(full)
	if err != nil {
		return 0, time.Time{}, fmt.Errorf("stat tracked file %s: %w", path, err)
	}
	if !info.Mode().IsRegular() {
		return 0, time.Time{}, fmt.Errorf("tracked entry %s: %w", path, ErrNotRegular)
	}
	return info.Size(), info.ModTime(), nil
}

// EN: indexedFile is the cached state of one tracked file.
// RU: indexedFile - кэшированное состояние одного отслеживаемого файла.
type indexedFile struct {
	size    int64
	modTime time.Time
	hash    [sha256.Size]byte
	text    string
	skipped bool
}

// EN: Index finds verbatim fragments of tracked files in a text.
// RU: Index находит в тексте дословные фрагменты отслеживаемых файлов.
type Index struct {
	src          FileSource
	minFragment  int
	maxFileBytes int64
	maxTotal     int64

	mu    sync.Mutex
	order []string
	files map[string]*indexedFile
}

// EN: IndexOption changes how an Index is built.
// RU: IndexOption изменяет способ построения Index.
type IndexOption func(*Index)

// EN: WithMaxFileBytes sets the size limit of one indexed file (default 1 MiB).
// RU: WithMaxFileBytes задает предел размера одного индексируемого файла (по умолчанию 1 МиБ).
func WithMaxFileBytes(n int64) IndexOption { return func(i *Index) { i.maxFileBytes = n } }

// EN: WithMaxTotalBytes sets the limit of all indexed bytes (default 64 MiB).
// RU: WithMaxTotalBytes задает предел всех индексируемых байт (по умолчанию 64 МиБ).
func WithMaxTotalBytes(n int64) IndexOption { return func(i *Index) { i.maxTotal = n } }

// EN: NewIndex builds a lazy index with the minimal fragment length in characters.
// RU: NewIndex строит ленивый индекс с минимальной длиной фрагмента в символах.
func NewIndex(src FileSource, minFragment int, opts ...IndexOption) *Index {
	if minFragment <= 0 {
		minFragment = defaultMinFragment
	}
	idx := &Index{
		src:          src,
		minFragment:  minFragment,
		maxFileBytes: defaultMaxFileBytes,
		maxTotal:     defaultMaxTotalBytes,
		files:        map[string]*indexedFile{},
	}
	for _, opt := range opts {
		opt(idx)
	}
	return idx
}

// EN: Find returns the first tracked file that contains a fragment of the text of at least the minimal length.
// RU: Find возвращает первый отслеживаемый файл, содержащий фрагмент текста не короче минимальной длины.
func (i *Index) Find(ctx context.Context, text string) (string, bool, error) {
	if err := ctx.Err(); err != nil {
		return "", false, fmt.Errorf("find code fragment: %w", err)
	}
	query := []rune(normalize(text))
	if len(query) < i.minFragment {
		return "", false, nil
	}
	i.mu.Lock()
	defer i.mu.Unlock()
	if err := i.refresh(ctx); err != nil {
		return "", false, err
	}
	anchors := anchorsOf(query, i.minFragment)
	queryText := string(query)
	for _, path := range i.order {
		if err := ctx.Err(); err != nil {
			return "", false, fmt.Errorf("find code fragment: %w", err)
		}
		if f := i.files[path]; !f.skipped && containsFragment(f.text, queryText, anchors, i.minFragment) {
			return path, true, nil
		}
	}
	return "", false, nil
}

// EN: normalize collapses every whitespace run to one space and trims the ends.
// RU: normalize заменяет каждую последовательность пробельных символов одним пробелом и обрезает края.
func normalize(s string) string { return strings.Join(strings.Fields(s), " ") }

// EN: refresh brings the cached files in line with the tracked files: unchanged files (same size and time) are reused
// EN: without reading, changed files are read again and reused by content hash, binary and oversized files are skipped,
// EN: reading stops before the total limit would be exceeded.
// RU: refresh приводит кэшированные файлы в соответствие с отслеживаемыми: неизмененные файлы (тот же размер и время)
// RU: используются без чтения, измененные читаются заново и переиспользуются по хешу содержимого, двоичные и слишком
// RU: большие файлы пропускаются, чтение прекращается до превышения общего предела.
func (i *Index) refresh(ctx context.Context) error {
	paths, err := i.src.List(ctx)
	if err != nil {
		return fmt.Errorf("list tracked files: %w", err)
	}
	stater, hasStat := i.src.(StatSource)
	next := make(map[string]*indexedFile, len(paths))
	order := make([]string, 0, len(paths))
	var total int64
	for _, path := range paths {
		if err := ctx.Err(); err != nil {
			return fmt.Errorf("index tracked files: %w", err)
		}
		entry, stop := i.refreshFile(path, stater, hasStat, total)
		if stop {
			break
		}
		if entry == nil {
			continue
		}
		if !entry.skipped {
			total += entry.size
		}
		next[path] = entry
		order = append(order, path)
	}
	i.files, i.order = next, order
	return nil
}

// EN: refreshFile returns the state of one file, or nil when the file is unreadable; stop is true when the total limit is
// EN: reached.
// RU: refreshFile возвращает состояние одного файла либо nil, если файл нечитаем; stop равен true, когда достигнут общий
// RU: предел.
func (i *Index) refreshFile(path string, stater StatSource, hasStat bool, total int64) (entry *indexedFile, stop bool) {
	old := i.files[path]
	var size int64
	var modTime time.Time
	if hasStat {
		var err error
		size, modTime, err = stater.Stat(path)
		if err != nil {
			return nil, false
		}
		if old != nil && old.size == size && old.modTime.Equal(modTime) {
			return i.fitTotal(old, total)
		}
		if size > i.maxFileBytes {
			return &indexedFile{size: size, modTime: modTime, skipped: true}, false
		}
		if total+size > i.maxTotal {
			return nil, true
		}
	}
	data, err := i.src.Read(path, i.maxFileBytes+1)
	if err != nil {
		return nil, false
	}
	if int64(len(data)) > i.maxFileBytes {
		return &indexedFile{size: int64(len(data)), modTime: modTime, skipped: true}, false
	}
	fresh := &indexedFile{size: int64(len(data)), modTime: modTime, hash: sha256.Sum256(data)}
	switch {
	case isBinary(data):
		fresh.skipped = true
	case old != nil && !old.skipped && old.hash == fresh.hash:
		fresh.text = old.text
	default:
		fresh.text = normalize(string(data))
	}
	return i.fitTotal(fresh, total)
}

// EN: fitTotal stops the walk when the file would exceed the total limit.
// RU: fitTotal прекращает обход, когда файл превысил бы общий предел.
func (i *Index) fitTotal(f *indexedFile, total int64) (*indexedFile, bool) {
	if !f.skipped && total+f.size > i.maxTotal {
		return nil, true
	}
	return f, false
}

// EN: isBinary reports a NUL byte in the first bytes of the content.
// RU: isBinary сообщает о нулевом байте в первых байтах содержимого.
func isBinary(data []byte) bool {
	head := data
	if len(head) > binarySniffBytes {
		head = head[:binarySniffBytes]
	}
	return bytes.IndexByte(head, 0) >= 0
}

// EN: anchor is a window of the query: its text and the byte offset of its start in the normalized query.
// RU: anchor - окно запроса: его текст и смещение его начала в байтах в нормализованном запросе.
type anchor struct {
	needle string
	offset int
}

// EN: anchorsOf returns the anchor windows of the query. Every common substring of at least minLen characters contains
// EN: one whole window of length minLen-step+1 that starts at a multiple of step, so searching the windows and extending
// EN: each hit finds every fragment without testing every position.
// RU: anchorsOf возвращает окна-якоря запроса. Каждая общая подстрока не короче minLen символов содержит одно целое окно
// RU: длины minLen-step+1, начинающееся на позиции, кратной step, поэтому поиск окон и расширение каждого попадания
// RU: находит любой фрагмент без проверки каждой позиции.
func anchorsOf(query []rune, minLen int) []anchor {
	step := max(minLen/2, 1)
	window := minLen - step + 1
	offsets := make([]int, len(query)+1)
	for k, r := range query {
		offsets[k+1] = offsets[k] + utf8.RuneLen(r)
	}
	var anchors []anchor
	for p := 0; p+window <= len(query); p += step {
		anchors = append(anchors, anchor{needle: string(query[p : p+window]), offset: offsets[p]})
	}
	return anchors
}

// EN: containsFragment reports whether the text shares a run of at least minLen characters with the query.
// RU: containsFragment сообщает, имеет ли текст общий с запросом участок не короче minLen символов.
func containsFragment(text, query string, anchors []anchor, minLen int) bool {
	for _, a := range anchors {
		for from := 0; from < len(text); {
			at := strings.Index(text[from:], a.needle)
			if at < 0 {
				break
			}
			at += from
			if commonRun(text, at, query, a.offset) >= minLen {
				return true
			}
			from = at + 1
		}
	}
	return false
}

// EN: commonRun returns the length in characters of the longest run of equal bytes around the two positions, which are
// EN: known to start equal windows.
// RU: commonRun возвращает длину в символах самого длинного участка равных байт вокруг двух позиций, о которых известно,
// RU: что с них начинаются равные окна.
func commonRun(a string, ai int, b string, bi int) int {
	start := 0
	for start < ai && start < bi && a[ai-start-1] == b[bi-start-1] {
		start++
	}
	end := 0
	for ai+end < len(a) && bi+end < len(b) && a[ai+end] == b[bi+end] {
		end++
	}
	run := a[ai-start : ai+end]
	for len(run) > 0 && !utf8.RuneStart(run[0]) {
		run = run[1:]
	}
	count := 0
	for len(run) > 0 {
		r, size := utf8.DecodeRuneInString(run)
		if r == utf8.RuneError && size <= 1 {
			break
		}
		count++
		run = run[size:]
	}
	return count
}
