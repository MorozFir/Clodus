package free

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Context7 is the library documentation adapter over MCP; it needs a free API key.
// RU: Context7 - адаптер документации библиотек через MCP; требует бесплатный ключ API.
type Context7 struct {
	resolver provider.CredentialResolver
	opts     options
}

// EN: NewContext7 builds the adapter; the resolver supplies the API key at call time.
// RU: NewContext7 строит адаптер; резолвер выдает ключ API в момент вызова.
func NewContext7(r provider.CredentialResolver, opts ...Option) *Context7 {
	return &Context7{resolver: r, opts: apply(opts)}
}

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (c *Context7) Descriptor() provider.Descriptor { return provider.Descriptor{ID: "context7"} }

// EN: Search is not implemented yet.
// RU: Search еще не реализован.
func (c *Context7) Search(_ context.Context, _ provider.Query) (provider.Response, error) {
	return provider.Response{}, ErrNotImplemented
}
