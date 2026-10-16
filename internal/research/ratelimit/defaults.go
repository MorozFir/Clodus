package ratelimit

import (
	"bytes"
	"fmt"
	"sort"
	"time"

	"gopkg.in/yaml.v3"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: defaultEntry is one row of the table of published limits.
// RU: defaultEntry - одна строка таблицы опубликованных ограничений.
type defaultEntry struct {
	id     string
	limit  Limit
	source string
	note   string
}

// EN: defaultTable holds the published free limits (access date 2026-10-10).
// RU: defaultTable содержит опубликованные бесплатные ограничения (дата обращения 2026-10-10).
var defaultTable = []defaultEntry{
	{
		id:     "arxiv",
		limit:  Limit{Rate: 1, Interval: 3 * time.Second, MaxWait: 10 * time.Second},
		source: "https://info.arxiv.org/help/api/tou.html",
		note:   "no more than one request every three seconds",
	},
	{
		id:     "context7",
		limit:  Limit{Rate: 60, Interval: 60 * time.Second, MaxWait: DefaultMaxWait, Quota: 32},
		source: "https://context7.com/plans",
		note:   "free plan 1000 calls per month, expressed as a daily quota of 32; the per-minute rate is an unpublished conservative default",
	},
	{
		id:     "deepwiki",
		limit:  Limit{Rate: 60, Interval: 60 * time.Second, MaxWait: DefaultMaxWait},
		source: "https://docs.devin.ai/work-with-devin/deepwiki-mcp",
		note:   "unpublished limit, conservative client-side default",
	},
	{
		id:     "github-search",
		limit:  Limit{Rate: 10, Interval: 60 * time.Second, MaxWait: DefaultMaxWait},
		source: "https://docs.github.com/en/rest/search/search",
		note:   "unauthenticated search allows 10 requests per minute",
	},
}

// EN: DefaultLimits returns the published free limits by provider id.
// RU: DefaultLimits возвращает опубликованные бесплатные ограничения по id провайдера.
func DefaultLimits() map[string]Limit {
	out := make(map[string]Limit, len(defaultTable))
	for _, e := range defaultTable {
		out[e.id] = e.limit
	}
	return out
}

// EN: DefaultSources returns, by provider id, the address of the page that publishes the limit.
// RU: DefaultSources возвращает по id провайдера адрес страницы, публикующей ограничение.
func DefaultSources() map[string]string {
	out := make(map[string]string, len(defaultTable))
	for _, e := range defaultTable {
		out[e.id] = e.source
	}
	return out
}

// EN: DefaultSettings returns the default limits in the form of the configuration section.
// RU: DefaultSettings возвращает ограничения по умолчанию в форме секции конфигурации.
func DefaultSettings() map[string]rconfig.LimitSettings {
	out := make(map[string]rconfig.LimitSettings, len(defaultTable))
	for _, e := range defaultTable {
		out[e.id] = settingsOf(e.limit)
	}
	return out
}

// EN: settingsOf converts a resolved limit to the configuration form.
// RU: settingsOf преобразует итоговое ограничение в форму конфигурации.
func settingsOf(l Limit) rconfig.LimitSettings {
	return rconfig.LimitSettings{
		Rate:            l.Rate,
		IntervalSeconds: int(l.Interval / time.Second),
		MaxWaitSeconds:  int(l.MaxWait / time.Second),
		Quota:           l.Quota,
	}
}

// EN: DefaultConfigYAML renders the research.limits section of the default configuration with a source comment per provider.
// RU: DefaultConfigYAML формирует секцию research.limits конфигурации по умолчанию с комментарием об источнике для каждого провайдера.
func DefaultConfigYAML() ([]byte, error) {
	entries := append([]defaultEntry(nil), defaultTable...)
	sort.Slice(entries, func(i, j int) bool { return entries[i].id < entries[j].id })
	var buf bytes.Buffer
	buf.WriteString("research:\n  limits:\n")
	for _, e := range entries {
		fmt.Fprintf(&buf, "    # %s: %s (source: %s)\n", e.id, e.note, e.source)
		body, err := yaml.Marshal(map[string]rconfig.LimitSettings{e.id: settingsOf(e.limit)})
		if err != nil {
			return nil, fmt.Errorf("render default limit of %s: %w", e.id, err)
		}
		for _, line := range bytes.Split(bytes.TrimRight(body, "\n"), []byte("\n")) {
			buf.WriteString("    ")
			buf.Write(line)
			buf.WriteString("\n")
		}
	}
	return buf.Bytes(), nil
}
