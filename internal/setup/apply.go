package setup

import (
	"context"
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strings"

	"github.com/MorozFir/clodus/internal/agentdef"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: Names used by apply: the default binary, the agent that is registered and the project configuration path.
// RU: Имена, которые использует apply: бинарный файл по умолчанию, регистрируемый агент и путь конфигурации проекта.
const (
	defaultBinary = "clodus"
	agentName     = "researcher"
)

// EN: configRelPath is the project configuration file relative to the project root.
// RU: configRelPath - файл конфигурации проекта относительно корня проекта.
var configRelPath = filepath.Join(".clodus", "config.yaml")

// EN: ApplyOptions are the flags of one apply that are not answers.
// RU: ApplyOptions - параметры одного применения, не являющиеся ответами.
type ApplyOptions struct {
	PurgeCredentials bool
	Binary           string
}

// EN: Result lists what an apply changed and the warnings it printed.
// RU: Result перечисляет, что изменило применение, и напечатанные предупреждения.
type Result struct {
	Changed  []string
	Warnings []string
}

// EN: Apply carries out the answers: prerequisite check, SearXNG start and probe, keys, client registration and, last, the configuration.
// RU: Apply выполняет ответы: проверка предусловий, запуск и проверка SearXNG, ключи, регистрация клиентов и в конце конфигурация.
func Apply(ctx context.Context, env Env, a Answers, opts ApplyOptions) (Result, error) {
	a = a.Normalize()
	if err := a.Validate(); err != nil {
		return Result{}, err
	}
	searxng, err := searxngSettings(a.SearXNG)
	if err != nil {
		return Result{}, err
	}
	if a.SearXNG.Mode == ModeManaged {
		if err := checkDocker(ctx, env); err != nil {
			return Result{}, err
		}
	}
	configPath := filepath.Join(env.Root, configRelPath)
	previous, err := ReadSelection(configPath)
	if err != nil {
		return Result{}, err
	}
	var def *agentdef.Definition
	if len(a.Clients) > 0 {
		if def, err = loadAgent(env); err != nil {
			return Result{}, err
		}
	}
	if searxng != nil {
		if env.Probe == nil {
			return Result{}, errors.New("searxng health check: no health probe is configured")
		}
		if a.SearXNG.Mode == ModeManaged {
			if err := StartSearXNG(ctx, env); err != nil {
				return Result{}, err
			}
		}
		if h := env.Probe(ctx, *searxng); h.Status != backends.StatusOK {
			return Result{}, fmt.Errorf("searxng health check: %s: %s", h.Status, h.Message)
		}
	}
	var res Result
	if err := storeKeys(ctx, env, a, &res); err != nil {
		return res, err
	}
	if err := registerClients(env, a, opts, def, &res); err != nil {
		return res, err
	}
	changed, err := ApplyConfig(configPath, NewConfigChange(a.Providers, searxng))
	if err != nil {
		return res, err
	}
	if changed {
		res.Changed = append(res.Changed, configRelPath)
	}
	if opts.PurgeCredentials {
		if err := PurgeKeys(env, removedProviders(previous.Providers, a.Providers)); err != nil {
			return res, err
		}
	}
	return res, nil
}

// EN: searxngSettings validates the SearXNG choice and returns the settings to write, or nil when SearXNG is not selected.
// RU: searxngSettings проверяет выбор SearXNG и возвращает записываемые настройки или nil, если SearXNG не выбран.
func searxngSettings(c SearXNGChoice) (*rconfig.SearXNGSettings, error) {
	switch c.Mode {
	case ModeManaged:
		return &rconfig.SearXNGSettings{BaseURL: rconfig.DefaultSearXNGURL}, nil
	case ModeExternal:
		s, err := ValidateInstance(c.URL, c.AllowPublic)
		if err != nil {
			return nil, err
		}
		return &s, nil
	default:
		return nil, nil //nolint:nilnil // nil means that SearXNG is not selected.
	}
}

// EN: checkDocker verifies that docker and its compose plugin are available, before anything else is done.
// RU: checkDocker проверяет, что docker и его плагин compose доступны, до любых других действий.
func checkDocker(ctx context.Context, env Env) error {
	if _, err := env.LookPath("docker"); err != nil {
		return errors.New("missing prerequisite: docker is not on the path (required by the managed searxng)")
	}
	out, err := env.Runner.Run(ctx, env.Root, "docker", "compose", "version")
	if err != nil {
		return fmt.Errorf("missing prerequisite: docker compose is not available (required by the managed searxng): %w%s", err, toolOutput(out))
	}
	return nil
}

// EN: loadAgent loads the researcher definition from the source directory.
// RU: loadAgent загружает определение researcher из каталога источника.
func loadAgent(env Env) (*agentdef.Definition, error) {
	def, err := agentdef.Load(filepath.Join(env.Source, "agents", agentName))
	if err != nil {
		return nil, fmt.Errorf("load agent definition: %w", err)
	}
	return def, nil
}

// EN: warn records a warning in the result and prints it on the error stream.
// RU: warn записывает предупреждение в результат и печатает его в поток ошибок.
func warn(env Env, res *Result, format string, args ...any) {
	text := fmt.Sprintf(format, args...)
	res.Warnings = append(res.Warnings, text)
	if env.Err != nil {
		_, _ = fmt.Fprintln(env.Err, "warning: "+text)
	}
}

// EN: storeKeys obtains and stores the key of every selected provider that has one, as the credential mode says.
// RU: storeKeys получает и сохраняет ключ каждого выбранного провайдера, у которого он есть, согласно способу получения.
func storeKeys(ctx context.Context, env Env, a Answers, res *Result) error {
	for _, e := range Catalog() {
		if e.Kind != KindProvider || e.Credential == CredentialKeyless || !slices.Contains(a.Providers, e.ID) {
			continue
		}
		mode := a.Credentials[e.ID]
		if mode == "" {
			mode = CredEnv
		}
		value := ""
		switch mode {
		case CredEnv:
			if v, ok := env.LookupEnv(secrets.EnvName(e.CredentialName)); ok {
				value = v
			}
			if strings.TrimSpace(value) == "" && e.Credential == CredentialFreeKey {
				warn(env, res, "no key for %s: set %s in the environment and run setup again", e.ID, secrets.EnvName(e.CredentialName))
			}
		case CredPrompt:
			value = a.Keys[e.ID]
			if strings.TrimSpace(value) == "" {
				warn(env, res, "no key was entered for %s", e.ID)
			}
		case CredGH:
			token, err := GitHubToken(ctx, env)
			if err != nil {
				warn(env, res, "%s: %v; the provider stays enabled without a token", e.ID, err)
			}
			value = token
		}
		if strings.TrimSpace(value) == "" {
			continue
		}
		if _, err := StoreKey(env, e, value); err != nil {
			return err
		}
	}
	return nil
}

// EN: registerClients registers the selected clients that are installed and warns about the others.
// RU: registerClients регистрирует выбранных клиентов, которые установлены, и предупреждает о остальных.
func registerClients(env Env, a Answers, opts ApplyOptions, def *agentdef.Definition, res *Result) error {
	if len(a.Clients) == 0 {
		return nil
	}
	binary := opts.Binary
	if binary == "" {
		binary = defaultBinary
	}
	entry := DefaultMCPEntry(binary)
	installed := DetectClients(env)
	for _, name := range a.Clients {
		client := agentdef.Client(name)
		if !installed[client] {
			warn(env, res, "client %s is not installed (%s is not on the path); skipped", name, name)
			continue
		}
		register := RegisterClaude
		if client == agentdef.ClientCodex {
			register = RegisterCodex
		}
		changed, err := register(env, def, entry)
		if err != nil {
			return fmt.Errorf("register %s: %w", name, err)
		}
		res.Changed = append(res.Changed, changed...)
	}
	return nil
}

// EN: removedProviders returns the catalog providers that were enabled before and are not selected now.
// RU: removedProviders возвращает провайдеров каталога, которые были включены раньше и не выбраны сейчас.
func removedProviders(previous, selected []string) []string {
	var removed []string
	known := providerEntries()
	for _, id := range previous {
		if _, ok := known[id]; ok && !slices.Contains(selected, id) {
			removed = append(removed, id)
		}
	}
	return removed
}
