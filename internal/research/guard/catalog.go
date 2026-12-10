package guard

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"regexp"
)

// EN: defaultCatalog is the shared rule catalog; the TypeScript pre-commit scanner reads the same file.
// RU: defaultCatalog - общий каталог правил; тот же файл читает TypeScript-сканер pre-commit.
//
//go:embed secret-rules.json
var defaultCatalog []byte

const (
	catalogSchema    = "secret-rules/v1"
	catalogFoldFlag  = "i"
	catalogMixedName = "mixed-value"
)

type catalogRule struct {
	ID      string `json:"id"`
	Pattern string `json:"pattern"`
	Flags   string `json:"flags"`
	Accept  string `json:"accept"`
}

type catalogFile struct {
	Schema string        `json:"schema"`
	Rules  []catalogRule `json:"rules"`
}

// EN: LoadRules loads portable secret rules from a versioned JSON catalog; the order of the rules is kept.
// RU: LoadRules загружает переносимые правила секретов из версионированного JSON-каталога с сохранением порядка.
func LoadRules(data []byte) ([]Rule, error) {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	var catalog catalogFile
	if err := decoder.Decode(&catalog); err != nil {
		return nil, fmt.Errorf("secret rule catalog: %w", err)
	}
	if _, err := decoder.Token(); !errors.Is(err, io.EOF) {
		return nil, errors.New("secret rule catalog: unexpected data after the document")
	}
	if catalog.Schema != catalogSchema {
		return nil, fmt.Errorf("secret rule catalog: schema must be %q", catalogSchema)
	}
	if len(catalog.Rules) == 0 {
		return nil, errors.New("secret rule catalog: no rules")
	}
	rules := make([]Rule, 0, len(catalog.Rules))
	seen := make(map[string]bool, len(catalog.Rules))
	for index, spec := range catalog.Rules {
		rule, err := compileRule(spec)
		if err != nil {
			return nil, fmt.Errorf("secret rule catalog: rules[%d]: %w", index, err)
		}
		if seen[spec.ID] {
			return nil, fmt.Errorf("secret rule catalog: rules[%d]: duplicate id %q", index, spec.ID)
		}
		seen[spec.ID] = true
		rules = append(rules, rule)
	}
	return rules, nil
}

// EN: compileRule validates one catalog entry and compiles it.
// RU: compileRule проверяет одну запись каталога и компилирует ее.
func compileRule(spec catalogRule) (Rule, error) {
	if spec.ID == "" || spec.Pattern == "" {
		return Rule{}, errors.New("id and pattern are required")
	}
	pattern := spec.Pattern
	switch spec.Flags {
	case "":
	case catalogFoldFlag:
		pattern = "(?i)" + pattern
	default:
		return Rule{}, fmt.Errorf("unsupported flags %q", spec.Flags)
	}
	rule := Rule{ID: spec.ID}
	switch spec.Accept {
	case "":
	case catalogMixedName:
		rule.Accept = mixedValue
	default:
		return Rule{}, fmt.Errorf("unknown accept predicate %q", spec.Accept)
	}
	compiled, err := regexp.Compile(pattern)
	if err != nil {
		return Rule{}, fmt.Errorf("invalid pattern: %w", err)
	}
	rule.Pattern = compiled
	return rule, nil
}
