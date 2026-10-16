package provider

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

const (
	context7Endpoint = "https://mcp.context7.com/mcp"
	deepWikiEndpoint = "https://mcp.deepwiki.com/mcp" //nolint:gosec // G101 false positive: public endpoint URL, not a credential
)

var (
	libraryIDRe = regexp.MustCompile(`(?i)library id:\s*(/[\w.\-]+/[\w.\-]+(?:/[\w.\-]+)?)`)
	bareIDRe    = regexp.MustCompile(`(?m)^\s*[-*]?\s*(/[\w.\-]+/[\w.\-]+)\s*$`)
	sourceRe    = regexp.MustCompile(`(?im)^\s*source:\s*(\S+)`)
	titleRe     = regexp.MustCompile(`(?im)^\s*title:\s*(.+)$`)
	headingRe   = regexp.MustCompile(`(?m)^#{1,6}\s+(.+)$`)
	separatorRe = regexp.MustCompile(`\n\s*-{20,}\s*\n`)
)

// --- Context7 (MCP) ---

type context7 struct{ base }

func newContext7(cfg Config) Candidate {
	return context7{base{id: "context7", classes: []string{"docs"}, cfg: cfg}}
}

func (c context7) Search(ctx context.Context, q question.Question) (Response, error) {
	h := map[string]string{}
	if k := c.key("CONTEXT7_API_KEY"); k != "" {
		h["Authorization"] = "Bearer " + k
	}
	cl := newMCPClient(context7Endpoint, c.cfg.caller(), h)
	cl.init(ctx)
	resolved, err := cl.callTool(ctx, "resolve-library-id", map[string]any{"query": q.Question, "libraryName": q.Question})
	if err != nil {
		return Response{Raw: cl.rawBytes(), Attempts: 1}, err
	}
	id := parseLibraryID(resolved)
	if id == "" {
		return Response{Raw: cl.rawBytes(), Attempts: 1}, fmt.Errorf("context7: no library id in resolver output")
	}
	docs, err := cl.callTool(ctx, "query-docs", map[string]any{"libraryId": id, "query": q.Question})
	if err != nil {
		return Response{Raw: cl.rawBytes(), Attempts: 1}, err
	}
	return Response{Items: parseContext7Docs(id, docs), Raw: cl.rawBytes(), Attempts: 1}, nil
}

func parseLibraryID(s string) string {
	if m := libraryIDRe.FindStringSubmatch(s); m != nil {
		return m[1]
	}
	if m := bareIDRe.FindStringSubmatch(s); m != nil {
		return m[1]
	}
	return ""
}

// parseContext7Docs splits the documentation text into snippet items.
// RU: Разбивает текст документации на элементы-сниппеты.
func parseContext7Docs(libraryID, text string) []record.Item {
	var items []record.Item
	for _, block := range separatorRe.Split(text, -1) {
		block = strings.TrimSpace(block)
		if block == "" {
			continue
		}
		it := record.Item{URL: "https://context7.com" + libraryID, Snippet: clip(block, 500)}
		if m := sourceRe.FindStringSubmatch(block); m != nil {
			it.URL = m[1]
		}
		if m := titleRe.FindStringSubmatch(block); m != nil {
			it.Title = clip(m[1], 200)
		} else if m := headingRe.FindStringSubmatch(block); m != nil {
			it.Title = clip(m[1], 200)
		}
		items = append(items, it)
	}
	return items
}

// --- DeepWiki (MCP) ---

type deepwiki struct{ base }

func newDeepWiki(cfg Config) Candidate {
	return deepwiki{base{id: "deepwiki", classes: []string{"docs", "code"}, cfg: cfg}}
}

// Applies implements Applicable: DeepWiki answers questions about one repository.
// RU: Реализует Applicable: DeepWiki отвечает на вопросы об одном репозитории.
func (deepwiki) Applies(q question.Question) (bool, string) {
	if q.Repo == "" {
		return false, "question has no repository scope"
	}
	return true, ""
}

func (d deepwiki) Search(ctx context.Context, q question.Question) (Response, error) {
	cl := newMCPClient(deepWikiEndpoint, d.cfg.caller(), nil)
	cl.init(ctx)
	text, err := cl.callTool(ctx, "ask_question", map[string]any{"repoName": q.Repo, "question": q.Question})
	if err != nil {
		return Response{Raw: cl.rawBytes(), Attempts: 1}, err
	}
	items := []record.Item{{URL: "https://deepwiki.com/" + q.Repo, Title: "DeepWiki: " + q.Repo, Snippet: clip(text, 500)}}
	return Response{Items: items, Answer: text, Raw: cl.rawBytes(), Attempts: 1}, nil
}
