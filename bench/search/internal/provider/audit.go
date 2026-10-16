package provider

import (
	"fmt"
	"sort"
	"strings"
	"time"
)

// Limit is a published or self-imposed request rate for a host and path prefix.
// RU: Опубликованный или самостоятельно заданный предел частоты запросов для хоста и префикса пути.
type Limit struct {
	Host      string `json:"host"`
	Prefix    string `json:"prefix,omitempty"`
	PerMinute int    `json:"per_minute"`
	Source    string `json:"source"`
}

// Limits lists the rates the audit enforces.
// RU: Список пределов, которые проверяет аудит.
var Limits = []Limit{
	{"export.arxiv.org", "", 20, "arXiv API terms: one request per 3 seconds"},
	{"api.github.com", "/search/code", 10, "GitHub REST: code search 10 requests per minute"},
	{"api.github.com", "", 30, "GitHub REST: search 30 requests per minute"},
	{"api.crossref.org", "", 3000, "Crossref public pool: 50 requests per second"},
	{"api.openalex.org", "", 600, "OpenAlex: 10 requests per second"},
	{"mcp.context7.com", "", 60, "no published limit; self-imposed"},
	{"mcp.deepwiki.com", "", 60, "no published limit; self-imposed"},
}

// HostAudit is the per-host outcome of the audit.
// RU: Результат аудита по хосту.
type HostAudit struct {
	Host         string `json:"host"`
	Requests     int    `json:"requests"`
	MaxPerMinute int    `json:"max_per_minute"`
	LimitPerMin  int    `json:"limit_per_minute,omitempty"`
	LimitSource  string `json:"limit_source,omitempty"`
}

// Audit is the verdict over a request log.
// RU: Вердикт по журналу запросов.
type Audit struct {
	Requests   int         `json:"requests"`
	Paid       int         `json:"paid_calls"`
	Blocked    int         `json:"blocked_calls"`
	Hosts      []HostAudit `json:"hosts"`
	Violations []string    `json:"violations"`
}

// OK reports whether the audit found no violations.
// RU: Сообщает, что нарушений не найдено.
func (a Audit) OK() bool { return len(a.Violations) == 0 }

// AuditRequests checks that no paid endpoint was called and that rates stay within Limits.
// RU: Проверяет, что платные точки не вызывались, а частота не превышает Limits.
func AuditRequests(rows []Request) Audit {
	a := Audit{Requests: len(rows)}
	byHost := map[string][]time.Time{}
	for _, r := range rows {
		if r.Blocked {
			a.Blocked++
		}
		if IsPaidHost(r.Host) {
			a.Paid++
			if !r.Blocked {
				a.Violations = append(a.Violations, fmt.Sprintf("paid host called: %s (%s)", r.Host, r.Candidate))
			}
			continue
		}
		byHost[r.Host] = append(byHost[r.Host], r.At)
	}
	hosts := make([]string, 0, len(byHost))
	for h := range byHost {
		hosts = append(hosts, h)
	}
	sort.Strings(hosts)
	for _, h := range hosts {
		ha := HostAudit{Host: h, Requests: len(byHost[h]), MaxPerMinute: maxPerMinute(byHost[h])}
		for _, l := range Limits {
			if l.Host != h || l.Prefix != "" {
				continue
			}
			ha.LimitPerMin, ha.LimitSource = l.PerMinute, l.Source
		}
		if ha.LimitPerMin > 0 && ha.MaxPerMinute > ha.LimitPerMin {
			a.Violations = append(a.Violations, fmt.Sprintf("%s: %d requests in a minute, limit %d", h, ha.MaxPerMinute, ha.LimitPerMin))
		}
		a.Hosts = append(a.Hosts, ha)
	}
	for _, l := range Limits {
		if l.Prefix == "" {
			continue
		}
		var ts []time.Time
		for _, r := range rows {
			if r.Host == l.Host && strings.HasPrefix(r.Path, l.Prefix) {
				ts = append(ts, r.At)
			}
		}
		if m := maxPerMinute(ts); m > l.PerMinute {
			a.Violations = append(a.Violations, fmt.Sprintf("%s%s: %d requests in a minute, limit %d", l.Host, l.Prefix, m, l.PerMinute))
		}
	}
	return a
}

func maxPerMinute(ts []time.Time) int {
	sort.Slice(ts, func(i, j int) bool { return ts[i].Before(ts[j]) })
	best, lo := 0, 0
	for hi := range ts {
		for ts[hi].Sub(ts[lo]) >= time.Minute {
			lo++
		}
		best = max(best, hi-lo+1)
	}
	return best
}
