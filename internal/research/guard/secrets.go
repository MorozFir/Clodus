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

// EN: DefaultRules returns the gitleaks-style rule set of the shared catalog secret-rules.json. Specific rules come first,
// EN: the generic assignment rules last, so that the most precise id is reported. It panics when the embedded catalog is
// EN: invalid, which is a build defect.
// RU: DefaultRules возвращает набор правил в стиле gitleaks из общего каталога secret-rules.json. Специфичные правила
// RU: идут первыми, общие правила присваивания последними, чтобы сообщался самый точный id. Паникует, если встроенный
// RU: каталог некорректен, что является дефектом сборки.
func DefaultRules() []Rule {
	rules, err := LoadRules(defaultCatalog)
	if err != nil {
		panic(err)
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
