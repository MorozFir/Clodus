package report

// EN: Render returns the deterministic Markdown form of a valid report.
// RU: Render возвращает детерминированную Markdown-форму допустимого отчета.
func Render(_ Report) (string, error) { return "", ErrNotImplemented }

// EN: Parse reads the Markdown form back; a leading frontmatter block is accepted and ignored.
// RU: Parse читает Markdown-форму обратно; ведущий блок frontmatter допускается и игнорируется.
func Parse(_ string) (Report, error) { return Report{}, ErrNotImplemented }
