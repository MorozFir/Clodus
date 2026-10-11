package guard

import (
	"regexp"
	"unicode"
)

// EN: secretGroup is the name of the capture group that holds the secret value of a rule.
// RU: secretGroup - имя группы захвата, содержащей значение секрета правила.
const secretGroup = "secret"

// EN: Rule is one secret pattern with its id. The part of a match that the allow-list is matched against is the capture
// EN: group named `secret`, or the whole match when the pattern has none. Accept, when set, must approve that value.
// RU: Rule - один шаблон секрета с его id. Часть совпадения, с которой сопоставляется список разрешенных, - группа
// RU: захвата `secret`, а при ее отсутствии - все совпадение. Accept, если задан, должен одобрить это значение.
type Rule struct {
	ID      string
	Pattern *regexp.Regexp
	Accept  func(value string) bool
}

// EN: mixedValue reports a value with both a letter and a digit, which keeps ordinary words out of unquoted assignments.
// RU: mixedValue сообщает о значении с буквой и цифрой, что исключает обычные слова из присваиваний без кавычек.
func mixedValue(value string) bool {
	var letter, digit bool
	for _, r := range value {
		letter = letter || unicode.IsLetter(r)
		digit = digit || unicode.IsDigit(r)
	}
	return letter && digit
}

// EN: assignmentName matches a variable name that holds a secret keyword (with any prefix and suffix), then the
// EN: separator `=` or `:`.
// RU: assignmentName совпадает с именем переменной, содержащим ключевое слово секрета (с любым префиксом и суффиксом),
// RU: затем с разделителем `=` или `:`.
const assignmentName = `(?i)(?:api[_-]?key|secret|token|passwd|password)\w*["']?[ \t]*[:=][ \t]*`

// EN: DefaultRules returns the gitleaks-style rule set. Specific rules come first, the generic assignment rules last, so
// EN: that the most precise id is reported.
// RU: DefaultRules возвращает набор правил в стиле gitleaks. Специфичные правила идут первыми, общие правила присваивания
// RU: последними, чтобы сообщался самый точный id.
func DefaultRules() []Rule {
	specs := []struct {
		id, pattern string
		accept      func(string) bool
	}{
		{"aws-access-key-id", `\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b`, nil},
		{"aws-secret-access-key", `(?i)aws_?secret_?(?:access_)?key["']?\s*[:=]\s*["']?[A-Za-z0-9/+=]{40}`, nil},
		{"github-token", `\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})`, nil},
		{"gitlab-token", `\bglpat-[A-Za-z0-9_-]{20,}`, nil},
		{"slack-token", `\bxox[abprs]-[A-Za-z0-9-]{10,}`, nil},
		{"google-api-key", `\bAIza[0-9A-Za-z_-]{35}`, nil},
		{"stripe-key", `\b[sr]k_(?:live|test)_[0-9A-Za-z]{20,}`, nil},
		{"jwt", `\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{10,}`, nil},
		{"private-key", `-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----`, nil},
		{"bearer-token", `(?i)\bbearer\s+[A-Za-z0-9._~+/=-]{20,}`, nil},
		{"url-credentials", `\b[A-Za-z][A-Za-z0-9+.-]*://[^\s/:@]+:(?P<secret>[^\s/@]+)@[^\s/]+`, nil},
		{"generic-secret-assignment", assignmentName + `["'](?P<secret>[^"'\s]{20,})["']`, nil},
		{"generic-secret-unquoted", assignmentName + `(?P<secret>[A-Za-z0-9_+/=.~-]{20,})`, mixedValue},
	}
	rules := make([]Rule, 0, len(specs))
	for _, s := range specs {
		rules = append(rules, Rule{ID: s.id, Pattern: regexp.MustCompile(s.pattern), Accept: s.accept})
	}
	return rules
}

// EN: Detector finds secrets in text.
// RU: Detector находит секреты в тексте.
type Detector struct {
	rules []Rule
	allow []*regexp.Regexp
}

// EN: NewDetector builds a Detector; a secret value that matches an allow-list pattern is ignored.
// RU: NewDetector строит Detector; значение секрета, совпадающее с шаблоном списка разрешенных, игнорируется.
func NewDetector(rules []Rule, allow []*regexp.Regexp) *Detector {
	return &Detector{rules: rules, allow: allow}
}

// EN: Scan returns the id of the first rule whose secret value in the text is outside the allow-list.
// RU: Scan возвращает id первого правила, значение секрета которого в тексте вне списка разрешенных.
func (d *Detector) Scan(text string) (string, bool) {
	for _, rule := range d.rules {
		secretIndex := rule.Pattern.SubexpIndex(secretGroup)
		for _, loc := range rule.Pattern.FindAllStringSubmatchIndex(text, -1) {
			value := text[loc[0]:loc[1]]
			if secretIndex >= 0 && loc[2*secretIndex] >= 0 {
				value = text[loc[2*secretIndex]:loc[2*secretIndex+1]]
			}
			if rule.Accept != nil && !rule.Accept(value) {
				continue
			}
			if !d.allowed(value) {
				return rule.ID, true
			}
		}
	}
	return "", false
}

// EN: allowed reports whether an allow-list pattern matches the secret value.
// RU: allowed сообщает, совпадает ли со значением секрета шаблон списка разрешенных.
func (d *Detector) allowed(value string) bool {
	for _, pattern := range d.allow {
		if pattern.MatchString(value) {
			return true
		}
	}
	return false
}
