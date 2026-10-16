package agentdef

import (
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
)

// EN: placeholderPattern matches one {{kind:name}} placeholder.
// RU: placeholderPattern находит один плейсхолдер {{kind:name}}.
var placeholderPattern = regexp.MustCompile(`\{\{([^{}]*)\}\}`)

// EN: capabilityOrder lists the abstract capabilities in the order their tools appear in rendered output.
// RU: capabilityOrder перечисляет абстрактные возможности в порядке появления их инструментов в результате.
var capabilityOrder = []string{"file_read", "file_search", "file_list", "write_file"}

// EN: placeholder is a parsed {{kind:name}} reference.
// RU: placeholder - разобранная ссылка {{kind:name}}.
type placeholder struct {
	kind string
	name string
}

// EN: parsePlaceholders extracts placeholders from text in order of appearance and rejects malformed ones.
// RU: parsePlaceholders извлекает плейсхолдеры из текста по порядку и отклоняет некорректные.
func parsePlaceholders(text string) ([]placeholder, error) {
	var out []placeholder
	for _, m := range placeholderPattern.FindAllStringSubmatch(text, -1) {
		kind, name, ok := strings.Cut(strings.TrimSpace(m[1]), ":")
		if !ok || kind == "" || name == "" {
			return nil, fmt.Errorf("malformed placeholder %q: want {{tool:<name>}} or {{cap:<name>}}", m[0])
		}
		out = append(out, placeholder{kind: kind, name: name})
	}
	if strings.Contains(placeholderPattern.ReplaceAllString(text, ""), "{{") {
		return nil, errors.New("unterminated placeholder: found {{ without closing }}")
	}
	return out, nil
}

// EN: Lint validates tool names, placeholders and capability declarations against the catalog.
// RU: Lint проверяет имена инструментов, плейсхолдеры и объявления возможностей по каталогу.
func Lint(def *Definition, cat Catalog) error {
	if def == nil {
		return errors.New("lint definition: nil definition")
	}
	if !ValidName(def.Name) {
		return fmt.Errorf("lint definition: %w: %q", ErrInvalidName, def.Name)
	}
	if strings.TrimSpace(def.Description) == "" {
		return fmt.Errorf("lint %s: description is empty", def.Name)
	}
	if len(def.Clients) == 0 {
		return fmt.Errorf("lint %s: no clients declared", def.Name)
	}
	for _, c := range def.Clients {
		if c != ClientClaude && c != ClientCodex {
			return fmt.Errorf("lint %s: unknown client %q", def.Name, c)
		}
	}
	for i, t := range def.Tools {
		if slices.Contains(def.Tools[:i], t) {
			return fmt.Errorf("lint %s: tool %q is listed more than once", def.Name, t)
		}
		if !slices.Contains(cat, t) {
			return fmt.Errorf("lint %s: tool %q is not in the research tool set", def.Name, t)
		}
	}
	for client, caps := range def.Capabilities {
		if client != ClientClaude && client != ClientCodex {
			return fmt.Errorf("lint %s: capabilities declare unknown client %q", def.Name, client)
		}
		for name := range caps {
			if !slices.Contains(capabilityOrder, name) {
				return fmt.Errorf("lint %s: client %s declares unknown capability %q", def.Name, client, name)
			}
		}
	}
	refs, err := parsePlaceholders(def.Prompt)
	if err != nil {
		return fmt.Errorf("lint %s prompt: %w", def.Name, err)
	}
	for _, r := range refs {
		switch r.kind {
		case "tool":
			if !slices.Contains(cat, r.name) {
				return fmt.Errorf("lint %s: placeholder tool %q is not in the research tool set", def.Name, r.name)
			}
		case "cap":
			if !slices.Contains(capabilityOrder, r.name) {
				return fmt.Errorf("lint %s: placeholder capability %q is unknown", def.Name, r.name)
			}
			for _, c := range def.Clients {
				if def.Capabilities[c][r.name] == "" {
					return fmt.Errorf("lint %s: capability %q is not declared for client %s", def.Name, r.name, c)
				}
			}
		default:
			return fmt.Errorf("lint %s: placeholder kind %q is unknown (want tool or cap)", def.Name, r.kind)
		}
	}
	return nil
}
