package setup

import (
	"context"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: StartSearXNG runs `docker compose -f <Source>/deploy/compose.yaml --profile searxng up -d --wait searxng` through
// EN: env.Runner with a bounded context; a failure carries the docker output.
// RU: StartSearXNG запускает `docker compose -f <Source>/deploy/compose.yaml --profile searxng up -d --wait searxng` через
// RU: env.Runner с ограниченным контекстом; сбой содержит вывод docker.
func StartSearXNG(ctx context.Context, env Env) error { return ErrNotImplemented }

// EN: ValidateInstance checks the URL of an existing SearXNG instance before any request: http or https, no credentials, a
// EN: host that is loopback or private unless allowPublic is set.
// RU: ValidateInstance проверяет URL существующего экземпляра SearXNG до любого запроса: http или https, без учетных данных,
// RU: хост loopback или частный, если не задан allowPublic.
func ValidateInstance(raw string, allowPublic bool) (rconfig.SearXNGSettings, error) {
	return rconfig.SearXNGSettings{}, ErrNotImplemented
}
