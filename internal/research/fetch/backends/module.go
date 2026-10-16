package backends

import (
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Module provides the SearXNG provider into the provider group from a SearXNGSettings value.
// RU: Module поставляет провайдера SearXNG в группу провайдеров из значения SearXNGSettings.
var Module = fx.Module("research-backends",
	provider.AsProvider(func(settings SearXNGSettings) (*SearXNG, error) { return NewSearXNG(settings) }),
)
