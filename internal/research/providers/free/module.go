package free

import (
	"log/slog"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: loggerParam receives the optional application logger.
// RU: loggerParam получает необязательный журнал приложения.
type loggerParam struct {
	fx.In

	Logger *slog.Logger `optional:"true"`
}

func (p loggerParam) options() []Option {
	if p.Logger == nil {
		return nil
	}
	return []Option{WithLogger(p.Logger)}
}

type credentialParams struct {
	fx.In

	Resolver provider.CredentialResolver
	Logger   *slog.Logger `optional:"true"`
}

func (p credentialParams) options() []Option { return loggerParam{Logger: p.Logger}.options() }

// EN: Module registers the free provider adapters in the provider group.
// RU: Module регистрирует адаптеры бесплатных провайдеров в группе провайдеров.
var Module = fx.Module("research-providers-free",
	provider.AsProvider(func(p loggerParam) *Arxiv { return NewArxiv(p.options()...) }),
	provider.AsProvider(func(p loggerParam) *DeepWiki { return NewDeepWiki(p.options()...) }),
	provider.AsProvider(func(p credentialParams) *Context7 { return NewContext7(p.Resolver, p.options()...) }),
	provider.AsProvider(func(p credentialParams) *GitHubSearch { return NewGitHubSearch(p.Resolver, p.options()...) }),
)
