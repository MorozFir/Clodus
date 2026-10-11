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

// EN: GitSource lists the files tracked by the git repository that contains Dir.
// RU: GitSource перечисляет файлы, отслеживаемые репозиторием git, содержащим каталог Dir.
type GitSource struct {
	Dir string
}

// EN: List returns the tracked files of the whole repository that contains Dir (`git ls-files -z` run at the repository
// EN: root), relative to the root. A directory that is not in a repository has no tracked files.
// RU: List возвращает отслеживаемые файлы всего репозитория, содержащего Dir (`git ls-files -z` в корне репозитория),
// RU: относительно корня. Каталог вне репозитория не имеет отслеживаемых файлов.
func (g GitSource) List(ctx context.Context) ([]string, error) {
	top, err := g.git(ctx, g.Dir, "rev-parse", "--show-toplevel")
	if err != nil {
		if errors.Is(err, errNotRepository) {
			noRepoCache.Store(g.Dir, true)
			return nil, nil
		}
		return nil, err
	}
	noRepoCache.Delete(g.Dir)
	root := strings.TrimSpace(string(top))
	rootCache.Store(g.Dir, root)
	out, err := g.git(ctx, root, "ls-files", "-z")
	if err != nil {
		return nil, err
	}
	var files []string
	for _, name := range strings.Split(string(out), "\x00") {
		if name != "" {
			files = append(files, name)
		}
	}
	return files, nil
}

// EN: errNotRepository marks a directory outside any git repository.
// RU: errNotRepository помечает каталог вне любого репозитория git.
var errNotRepository = errors.New("not a git repository")

// EN: rootCache maps a source directory to the root of its repository, found by the last List.
// RU: rootCache сопоставляет каталог источника с корнем его репозитория, найденным последним вызовом List.
var rootCache sync.Map

// EN: noRepoCache holds the source directories for which the last List found no repository.
// RU: noRepoCache хранит каталоги источника, для которых последний List не нашел репозиторий.
var noRepoCache sync.Map

// EN: NoRepository reports that the last List found no git repository that contains Dir.
// RU: NoRepository сообщает, что последний List не нашел репозиторий git, содержащий Dir.
func (g GitSource) NoRepository() bool {
	_, ok := noRepoCache.Load(g.Dir)
	return ok
}

// EN: git runs a git command in dir and returns its output.
// RU: git выполняет команду git в каталоге dir и возвращает ее вывод.
func (g GitSource) git(ctx context.Context, dir string, args ...string) ([]byte, error) {
	//nolint:gosec // G204: the arguments are fixed literals of the callers in this file.
	cmd := exec.CommandContext(ctx, "git", args...)
	cmd.Dir = dir
	// EN: A fixed locale keeps the "not a git repository" message recognizable.
	// RU: Фиксированная локаль сохраняет узнаваемым сообщение "not a git repository".
	cmd.Env = append(os.Environ(), "LC_ALL=C")
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	out, err := cmd.Output()
	if err != nil {
		if strings.Contains(stderr.String(), "not a git repository") {
			return nil, errNotRepository
		}
		return nil, fmt.Errorf("git %s in %q: %w: %s", args[0], dir, err, strings.TrimSpace(stderr.String()))
	}
	return out, nil
}

// EN: root returns the repository root found by List, or Dir when List has not run.
// RU: root возвращает корень репозитория, найденный List, или Dir, если List не вызывался.
func (g GitSource) root() string {
	if root, ok := rootCache.Load(g.Dir); ok {
		if s, isString := root.(string); isString {
			return s
		}
	}
	return g.Dir
}

