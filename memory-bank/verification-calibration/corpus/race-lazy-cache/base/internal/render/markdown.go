package render

import (
	"html"
	"strings"
)

// ToHTML converts the small Markdown subset of the wiki (headings and paragraphs) to HTML, escaping text.
// ToHTML преобразует небольшое подмножество Markdown вики (заголовки и абзацы) в HTML с экранированием текста.
func ToHTML(src string) string {
	var b strings.Builder
	for _, line := range strings.Split(strings.TrimSpace(src), "\n") {
		switch {
		case strings.HasPrefix(line, "# "):
			b.WriteString("<h1>" + html.EscapeString(strings.TrimPrefix(line, "# ")) + "</h1>\n")
		case line != "":
			b.WriteString("<p>" + html.EscapeString(line) + "</p>\n")
		}
	}
	return b.String()
}
