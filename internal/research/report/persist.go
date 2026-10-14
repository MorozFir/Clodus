package report

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"unicode"
)

const (
	// EN: maxSlugRunes bounds the length of a slug derived from the question.
	// RU: maxSlugRunes ограничивает длину slug, выводимого из вопроса.
	maxSlugRunes = 60
	// EN: MaxSlugLength bounds an explicit slug, so that the file name stays under the file system limit even with a
	// EN: numeric suffix and the extension.
	// RU: MaxSlugLength ограничивает явный slug, чтобы имя файла оставалось в пределах лимита файловой системы даже с
	// RU: числовым суффиксом и расширением.
	MaxSlugLength = 100
	// EN: fallbackSlug names a report whose question has no letters or digits.
	// RU: fallbackSlug называет отчет, в вопросе которого нет букв и цифр.
	fallbackSlug = "report"
	// EN: maxSuffix bounds the numeric suffix tried when a name is taken.
	// RU: maxSuffix ограничивает числовой суффикс, перебираемый, когда имя занято.
	maxSuffix = 10000
	// EN: File and directory modes of saved reports.
	// RU: Права файлов и каталогов сохраняемых отчетов.
	dirMode  = 0o750
	fileMode = 0o600
)

// EN: ErrInvalidSlug marks an explicit slug that does not match ^[a-z0-9][a-z0-9-]*$.
// RU: ErrInvalidSlug помечает явный slug, не соответствующий ^[a-z0-9][a-z0-9-]*$.
var ErrInvalidSlug = errors.New("invalid slug")

// EN: SaveOptions select where and under which name a report is saved.
// RU: SaveOptions задают, куда и под каким именем сохраняется отчет.
type SaveOptions struct {
	// EN: Root is the directory that bounds every file operation of Save: a link that leads out of it is refused. Dir
	// EN: must lie inside Root. An empty Root means Dir itself.
	// RU: Root - каталог, ограничивающий все файловые операции Save: ссылка, ведущая за его пределы, отклоняется.
	// RU: Dir должен лежать внутри Root. Пустой Root означает сам Dir.
	Root      string
	Dir       string
	Slug      string
	Overwrite bool
}

// EN: CheckSlug reports whether a slug matches ^[a-z0-9][a-z0-9-]*$ and is at most MaxSlugLength long; the error wraps
// EN: ErrInvalidSlug.
// RU: CheckSlug сообщает, соответствует ли slug выражению ^[a-z0-9][a-z0-9-]*$ и не длиннее MaxSlugLength; ошибка
// RU: оборачивает ErrInvalidSlug.
func CheckSlug(slug string) error {
	if len(slug) > MaxSlugLength {
		return fmt.Errorf("slug must not be longer than %d characters: %w", MaxSlugLength, ErrInvalidSlug)
	}
	for i := 0; i < len(slug); i++ {
		c := slug[i]
		if (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || (c == '-' && i > 0) {
			continue
		}
		return fmt.Errorf("slug %q must match ^[a-z0-9][a-z0-9-]*$: %w", echo(slug), ErrInvalidSlug)
	}
	if slug == "" {
		return fmt.Errorf("slug must not be empty: %w", ErrInvalidSlug)
	}
	return nil
}

// EN: DeriveSlug builds a slug from a question: letters and digits of any script in lower case, every other run of
// EN: characters as one hyphen, at most sixty characters, "report" when nothing is left.
// RU: DeriveSlug строит slug из вопроса: буквы и цифры любого письма в нижнем регистре, любая другая последовательность
// RU: символов - один дефис, не более шестидесяти символов, "report", если ничего не осталось.
func DeriveSlug(question string) string {
	var out []rune
	pendingHyphen := false
	for _, r := range question {
		if !unicode.IsLetter(r) && !unicode.IsDigit(r) {
			pendingHyphen = len(out) > 0
			continue
		}
		if len(out) >= maxSlugRunes {
			break
		}
		if pendingHyphen {
			out = append(out, '-')
			pendingHyphen = false
		}
		out = append(out, unicode.ToLower(r))
	}
	if len(out) > maxSlugRunes {
		out = out[:maxSlugRunes]
	}
	slug := strings.TrimRight(string(out), "-")
	if slug == "" {
		return fallbackSlug
	}
	return slug
}

// EN: Save validates the report and writes it as <slug>.md under Dir; it returns the path of the file. The file holds a
// EN: frontmatter block (question, created, providers, cost) and the Markdown body of Render. Without Overwrite a taken
// EN: name gets the suffix -2, -3, ... and the file is created exclusively; with Overwrite the file is replaced atomically.
// RU: Save проверяет отчет и записывает его как <slug>.md в Dir; возвращает путь к файлу. Файл содержит блок frontmatter
// RU: (question, created, providers, cost) и Markdown-тело из Render. Без Overwrite занятое имя получает суффикс -2, -3, ...
// RU: а файл создается эксклюзивно; с Overwrite файл заменяется атомарно.
func Save(ctx context.Context, r Report, opts SaveOptions) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", fmt.Errorf("save report: %w", err)
	}
	body, err := Render(r)
	if err != nil {
		return "", err
	}
	slug := opts.Slug
	if slug == "" {
		slug = DeriveSlug(r.Question)
	} else if err = CheckSlug(slug); err != nil {
		return "", err
	}
	content, err := frontmatter(r)
	if err != nil {
		return "", err
	}
	content += "\n" + body
	root, rel, err := openSaveRoot(opts)
	if err != nil {
		return "", err
	}
	defer func() { _ = root.Close() }()
	if err = root.MkdirAll(rel, dirMode); err != nil {
		return "", fmt.Errorf("create report directory: %w", err)
	}
	if opts.Overwrite {
		return replaceFile(root, rel, filepath.Join(opts.Dir, slug+".md"), slug+".md", content)
	}
	return createFile(root, rel, opts.Dir, slug, content)
}

