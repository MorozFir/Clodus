package report

import (
	"context"
	"fmt"
	"io"
	"io/fs"
	"strings"
	"unicode"
)

const (
	// EN: lineWindow is the number of lines on each side of the cited line in which an internal quote must occur.
	// RU: lineWindow - число строк по каждую сторону от цитируемой, в пределах которых должна встретиться внутренняя цитата.
	lineWindow = 3
	// EN: maxFileBytes bounds the part of a file that is read for an internal citation.
	// RU: maxFileBytes ограничивает часть файла, читаемую для внутренней цитаты.
	maxFileBytes = 4 << 20
)

// EN: Reason is the code of a citation failure.
// RU: Reason - код причины отказа цитаты.
type Reason string

// EN: Failure reasons.
// RU: Причины отказа.
const (
	ReasonNotFetched             Reason = "not-fetched"
	ReasonQuoteNotFound          Reason = "quote-not-found"
	ReasonQuoteNotFoundTruncated Reason = "quote-not-found-truncated"
	ReasonFileNotFound           Reason = "file-not-found"
	ReasonInvalidLocation        Reason = "invalid-location"
)

// EN: CitationFailure names a failed citation by the indexes of its finding and of the citation in the input report.
// RU: CitationFailure называет отказавшую цитату индексами находки и цитаты во входном отчете.
type CitationFailure struct {
	Finding  int    `json:"finding"`
	Citation int    `json:"citation"`
	Reason   Reason `json:"reason"`
}

// EN: VerifyOptions select the sources of verification and the fix mode. A nil Source means that no page was fetched,
// EN: a nil Files means that no file can be read.
// RU: VerifyOptions выбирают источники проверки и режим исправления. Nil в Source означает, что ни одна страница не
// RU: загружалась, nil в Files - что ни один файл нельзя прочитать.
type VerifyOptions struct {
	Source Source
	Files  fs.FS
	Fix    bool
}

// EN: VerifyResult holds the report after verification and the failed citations.
// RU: VerifyResult содержит отчет после проверки и отказавшие цитаты.
type VerifyResult struct {
	Report   Report
	Failures []CitationFailure
}

// EN: Verify checks every citation of the report: an external one against the page of the fetch log, an internal one
// EN: against the file within three lines of the cited line. With Fix the failed citations are removed from the
// EN: returned report and a finding left without citations is marked unverified. The input report is never changed.
// RU: Verify проверяет каждую цитату отчета: внешнюю по странице журнала загрузок, внутреннюю по файлу в пределах
// RU: трех строк от цитируемой. С Fix отказавшие цитаты удаляются из возвращаемого отчета, а находка без цитат
// RU: помечается unverified. Входной отчет не изменяется.
func Verify(ctx context.Context, r Report, opts VerifyOptions) (VerifyResult, error) {
	v := &verifier{opts: opts, pages: map[string]pageText{}, files: map[string][]string{}}
	out := VerifyResult{Report: r.clone(), Failures: []CitationFailure{}}
	for fi, f := range r.Findings {
		kept := make([]Citation, 0, len(f.Citations))
		for ci, c := range f.Citations {
			if err := ctx.Err(); err != nil {
				return VerifyResult{}, fmt.Errorf("verify citations: %w", err)
			}
			reason, err := v.check(ctx, c)
			if err != nil {
				return VerifyResult{}, err
			}
			if reason != "" {
				out.Failures = append(out.Failures, CitationFailure{Finding: fi, Citation: ci, Reason: reason})
				continue
			}
			kept = append(kept, c)
		}
		if opts.Fix {
			out.Report.Findings[fi].Citations = kept
			out.Report.Findings[fi].Unverified = f.Unverified || len(kept) == 0
		}
	}
	return out, nil
}

// EN: clone returns a copy that shares no storage with the report.
// RU: clone возвращает копию, не разделяющую память с отчетом.
func (r Report) clone() Report {
	out := r
	out.Findings = make([]Finding, len(r.Findings))
	for i, f := range r.Findings {
		f.Citations = append([]Citation{}, f.Citations...)
		out.Findings[i] = f
	}
	out.Gaps = append([]string{}, r.Gaps...)
	out.Contradictions = append([]string{}, r.Contradictions...)
	out.Providers = append([]string{}, r.Providers...)
	return out
}

// EN: pageText is a looked-up page with its text already normalized.
// RU: pageText - найденная страница с уже нормализованным текстом.
type pageText struct {
	found     bool
	text      string
	truncated bool
}