// EN: resolve joins a tracked path with the repository root and rejects anything that leaves it.
// RU: resolve присоединяет отслеживаемый путь к корню репозитория и отклоняет все, что выходит за его пределы.
func (g GitSource) resolve(path string) (string, error) {
	if !filepath.IsLocal(path) {
		return "", fmt.Errorf("path %q is outside the repository", path)
	}
	return filepath.Join(g.root(), path), nil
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

// EN: NoRepository reports that the source found no repository, so that the index has no tracked files to compare with.
// RU: NoRepository сообщает, что источник не нашел репозиторий, поэтому у индекса нет файлов для сравнения.
func (i *Index) NoRepository() bool {
	src, ok := i.src.(interface{ NoRepository() bool })
	return ok && src.NoRepository()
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
	win, err := newQueryWindows(ctx, query, i.minFragment)
	if err != nil {
		return "", false, err
	}
	for _, path := range i.order {
		if err := ctx.Err(); err != nil {
			return "", false, fmt.Errorf("find code fragment: %w", err)
		}
		f := i.files[path]
		if f.skipped {
			continue
		}
		hit, err := win.occursIn(ctx, f.text)
		if err != nil {
			return "", false, err
		}
		if hit {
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

// EN: hashBase is the multiplier of the rolling hash; arithmetic wraps modulo 2^64.
// RU: hashBase - множитель скользящего хеша; арифметика выполняется по модулю 2^64.
const hashBase uint64 = 0x100000001b3

// EN: weight maps a character to its non-zero term of the rolling hash.
// RU: weight отображает символ в его ненулевой член скользящего хеша.
func weight(r rune) uint64 {
	//nolint:gosec // G115: a rune is never negative, the conversion keeps its value.
	return uint64(r) + 1
}

// EN: ctxCheckEvery is the number of characters processed between two checks of the context.
// RU: ctxCheckEvery - число символов, обрабатываемых между двумя проверками контекста.
const ctxCheckEvery = 1 << 12

// EN: queryWindows holds the hashes of all windows of minLen characters of the query. A text shares a fragment of at
// EN: least minLen characters with the query exactly when one of its own windows of minLen characters equals a window of
// EN: the query, so one pass over the text finds every fragment in time linear in the sizes of the text and the query.
// RU: queryWindows хранит хеши всех окон запроса из minLen символов. Текст имеет общий с запросом фрагмент не короче
// RU: minLen символов ровно тогда, когда одно из его окон из minLen символов равно окну запроса, поэтому одного прохода
// RU: по тексту достаточно для поиска любого фрагмента за время, линейное по размерам текста и запроса.
type queryWindows struct {
	minLen int
	text   string
	starts map[uint64]int
	offset []int
	pow    uint64
}

// EN: newQueryWindows hashes every window of minLen characters of the query.
// RU: newQueryWindows хеширует каждое окно запроса из minLen символов.
func newQueryWindows(ctx context.Context, query []rune, minLen int) (*queryWindows, error) {
	w := &queryWindows{minLen: minLen, text: string(query), starts: make(map[uint64]int, len(query)), pow: 1}
	for range minLen - 1 {
		w.pow *= hashBase
	}
	w.offset = make([]int, len(query)+1)
	for k, r := range query {
		w.offset[k+1] = w.offset[k] + utf8.RuneLen(r)
	}
	var h uint64
	for k, r := range query {
		if k%ctxCheckEvery == 0 {
			if err := ctx.Err(); err != nil {
				return nil, fmt.Errorf("find code fragment: %w", err)
			}
		}
		if k >= minLen {
			h -= weight(query[k-minLen]) * w.pow
		}
		h = h*hashBase + weight(r)
		if k >= minLen-1 {
			if _, ok := w.starts[h]; !ok {
				w.starts[h] = k - minLen + 1
			}
		}
	}
	return w, nil
}

// EN: occursIn reports whether a window of the text equals a window of the query; the context is checked while it runs.
// RU: occursIn сообщает, равно ли окно текста окну запроса; контекст проверяется во время работы.
func (w *queryWindows) occursIn(ctx context.Context, text string) (bool, error) {
	ring := make([]rune, w.minLen)
	begins := make([]int, w.minLen)
	var h uint64
	count := 0
	for pos, r := range text {
		if count%ctxCheckEvery == 0 {
			if err := ctx.Err(); err != nil {
				return false, fmt.Errorf("find code fragment: %w", err)
			}
		}
		slot := count % w.minLen
		if count >= w.minLen {
			h -= weight(ring[slot]) * w.pow
		}
		ring[slot], begins[slot] = r, pos
		h = h*hashBase + weight(r)
		count++
		if count < w.minLen {
			continue
		}
		start, ok := w.starts[h]
		if !ok {
			continue
		}
		from := begins[count%w.minLen]
		// EN: The window ends where the last character really ends: an invalid byte is consumed as one byte.
		// RU: Окно заканчивается там, где реально заканчивается последний символ: недопустимый байт занимает один байт.
		_, width := utf8.DecodeRuneInString(text[pos:])
		if text[from:pos+width] == w.text[w.offset[start]:w.offset[start+w.minLen]] {
			return true, nil
		}
	}
	return false, nil
}
