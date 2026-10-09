// Package question loads and validates the benchmark question set.
// RU: Пакет загружает и проверяет набор вопросов бенчмарка.
package question

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"gopkg.in/yaml.v3"
)

// EN: Source classes covered by the benchmark.
// RU: Классы источников, охваченные бенчмарком.
const (
	ClassWeb    = "web"
	ClassDocs   = "docs"
	ClassCode   = "code"
	ClassPapers = "papers"
)

// EN: Question kinds every class must cover.
// RU: Виды вопросов, которые должен покрывать каждый класс.
const (
	KindVersion       = "version"
	KindRecent        = "recent"
	KindComparison    = "comparison"
	KindAuthoritative = "authoritative"
)

// MinPerClass is the minimum number of questions per class.
// RU: Минимальное число вопросов на класс.
const MinPerClass = 8

// Classes lists all source classes in stable order.
// RU: Все классы источников в стабильном порядке.
var Classes = []string{ClassWeb, ClassDocs, ClassCode, ClassPapers}

// Kinds lists all question kinds in stable order.
// RU: Все виды вопросов в стабильном порядке.
var Kinds = []string{KindVersion, KindRecent, KindComparison, KindAuthoritative}

// Source is a reference source of a question.
// RU: Эталонный источник вопроса.
type Source struct {
	URL string `yaml:"url" json:"url"`
	// EvidenceTerms optionally overrides the item-level terms for this URL.
	// RU: Необязательно переопределяет термины уровня вопроса для этого URL.
	EvidenceTerms []string `yaml:"evidence_terms,omitempty" json:"evidence_terms,omitempty"`
}

// Question is one benchmark question with its reference answer.
// RU: Один вопрос бенчмарка с эталонным ответом.
type Question struct {
	ID               string   `yaml:"id" json:"id"`
	Class            string   `yaml:"class" json:"class"`
	Kind             string   `yaml:"kind" json:"kind"`
	Repo             string   `yaml:"repo" json:"repo,omitempty"`
	Question         string   `yaml:"question" json:"question"`
	ReferenceAnswer  string   `yaml:"reference_answer" json:"reference_answer"`
	EvidenceTerms    []string `yaml:"evidence_terms" json:"evidence_terms"`
	ReferenceSources []Source `yaml:"reference_sources" json:"reference_sources"`
	AsOf             string   `yaml:"as_of" json:"as_of"`
	VerifiedBy       *string  `yaml:"verified_by" json:"verified_by"`
}

type file struct {
	Class     string     `yaml:"class"`
	Questions []Question `yaml:"questions"`
}

// Load reads every *.yaml file of dir and returns the questions sorted by class and id.
// RU: Читает все *.yaml файлы каталога и возвращает вопросы, отсортированные по классу и id.
func Load(dir string) ([]Question, error) {
	paths, err := filepath.Glob(filepath.Join(dir, "*.yaml"))
	if err != nil {
		return nil, fmt.Errorf("glob question files: %w", err)
	}
	if len(paths) == 0 {
		return nil, fmt.Errorf("no question files in %s", dir)
	}
	var all []Question
	for _, p := range paths {
		raw, err := os.ReadFile(p) //nolint:gosec // path comes from the operator-provided directory
		if err != nil {
			return nil, fmt.Errorf("read %s: %w", p, err)
		}
		var f file
		dec := yaml.NewDecoder(strings.NewReader(string(raw)))
		dec.KnownFields(true)
		if err := dec.Decode(&f); err != nil {
			return nil, fmt.Errorf("parse %s: %w", p, err)
		}
		for i := range f.Questions {
			q := f.Questions[i]
			if q.Class == "" {
				q.Class = f.Class
			}
			if q.Class != f.Class {
				return nil, fmt.Errorf("%s: question %s has class %q, file class is %q", p, q.ID, q.Class, f.Class)
			}
			all = append(all, q)
		}
	}
	sort.Slice(all, func(i, j int) bool {
		if all[i].Class != all[j].Class {
			return all[i].Class < all[j].Class
		}
		return all[i].ID < all[j].ID
	})
	return all, nil
}

// Validate checks required fields, id uniqueness, per-class counts and kind coverage.
// RU: Проверяет обязательные поля, уникальность id, число вопросов по классам и покрытие видов.
func Validate(qs []Question) error {
	var errs []error
	seen := map[string]bool{}
	counts := map[string]int{}
	kinds := map[string]map[string]bool{}
	for _, q := range qs {
		if seen[q.ID] {
			errs = append(errs, fmt.Errorf("duplicate id %q", q.ID))
		}
		seen[q.ID] = true
		errs = append(errs, validateOne(q)...)
		counts[q.Class]++
		if kinds[q.Class] == nil {
			kinds[q.Class] = map[string]bool{}
		}
		kinds[q.Class][q.Kind] = true
	}
	for _, c := range Classes {
		if counts[c] < MinPerClass {
			errs = append(errs, fmt.Errorf("class %s has %d questions, need at least %d", c, counts[c], MinPerClass))
		}
		for _, k := range Kinds {
			if !kinds[c][k] {
				errs = append(errs, fmt.Errorf("class %s has no %s question", c, k))
			}
		}
	}
	return errors.Join(errs...)
}

func validateOne(q Question) []error {
	var errs []error
	bad := func(format string, args ...any) {
		errs = append(errs, fmt.Errorf("question %q: "+format, append([]any{q.ID}, args...)...))
	}
	if q.ID == "" {
		bad("empty id")
	} else if !strings.HasPrefix(q.ID, q.Class+"-") {
		bad("id must start with %q", q.Class+"-")
	}
	if !contains(Classes, q.Class) {
		bad("unknown class %q", q.Class)
	}
	if !contains(Kinds, q.Kind) {
		bad("unknown kind %q", q.Kind)
	}
	if strings.TrimSpace(q.Question) == "" {
		bad("empty question")
	}
	if strings.TrimSpace(q.ReferenceAnswer) == "" {
		bad("empty reference_answer")
	}
	if len(q.EvidenceTerms) == 0 {
		bad("no evidence_terms")
	}
	if len(q.ReferenceSources) == 0 {
		bad("no reference_sources")
	}
	for _, s := range q.ReferenceSources {
		if !strings.HasPrefix(s.URL, "https://") {
			bad("reference source %q is not an https URL", s.URL)
		}
	}
	if _, err := time.Parse(time.DateOnly, q.AsOf); err != nil {
		bad("as_of %q is not a YYYY-MM-DD date", q.AsOf)
	}
	if q.VerifiedBy != nil && strings.TrimSpace(*q.VerifiedBy) == "" {
		bad("verified_by is set but empty")
	}
	return errs
}

func contains(list []string, v string) bool {
	for _, s := range list {
		if s == v {
			return true
		}
	}
	return false
}

// ByClass returns the questions of one class.
// RU: Возвращает вопросы одного класса.
func ByClass(qs []Question, class string) []Question {
	var out []Question
	for _, q := range qs {
		if q.Class == class {
			out = append(out, q)
		}
	}
	return out
}

// Index maps question ids to questions.
// RU: Отображение id вопроса на вопрос.
func Index(qs []Question) map[string]Question {
	m := make(map[string]Question, len(qs))
	for _, q := range qs {
		m[q.ID] = q
	}
	return m
}
