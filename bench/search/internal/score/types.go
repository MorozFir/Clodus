package score

// Score is the evaluation of one result.
// RU: Оценка одного результата.
type Score struct {
	Schema              string     `json:"schema"`
	RunID               string     `json:"run_id"`
	Candidate           string     `json:"candidate"`
	Class               string     `json:"class"`
	QuestionID          string     `json:"question_id"`
	Status              string     `json:"status"`
	Answer              string     `json:"answer"`
	Accuracy            int        `json:"accuracy"`
	Freshness           int        `json:"freshness"`
	Rationale           string     `json:"rationale"`
	Citations           []Citation `json:"citations"`
	CitationCorrectness float64    `json:"citation_correctness"`
	SynthesisModel      string     `json:"synthesis_model,omitempty"`
	JudgeModel          string     `json:"judge_model,omitempty"`
	ReferenceOnly       bool       `json:"reference_only"`
}

// ID identifies a score inside a run.
// RU: Идентифицирует оценку внутри запуска.
func (s Score) ID() string { return ItemID(s.Candidate, s.QuestionID) }
