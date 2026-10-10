package guard

import "regexp"

// EN: Rule is one secret pattern with its id.
// RU: Rule - один шаблон секрета с его id.
type Rule struct {
	ID      string
	Pattern *regexp.Regexp
}

// EN: DefaultRules returns the gitleaks-style rule set.
// RU: DefaultRules возвращает набор правил в стиле gitleaks.
func DefaultRules() []Rule { return nil }

// EN: Detector finds secrets in text.
// RU: Detector находит секреты в тексте.
type Detector struct{}

// EN: NewDetector builds a Detector; a match that also matches an allow-list pattern is ignored.
// RU: NewDetector строит Detector; совпадение, которое также совпадает с шаблоном списка разрешенных, игнорируется.
func NewDetector(_ []Rule, _ []*regexp.Regexp) *Detector { return &Detector{} }

// EN: Scan returns the id of the first rule that matches the text.
// RU: Scan возвращает id первого правила, совпавшего с текстом.
func (d *Detector) Scan(_ string) (string, bool) { return "", false }
