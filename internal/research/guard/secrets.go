package guard

import "regexp"

// EN: Rule is one secret pattern with its id.
// RU: Rule - один шаблон секрета с его id.
type Rule struct {
	ID      string
	Pattern *regexp.Regexp
}

// EN: DefaultRules returns the gitleaks-style rule set. Specific rules come first, the generic assignment rule last, so
// EN: that the most precise id is reported.
// RU: DefaultRules возвращает набор правил в стиле gitleaks. Специфичные правила идут первыми, общее правило присваивания
// RU: последним, чтобы сообщался самый точный id.
func DefaultRules() []Rule {
	specs := []struct{ id, pattern string }{
		{"aws-access-key-id", `\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b`},
		{"aws-secret-access-key", `(?i)aws_?secret_?(?:access_)?key["']?\s*[:=]\s*["']?[A-Za-z0-9/+=]{40}`},
		{"github-token", `\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})`},
		{"gitlab-token", `\bglpat-[A-Za-z0-9_-]{20,}`},
		{"slack-token", `\bxox[abprs]-[A-Za-z0-9-]{10,}`},
		{"google-api-key", `\bAIza[0-9A-Za-z_-]{35}`},
		{"stripe-key", `\b[sr]k_(?:live|test)_[0-9A-Za-z]{20,}`},
		{"jwt", `\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{10,}`},
		{"private-key", `-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----`},
		{"bearer-token", `(?i)\bbearer\s+[A-Za-z0-9._~+/=-]{20,}`},
		{"url-credentials", `\b[A-Za-z][A-Za-z0-9+.-]*://[^\s/:@]+:[^\s/@]+@[^\s/]+`},
		{"generic-secret-assignment", `(?i)\b(?:api[_-]?key|secret|token|passwd|password)\w*["']?\s*[:=]\s*["'][^"'\s]{20,}["']`},
	}
	rules := make([]Rule, 0, len(specs))
	for _, s := range specs {
		rules = append(rules, Rule{ID: s.id, Pattern: regexp.MustCompile(s.pattern)})
	}
	return rules
}

// EN: Detector finds secrets in text.
// RU: Detector находит секреты в тексте.
type Detector struct {
	rules []Rule
	allow []*regexp.Regexp
}

// EN: NewDetector builds a Detector; a match that also matches an allow-list pattern is ignored.
// RU: NewDetector строит Detector; совпадение, которое также совпадает с шаблоном списка разрешенных, игнорируется.
func NewDetector(rules []Rule, allow []*regexp.Regexp) *Detector {
	return &Detector{rules: rules, allow: allow}
}

// EN: Scan returns the id of the first rule that matches the text outside the allow-list.
// RU: Scan возвращает id первого правила, совпавшего с текстом вне списка разрешенных.
func (d *Detector) Scan(text string) (string, bool) {
	for _, rule := range d.rules {
		for _, match := range rule.Pattern.FindAllString(text, -1) {
			if !d.allowed(match) {
				return rule.ID, true
			}
		}
	}
	return "", false
}

// EN: allowed reports whether an allow-list pattern matches the matched text.
// RU: allowed сообщает, совпадает ли с найденным текстом шаблон списка разрешенных.
func (d *Detector) allowed(match string) bool {
	for _, pattern := range d.allow {
		if pattern.MatchString(match) {
			return true
		}
	}
	return false
}
