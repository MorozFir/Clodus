package free_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

func context7With(t *testing.T, fake *mcpFake) *free.Context7 {
	t.Helper()
	r := &testutil.Resolver{Values: map[string]string{"context7-api-key": context7Key}}
	return free.NewContext7(r, free.WithEndpoint(fake.endpoint()))
}

// EN: The adapter resolves the library, queries its documentation with the resolved id and returns one item per snippet.
// RU: Адаптер определяет библиотеку, запрашивает ее документацию по найденному id и возвращает по элементу на фрагмент.
func TestContext7_ResolvesAndQueriesRecordedDocs(t *testing.T) {
	fake := newMCPFake(t, map[string]toolReply{
		"resolve-library-id": {text: fixtureText(t, "context7-resolve.json")},
		"query-docs":         {text: fixtureText(t, "context7-docs.json")},
	})
	c := context7With(t, fake)

	resp, err := c.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "how to configure linters", Library: "golangci-lint", Limit: 10})

	require.NoError(t, err)
	require.Len(t, resp.Items, 4)
	assert.Equal(t, "https://github.com/golangci/golangci-lint/blob/main/.golangci.reference.yml", resp.Items[0].URL)
	assert.Equal(t, "Minimal v2 config and default linters group", resp.Items[0].Title)
	assert.Contains(t, resp.Items[0].Snippet, "version: \"2\"")
	assert.Equal(t, "https://github.com/golangci/golangci-lint/blob/main/docs/content/docs/product/migration-guide.md", resp.Items[1].URL)
	for _, it := range resp.Items {
		assert.Equal(t, "context7", it.Provider)
	}
	calls := fake.toolCalls()
	require.Len(t, calls, 2)
	assert.Equal(t, "resolve-library-id", calls[0].name)
	assert.Equal(t, "golangci-lint", calls[0].args["libraryName"])
	assert.Equal(t, "how to configure linters", calls[0].args["query"])
	assert.Equal(t, "query-docs", calls[1].name)
	assert.Equal(t, "/golangci/golangci-lint", calls[1].args["libraryId"])
	assert.Equal(t, "how to configure linters", calls[1].args["query"])
}

// EN: Every request to the endpoint carries the resolved key as a bearer token.
// RU: Каждый запрос к серверу несет полученный ключ как bearer-токен.
func TestContext7_SendsBearerKey(t *testing.T) {
	fake := newMCPFake(t, map[string]toolReply{
		"resolve-library-id": {text: fixtureText(t, "context7-resolve.json")},
		"query-docs":         {text: fixtureText(t, "context7-docs.json")},
	})
	c := context7With(t, fake)

	_, err := c.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "linters", Library: "golangci-lint", Limit: 10})

	require.NoError(t, err)
	reqs := fake.log.all()
	require.NotEmpty(t, reqs)
	for _, r := range reqs {
		assert.Equal(t, "Bearer "+context7Key, r.Header.Get("Authorization"), "%s %s", r.Method, r.Path)
	}
}

// EN: A "no documentation matched" answer is an empty response, not a provider failure.
// RU: Ответ "документация не найдена" является пустым результатом, а не сбоем провайдера.
func TestContext7_NoDocumentationMatchedIsEmpty(t *testing.T) {
	fake := newMCPFake(t, map[string]toolReply{
		"resolve-library-id": {text: fixtureText(t, "context7-resolve.json")},
		"query-docs":         {text: "No documentation matched the query."},
	})
	c := context7With(t, fake)

	resp, err := c.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "unrelated topic", Library: "golangci-lint", Limit: 10})

	require.NoError(t, err)
	assert.Empty(t, resp.Items)
	assert.Len(t, fake.toolCalls(), 2)
}

// EN: A library that cannot be resolved is an empty response and no documentation query is made.
// RU: Библиотека, которую не удалось определить, дает пустой ответ и запрос документации не выполняется.
func TestContext7_UnresolvedLibraryIsEmpty(t *testing.T) {
	fake := newMCPFake(t, map[string]toolReply{
		"resolve-library-id": {text: "No libraries found matching the provided name."},
		"query-docs":         {text: "unused"},
	})
	c := context7With(t, fake)

	resp, err := c.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "anything", Library: "no-such-library", Limit: 10})

	require.NoError(t, err)
	assert.Empty(t, resp.Items)
	calls := fake.toolCalls()
	require.Len(t, calls, 1)
	assert.Equal(t, "resolve-library-id", calls[0].name)
}

// EN: A tool result flagged as an error is returned as an error naming the provider.
// RU: Результат инструмента с признаком ошибки возвращается как ошибка с именем провайдера.
func TestContext7_ToolErrorIsError(t *testing.T) {
	fake := newMCPFake(t, map[string]toolReply{
		"resolve-library-id": {text: "invalid api key", isError: true},
		"query-docs":         {text: "unused"},
	})
	c := context7With(t, fake)

	resp, err := c.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "linters", Library: "golangci-lint", Limit: 10})

	require.Error(t, err)
	assert.Empty(t, resp.Items)
	assert.Contains(t, err.Error(), "context7")
}
