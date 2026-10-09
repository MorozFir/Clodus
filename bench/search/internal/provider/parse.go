package provider

import (
	"encoding/xml"
	"fmt"
	"sort"
	"strings"

	"github.com/MorozFir/clodus/bench/search/internal/record"
)

type atomFeed struct {
	Entries []struct {
		ID        string `xml:"id"`
		Title     string `xml:"title"`
		Summary   string `xml:"summary"`
		Published string `xml:"published"`
	} `xml:"entry"`
}

// parseArXiv converts an Atom feed of the arXiv API into items.
// RU: Преобразует Atom-ленту API arXiv в элементы выдачи.
func parseArXiv(body []byte) ([]record.Item, error) {
	var feed atomFeed
	if err := xml.Unmarshal(body, &feed); err != nil {
		return nil, fmt.Errorf("decode arxiv feed: %w", err)
	}
	var items []record.Item
	for _, e := range feed.Entries {
		date, _, _ := strings.Cut(e.Published, "T")
		items = append(items, record.Item{
			URL: strings.Replace(strings.TrimSpace(e.ID), "http://", "https://", 1), Title: clip(e.Title, 300),
			Snippet: clip(strings.TrimSpace(date+" "+e.Summary), 500),
		})
	}
	return items, nil
}

// invertedAbstract rebuilds an abstract from the OpenAlex inverted index.
// RU: Восстанавливает аннотацию из инвертированного индекса OpenAlex.
func invertedAbstract(idx map[string][]int) string {
	type pos struct {
		at   int
		word string
	}
	var ps []pos
	for w, at := range idx {
		for _, a := range at {
			ps = append(ps, pos{a, w})
		}
	}
	sort.Slice(ps, func(i, j int) bool { return ps[i].at < ps[j].at })
	words := make([]string, len(ps))
	for i, p := range ps {
		words[i] = p.word
	}
	return strings.Join(words, " ")
}
