package free

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Arxiv is the arXiv paper search adapter.
// RU: Arxiv - адаптер поиска статей arXiv.
type Arxiv struct{ opts options }

// EN: NewArxiv builds the adapter.
// RU: NewArxiv строит адаптер.
func NewArxiv(opts ...Option) *Arxiv { return &Arxiv{opts: apply(opts)} }

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (a *Arxiv) Descriptor() provider.Descriptor { return provider.Descriptor{ID: "arxiv"} }

// EN: Search is not implemented yet.
// RU: Search еще не реализован.
func (a *Arxiv) Search(_ context.Context, _ provider.Query) (provider.Response, error) {
	return provider.Response{}, ErrNotImplemented
}