// EN: openSaveRoot opens the directory that bounds the file operations of Save and returns the path of Dir inside it.
// EN: Without an explicit Root the directory Dir itself is created (if absent) and used as the root.
// RU: openSaveRoot открывает каталог, ограничивающий файловые операции Save, и возвращает путь Dir внутри него.
// RU: Без явного Root каталог Dir создается (если его нет) и сам служит корнем.
func openSaveRoot(opts SaveOptions) (*os.Root, string, error) {
	if opts.Root == "" {
		if err := os.MkdirAll(opts.Dir, dirMode); err != nil {
			return nil, "", fmt.Errorf("create report directory: %w", err)
		}
		root, err := os.OpenRoot(opts.Dir)
		if err != nil {
			return nil, "", fmt.Errorf("open report directory: %w", err)
		}
		return root, ".", nil
	}
	rel, err := filepath.Rel(opts.Root, opts.Dir)
	if err != nil || !filepath.IsLocal(rel) && rel != "." {
		return nil, "", fmt.Errorf("report directory %q is outside %q", opts.Dir, opts.Root)
	}
	root, err := os.OpenRoot(opts.Root)
	if err != nil {
		return nil, "", fmt.Errorf("open report root: %w", err)
	}
	return root, rel, nil
}

// EN: frontmatter writes the metadata block; text values are JSON strings, which are also valid YAML strings, so no
// EN: content can end the block early or change its structure.
// RU: frontmatter записывает блок метаданных; текстовые значения - строки JSON, они же корректные строки YAML, поэтому
// RU: никакое содержимое не может досрочно закрыть блок или изменить его структуру.
func frontmatter(r Report) (string, error) {
	var sb strings.Builder
	sb.WriteString("---\n")
	for _, kv := range [][2]string{{"question", r.Question}, {"created", r.Created}} {
		quoted, err := quote(kv[1])
		if err != nil {
			return "", err
		}
		sb.WriteString(kv[0] + ": " + quoted + "\n")
	}
	if len(r.Providers) == 0 {
		sb.WriteString("providers: []\n")
	} else {
		sb.WriteString("providers:\n")
		for _, p := range r.Providers {
			quoted, err := quote(p)
			if err != nil {
				return "", err
			}
			sb.WriteString("  - " + quoted + "\n")
		}
	}
	currency, err := quote(r.EstimatedCost.Currency)
	if err != nil {
		return "", err
	}
	sb.WriteString("cost:\n  amount: " + formatAmount(r.EstimatedCost.Amount) + "\n  currency: " + currency + "\n---\n")
	return sb.String(), nil
}

