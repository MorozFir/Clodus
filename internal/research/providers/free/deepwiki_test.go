package free_test

import (
	"context"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
)

// EN: A repository-scoped question calls ask_question with the repository and the text, and returns the answer as one item.
// RU: Вопрос о репозитории вызывает ask_question с репозиторием и текстом и возвращает ответ одним элементом.
func TestDeepWiki_AnswersRecordedQuestion(t *testing.T) {
	for _, class := range []provider.Class{provider.ClassDocs, provider.ClassCode} {
		t.Run(string(class), func(t *testing.T) {
			fake := newMCPFake(t, map[string]toolReply{"ask_question": {text: fixtureText(t, "deepwiki-answer.json")}})
			d := free.NewDeepWiki(free.WithEndpoint(fake.endpoint()))

			resp, err := d.Search(context.Background(), provider.Query{Class: class, Text: "Which release introduced min and max?", Library: "golang/go", Limit: 5})

			require.NoError(t, err)
			require.NotEmpty(t, resp.Items)
			assert.Equal(t, "https://deepwiki.com/golang/go", resp.Items[0].URL)
			assert.Contains(t, resp.Items[0].Title, "golang/go")
			assert.Contains(t, resp.Items[0].Snippet, "min")
			assert.Equal(t, "deepwiki", resp.Items[0].Provider)
			calls := fake.toolCalls()
			require.Len(t, calls, 1)
			assert.Equal(t, "ask_question", calls[0].name)
			assert.Equal(t, "golang/go", calls[0].args["repoName"])
			assert.Equal(t, "Which release introduced min and max?", calls[0].args["question"])
		})
	}
}

// EN: Without a repository identifier the adapter makes no network call and returns an empty response with a note.
// RU: Без идентификатора репозитория адаптер не выполняет сетевых вызовов и возвращает пустой ответ с примечанием.
func TestDeepWiki_NoRepositorySkipsWithoutCall(t *testing.T) {
	fake := newMCPFake(t, map[string]toolReply{"ask_question": {text: "unused"}})
	d := free.NewDeepWiki(free.WithEndpoint(fake.endpoint()))

	resp, err := d.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "How does the scheduler work?", Limit: 5})

	require.NoError(t, err)
	assert.Empty(t, resp.Items)
	assert.NotEmpty(t, resp.Notes)
	assert.Empty(t, fake.log.all(), "no request may reach the server")
}

// EN: A tool result flagged as an error is returned as an error naming the provider.
// RU: Результат инструмента с признаком ошибки возвращается как ошибка с именем провайдера.
func TestDeepWiki_ToolErrorIsError(t *testing.T) {
	fake := newMCPFake(t, map[string]toolReply{"ask_question": {text: "repository not indexed", isError: true}})
	d := free.NewDeepWiki(free.WithEndpoint(fake.endpoint()))

	resp, err := d.Search(context.Background(), provider.Query{Class: provider.ClassDocs, Text: "question", Library: "owner/unknown", Limit: 5})

	require.Error(t, err)
	assert.Empty(t, resp.Items)
	assert.Contains(t, err.Error(), "deepwiki")
}
