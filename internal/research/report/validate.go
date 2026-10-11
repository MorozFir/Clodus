package report

import (
	"fmt"
	"strings"
)

// EN: Violation is one validation problem; Path locates it, for example findings[1] or findings[0].citations[2].
// RU: Violation - одно нарушение; Path указывает место, например findings[1] или findings[0].citations[2].
type Violation struct {
	Path    string `json:"path"`
	Message string `json:"message"`
}

// EN: ValidationError lists every violation found in a report.
// RU: ValidationError перечисляет все нарушения, найденные в отчете.
type ValidationError struct {
	Violations []Violation
}

// EN: Error joins the violations into one text.
// RU: Error объединяет нарушения в один текст.
func (e *ValidationError) Error() string {
	parts := make([]string, 0, len(e.Violations))
	for _, v := range e.Violations {
		parts = append(parts, fmt.Sprintf("%s: %s", v.Path, v.Message))
	}
	return "invalid report: " + strings.Join(parts, "; ")
}

// EN: Validate decodes report JSON strictly and checks it; every problem is reported as *ValidationError.
// RU: Validate строго декодирует JSON отчета и проверяет его; любая проблема возвращается как *ValidationError.
func Validate(_ []byte) (Report, error) { return Report{}, ErrNotImplemented }

// EN: ValidateReport checks a decoded report with the same rules as Validate.
// RU: ValidateReport проверяет разобранный отчет по тем же правилам, что и Validate.
func ValidateReport(_ Report) error { return ErrNotImplemented }
