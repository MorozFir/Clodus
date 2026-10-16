// EN: Package research composes the modules of the research gateway: configuration, providers, router, fetch, tools and the outbound guard.
// RU: Пакет research собирает модули шлюза исследований: конфигурацию, провайдеров, маршрутизатор, загрузку страниц,
// RU: инструменты и исходящий охранник.
package research

import (
	"fmt"

	"go.uber.org/fx"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/providers/free"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/tools"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: Module composes the research gateway and bridges the secrets resolver to the credential port of the providers.
// RU: Module собирает шлюз исследований и связывает резолвер секретов с портом секретов провайдеров.
var Module = fx.Module("research",
	rconfig.Module,
	provider.Module,
	free.Module,
	backends.Module,
	router.Module,
	fetch.Module,
	tools.Module,
	guard.Module,
	ratelimit.Module,
	fx.Provide(func(r *secrets.Resolver) provider.CredentialResolver { return r }),
	fx.Provide(searxngSettings),
)

// EN: searxngSettings bridges the configuration section to the settings of the SearXNG provider and rejects an invalid
// EN: base URL at startup; the error names the key and never repeats the URL, which may carry credentials.
// RU: searxngSettings связывает секцию конфигурации с настройками провайдера SearXNG и отклоняет некорректный base_url
// RU: при запуске; ошибка называет ключ и не повторяет URL, который может содержать учетные данные.
func searxngSettings(s rconfig.Settings) (backends.SearXNGSettings, error) {
	settings := backends.SearXNGSettings{
		BaseURL:        s.SearXNG.BaseURL,
		AllowPublic:    s.SearXNG.AllowPublic,
		TimeoutSeconds: s.SearXNG.TimeoutSeconds,
	}
	if _, err := backends.NewSearXNG(settings); err != nil {
		return backends.SearXNGSettings{}, fmt.Errorf("research.searxng.base_url: %w", err)
	}
	return settings, nil
}
