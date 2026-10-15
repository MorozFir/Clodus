package free

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: DeepWiki is the repository question-answering adapter over MCP.
// RU: DeepWiki - адаптер ответов на вопросы о репозитории через MCP.
type DeepWiki struct{ opts options }

// EN: NewDeepWiki builds the adapter.
// RU: NewDeepWiki строит адаптер.
func NewDeepWiki(opts ...Option) *DeepWiki { return &DeepWiki{opts: apply(opts)} }

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (d *DeepWiki) Descriptor() provider.Descriptor { return provider.Descriptor{ID: "deepwiki"} }

// EN: Search is not implemented yet.
// RU: Search еще не реализован.
func (d *DeepWiki) Search(_ context.Context, _ provider.Query) (provider.Response, error) {
	return provider.Response{}, ErrNotImplemented
}
