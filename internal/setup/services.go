package setup

import (
	"context"
	"errors"
	"fmt"
	"net/netip"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: composeUpTimeout bounds `docker compose up --wait`.
// RU: composeUpTimeout ограничивает `docker compose up --wait`.
const composeUpTimeout = 3 * time.Minute

// EN: maxToolOutput is the longest tool output that an error text carries.
// RU: maxToolOutput - наибольший вывод программы, который переносится в текст ошибки.
const maxToolOutput = 2048

// EN: errPublicHost marks an instance address that needs the allow_public confirmation.
// RU: errPublicHost помечает адрес экземпляра, которому нужно подтверждение allow_public.
var errPublicHost = errors.New("host is neither loopback nor private")

// EN: StartSearXNG runs `docker compose -f <Source>/deploy/compose.yaml --profile searxng up -d --wait searxng` through
// EN: env.Runner with a bounded context; a failure carries the docker output.
// RU: StartSearXNG запускает `docker compose -f <Source>/deploy/compose.yaml --profile searxng up -d --wait searxng` через
// RU: env.Runner с ограниченным контекстом; сбой содержит вывод docker.
func StartSearXNG(ctx context.Context, env Env) error {
	ctx, cancel := context.WithTimeout(ctx, composeUpTimeout)
	defer cancel()
	// EN: the compose path is made absolute so that it does not combine with the working directory of the call.
	// RU: путь compose делается абсолютным, чтобы он не складывался с рабочим каталогом вызова.
	compose, err := filepath.Abs(filepath.Join(env.Source, "deploy", "compose.yaml"))
	if err != nil {
		return fmt.Errorf("resolve compose file: %w", err)
	}
	out, err := env.Runner.Run(ctx, env.Source, "docker", "compose", "-f", compose,
		"--profile", SearXNGID, "up", "-d", "--wait", SearXNGID)
	if err != nil {
		return fmt.Errorf("start searxng with docker compose: %w%s", err, toolOutput(out))
	}
	return nil
}

// EN: toolOutput formats the output of a failed program for an error text: trimmed, bounded and on its own line.
// RU: toolOutput форматирует вывод неудавшейся программы для текста ошибки: без краев, ограниченный, на отдельной строке.
func toolOutput(out []byte) string {
	text := strings.TrimSpace(string(out))
	if text == "" {
		return ""
	}
	if len(text) > maxToolOutput {
		text = text[:maxToolOutput] + "..."
	}
	return "\n" + text
}

// EN: ValidateInstance checks the URL of an existing SearXNG instance before any request: http or https, no credentials, a
// EN: host that is loopback or private unless allowPublic is set.
// RU: ValidateInstance проверяет URL существующего экземпляра SearXNG до любого запроса: http или https, без учетных данных,
// RU: хост loopback или частный, если не задан allowPublic.
func ValidateInstance(raw string, allowPublic bool) (rconfig.SearXNGSettings, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return rconfig.SearXNGSettings{}, fmt.Errorf("%w: searxng url is empty", ErrInvalidAnswers)
	}
	lower := strings.ToLower(raw)
	if !strings.HasPrefix(lower, "http://") && !strings.HasPrefix(lower, "https://") {
		return rconfig.SearXNGSettings{}, fmt.Errorf("%w: searxng url scheme must be http or https", ErrInvalidAnswers)
	}
	u, err := url.Parse(raw)
	if err != nil {
		return rconfig.SearXNGSettings{}, fmt.Errorf("%w: searxng url is not a valid url", ErrInvalidAnswers)
	}
	if u.User != nil {
		return rconfig.SearXNGSettings{}, fmt.Errorf("%w: searxng url must not carry credentials", ErrInvalidAnswers)
	}
	host := u.Hostname()
	if host == "" {
		return rconfig.SearXNGSettings{}, fmt.Errorf("%w: searxng url has no host", ErrInvalidAnswers)
	}
	if !allowPublic && !localHost(host) {
		return rconfig.SearXNGSettings{}, fmt.Errorf("%w: searxng host must be loopback or private, set allow_public to use another host: %w", ErrInvalidAnswers, errPublicHost)
	}
	return rconfig.SearXNGSettings{BaseURL: raw, AllowPublic: allowPublic}, nil
}

// EN: localHost reports whether the host is the name localhost or a loopback or private address.
// RU: localHost сообщает, является ли хост именем localhost либо loopback или частным адресом.
func localHost(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip, err := netip.ParseAddr(host)
	if err != nil {
		return false
	}
	ip = ip.Unmap()
	return ip.IsLoopback() || ip.IsPrivate()
}