// EN: verifier holds the pages and files already read during one verification.
// RU: verifier хранит страницы и файлы, уже прочитанные за одну проверку.
type verifier struct {
	opts  VerifyOptions
	pages map[string]pageText
	files map[string][]string
}

// EN: check returns the failure reason of a citation, or an empty reason when it holds.
// RU: check возвращает причину отказа цитаты или пустую причину, если цитата верна.
func (v *verifier) check(ctx context.Context, c Citation) (Reason, error) {
	quote := normalize(c.Quote)
	if c.URL != "" {
		return v.checkExternal(ctx, c.URL, quote)
	}
	return v.checkInternal(c.Location, quote), nil
}

// EN: checkExternal looks the page up in the source and searches the normalized quote in its text.
// RU: checkExternal ищет страницу в источнике и ищет нормализованную цитату в ее тексте.
func (v *verifier) checkExternal(ctx context.Context, url, quote string) (Reason, error) {
	page, cached := v.pages[url]
	if !cached && v.opts.Source != nil {
		fetched, found, err := v.opts.Source.Lookup(ctx, url)
		if err != nil {
			return "", fmt.Errorf("look up fetched page %s: %w", echo(url), err)
		}
		page = pageText{found: found, text: normalize(fetched.Text), truncated: fetched.Truncated}
		v.pages[url] = page
	}
	switch {
	case !page.found:
		return ReasonNotFetched, nil
	case quote != "" && strings.Contains(page.text, quote):
		return "", nil
	case quote != "" && page.truncated:
		return ReasonQuoteNotFoundTruncated, nil
	default:
		return ReasonQuoteNotFound, nil
	}
}

// EN: checkInternal searches the normalized quote in the lines around the cited line of a file of the supplied file
// EN: system; a location that is not a clean relative path never reaches the file system.
// RU: checkInternal ищет нормализованную цитату в строках вокруг цитируемой строки файла переданной файловой системы;
// RU: расположение, не являющееся чистым относительным путем, до файловой системы не доходит.
func (v *verifier) checkInternal(location, quote string) Reason {
	path, line, ok := ParseLocation(location)
	if !ok || path == "." || !fs.ValidPath(path) {
		return ReasonInvalidLocation
	}
	lines, ok := v.fileLines(path)
	if !ok {
		return ReasonFileNotFound
	}
	first, last := max(line-lineWindow, 1), min(line+lineWindow, len(lines))
	if quote == "" || first > last {
		return ReasonQuoteNotFound
	}
	if strings.Contains(normalize(strings.Join(lines[first-1:last], "\n")), quote) {
		return ""
	}
	return ReasonQuoteNotFound
}

// EN: fileLines returns the lines of a file, reading it once; ok is false when it cannot be read.
// RU: fileLines возвращает строки файла, читая его один раз; ok равно false, если файл прочитать нельзя.
func (v *verifier) fileLines(path string) ([]string, bool) {
	if lines, cached := v.files[path]; cached {
		return lines, lines != nil
	}
	lines := readLines(v.opts.Files, path)
	v.files[path] = lines
	return lines, lines != nil
}

// EN: readLines reads up to maxFileBytes of a file and splits it into lines; it returns nil when the file cannot be read.
// RU: readLines читает до maxFileBytes файла и делит его на строки; возвращает nil, если файл прочитать нельзя.
func readLines(files fs.FS, path string) []string {
	if files == nil {
		return nil
	}
	f, err := files.Open(path)
	if err != nil {
		return nil
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, maxFileBytes))
	if err != nil {
		return nil
	}
	lines := strings.Split(string(data), "\n")
	if lines[len(lines)-1] == "" {
		lines = lines[:len(lines)-1]
	}
	return lines
}

// EN: normalize folds case and collapses every run of whitespace, including line breaks and the non-breaking space,
// EN: to one space; leading and trailing whitespace is dropped. The pass is linear in the length of the text.
// RU: normalize сворачивает регистр и заменяет каждую последовательность пробельных символов, включая переводы строк и
// RU: неразрывный пробел, одним пробелом; пробелы по краям отбрасываются. Проход линеен по длине текста.
func normalize(s string) string {
	var sb strings.Builder
	sb.Grow(len(s))
	pendingSpace := false
	for _, r := range s {
		if unicode.IsSpace(r) {
			pendingSpace = sb.Len() > 0
			continue
		}
		if pendingSpace {
			sb.WriteByte(' ')
			pendingSpace = false
		}
		sb.WriteRune(unicode.ToLower(unicode.ToUpper(r)))
	}
	return sb.String()
}