// EN: quote encodes a string as one line of JSON without HTML escaping.
// RU: quote кодирует строку одной строкой JSON без HTML-экранирования.
func quote(s string) (string, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(s); err != nil {
		return "", fmt.Errorf("encode frontmatter value: %w", err)
	}
	return strings.TrimSuffix(buf.String(), "\n"), nil
}

// EN: createFile creates <slug>.md, or the first free <slug>-N.md, exclusively, so that concurrent saves never share a name.
// RU: createFile эксклюзивно создает <slug>.md или первый свободный <slug>-N.md, поэтому параллельные сохранения
// RU: никогда не получают одно имя.
func createFile(root *os.Root, rel, dir, slug, content string) (string, error) {
	for n := 1; n <= maxSuffix; n++ {
		name := slug + ".md"
		if n > 1 {
			name = slug + "-" + strconv.Itoa(n) + ".md"
		}
		path := filepath.Join(dir, name)
		// EN: G304: the name is built from a checked slug and opened through a root bound to the workspace.
		// RU: G304: имя строится из проверенного slug и открывается через корень, привязанный к рабочей области.
		f, err := root.OpenFile(filepath.Join(rel, name), os.O_WRONLY|os.O_CREATE|os.O_EXCL, fileMode) //nolint:gosec // G304: see the comment above.
		if errors.Is(err, fs.ErrExist) {
			continue
		}
		if err != nil {
			return "", fmt.Errorf("create report file: %w", err)
		}
		_, werr := f.WriteString(content)
		cerr := f.Close()
		if err = errors.Join(werr, cerr); err != nil {
			return "", errors.Join(fmt.Errorf("write report file: %w", err), root.Remove(filepath.Join(rel, name)))
		}
		return path, nil
	}
	return "", fmt.Errorf("no free file name for slug %q after %d attempts", slug, maxSuffix)
}

// EN: replaceFile writes the content to a temporary file next to the target and renames it over the target; both names
// EN: are resolved inside the root.
// RU: replaceFile записывает содержимое во временный файл рядом с целью и переименовывает его поверх цели; оба имени
// RU: разрешаются внутри корня.
func replaceFile(root *os.Root, rel, path, name, content string) (string, error) {
	tmpName, tmp, err := createTemp(root, rel)
	if err != nil {
		return "", fmt.Errorf("create temporary report file: %w", err)
	}
	_, werr := tmp.WriteString(content)
	serr := tmp.Sync()
	cerr := tmp.Close()
	if err = errors.Join(werr, serr, cerr); err == nil {
		err = root.Rename(tmpName, filepath.Join(rel, name))
	}
	if err != nil {
		return "", errors.Join(fmt.Errorf("replace report file: %w", err), root.Remove(tmpName))
	}
	return path, nil
}

// EN: createTemp creates an exclusive temporary file with a random name inside the root.
// RU: createTemp эксклюзивно создает временный файл со случайным именем внутри корня.
func createTemp(root *os.Root, rel string) (string, *os.File, error) {
	for range maxSuffix {
		name := filepath.Join(rel, ".report-"+strings.ToLower(rand.Text())+".tmp")
		f, err := root.OpenFile(name, os.O_WRONLY|os.O_CREATE|os.O_EXCL, fileMode)
		if errors.Is(err, fs.ErrExist) {
			continue
		}
		if err != nil {
			return "", nil, fmt.Errorf("open temporary file: %w", err)
		}
		return name, f, nil
	}
	return "", nil, fmt.Errorf("no free temporary file name after %d attempts", maxSuffix)
}

// EN: Load reads a saved report file back and validates it like the JSON form of the report.
// RU: Load читает сохраненный файл отчета и проверяет его так же, как JSON-форму отчета.
func Load(path string) (Report, error) {
	// EN: G304: the caller chooses the file to read.
	// RU: G304: файл для чтения выбирает вызывающий код.
	data, err := os.ReadFile(path) //nolint:gosec // G304: see the comment above.
	if err != nil {
		return Report{}, fmt.Errorf("read report file: %w", err)
	}
	return Parse(string(data))
}
