package score

import (
	"crypto/sha256"
	"encoding/csv"
	"encoding/hex"
	"fmt"
	"math"
	"os"
	"sort"
	"strconv"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/question"
)

// EN: Spot-check constants.
// RU: Константы выборочной проверки.
const (
	// MinSampleFraction is the minimum share of judgements per class sent to human review.
	// RU: Минимальная доля оценок на класс, отправляемая на проверку человеком.
	MinSampleFraction = 0.2
	// AgreementThreshold is the agreement rate below which the rubric must be revised.
	// RU: Порог согласия, ниже которого рубрику нужно пересмотреть.
	AgreementThreshold = 0.8

	SheetFile     = "spotcheck.csv"
	AgreementFile = "agreement.json"
)

var sheetHeader = []string{
	"score_id", "class", "candidate", "question_id", "question", "reference_answer", "answer",
	"judge_accuracy", "judge_rationale", "human_accuracy", "human_notes",
}

// Sample picks ceil(fraction*n) judged scores per class, deterministically by seed.
// RU: Выбирает ceil(fraction*n) оценённых результатов на класс, детерминированно по seed.
func Sample(scores []Score, fraction float64, seed string) ([]Score, error) {
	if fraction < MinSampleFraction || fraction > 1 {
		return nil, fmt.Errorf("sample fraction %.2f is outside [%.2f, 1]", fraction, MinSampleFraction)
	}
	byClass := map[string][]Score{}
	for _, s := range scores {
		if s.Status == StatusScored {
			byClass[s.Class] = append(byClass[s.Class], s)
		}
	}
	var out []Score
	for _, class := range question.Classes {
		group := byClass[class]
		if len(group) == 0 {
			continue
		}
		sort.Slice(group, func(i, j int) bool { return rank(seed, group[i]) < rank(seed, group[j]) })
		n := int(math.Ceil(fraction * float64(len(group))))
		out = append(out, group[:n]...)
	}
	return out, nil
}

func rank(seed string, s Score) string {
	sum := sha256.Sum256([]byte(seed + "|" + s.ID()))
	return hex.EncodeToString(sum[:])
}

// WriteSheet writes the spot-check CSV with empty human columns.
// RU: Пишет CSV выборочной проверки с пустыми столбцами человека.
func WriteSheet(path string, sample []Score, qs []question.Question) error {
	idx := question.Index(qs)
	f, err := os.Create(path) //nolint:gosec // path is built from the operator-provided run directory
	if err != nil {
		return fmt.Errorf("create sheet: %w", err)
	}
	w := csv.NewWriter(f)
	rows := [][]string{sheetHeader}
	for _, s := range sample {
		q := idx[s.QuestionID]
		rows = append(rows, []string{
			s.ID(), s.Class, s.Candidate, s.QuestionID, q.Question, q.ReferenceAnswer, s.Answer,
			strconv.Itoa(s.Accuracy), s.Rationale, "", "",
		})
	}
	if err := w.WriteAll(rows); err != nil {
		_ = f.Close()
		return fmt.Errorf("write sheet: %w", err)
	}
	if err := f.Close(); err != nil {
		return fmt.Errorf("close sheet: %w", err)
	}
	return nil
}

// Agreement is the judge-versus-human agreement of a class or of the whole sheet.
// RU: Согласие судьи и человека по классу или по всему листу.
type Agreement struct {
	Class        string  `json:"class"`
	Sampled      int     `json:"sampled"`
	Reviewed     int     `json:"reviewed"`
	Exact        int     `json:"exact"`
	WithinOne    int     `json:"within_one"`
	ExactRate    float64 `json:"exact_rate"`
	WithinOneRat float64 `json:"within_one_rate"`
	Meets        bool    `json:"meets_threshold"`
}

// ComputeAgreement reads the reviewed sheet and computes agreement per class and overall ("all").
// RU: Читает проверенный лист и считает согласие по классам и в целом ("all").
func ComputeAgreement(path string) ([]Agreement, error) {
	f, err := os.Open(path) //nolint:gosec // path is built from the operator-provided run directory
	if err != nil {
		return nil, fmt.Errorf("open sheet: %w", err)
	}
	defer func() { _ = f.Close() }()
	rows, err := csv.NewReader(f).ReadAll()
	if err != nil {
		return nil, fmt.Errorf("read sheet: %w", err)
	}
	if len(rows) == 0 || strings.Join(rows[0], ",") != strings.Join(sheetHeader, ",") {
		return nil, fmt.Errorf("sheet %s has an unexpected header", path)
	}
	acc := map[string]*Agreement{"all": {Class: "all"}}
	for _, r := range rows[1:] {
		class := r[1]
		if acc[class] == nil {
			acc[class] = &Agreement{Class: class}
		}
		judge, err := strconv.Atoi(r[7])
		if err != nil {
			return nil, fmt.Errorf("sheet row %s: bad judge_accuracy %q", r[0], r[7])
		}
		for _, a := range []*Agreement{acc[class], acc["all"]} {
			a.Sampled++
		}
		if strings.TrimSpace(r[9]) == "" {
			continue
		}
		human, err := strconv.Atoi(strings.TrimSpace(r[9]))
		if err != nil || human < 0 || human > 3 {
			return nil, fmt.Errorf("sheet row %s: human_accuracy %q is not an integer 0-3", r[0], r[9])
		}
		for _, a := range []*Agreement{acc[class], acc["all"]} {
			a.Reviewed++
			if human == judge {
				a.Exact++
			}
			if abs(human-judge) <= 1 {
				a.WithinOne++
			}
		}
	}
	var out []Agreement
	for _, a := range acc {
		if a.Reviewed > 0 {
			a.ExactRate = float64(a.Exact) / float64(a.Reviewed)
			a.WithinOneRat = float64(a.WithinOne) / float64(a.Reviewed)
		}
		a.Meets = a.Reviewed > 0 && a.ExactRate >= AgreementThreshold
		out = append(out, *a)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Class < out[j].Class })
	return out, nil
}

func abs(v int) int {
	if v < 0 {
		return -v
	}
	return v
}
