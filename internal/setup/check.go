package setup

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/MorozFir/clodus/internal/agentdef"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: Component statuses and kinds of the check report.
// RU: Статусы и виды компонентов отчета проверки.
const (
	StatusOK                = "ok"
	StatusMissing           = "missing"
	StatusError             = "error"
	ComponentKindBinary     = "binary"
	ComponentKindService    = "service"
	ComponentKindCredential = "credential"
	ComponentKindClient     = "client"
	ReportVersion           = 1
)

// EN: Component is the status of one checked part.
// RU: Component - состояние одной проверяемой части.
type Component struct {
	Kind    string `json:"kind"`
	Name    string `json:"name"`
	Status  string `json:"status"`
	Message string `json:"message"`
}

// EN: Report is the result of Check; it is also the JSON document of `clodus setup --check --json`.
// RU: Report - результат Check; он же JSON-документ `clodus setup --check --json`.
type Report struct {
	Version    int         `json:"version"`
	OK         bool        `json:"ok"`
	Components []Component `json:"components"`
}

// EN: CheckOptions select the clients to check (empty means those with a registration on disk) and the binary name or path.
// RU: CheckOptions выбирают проверяемых клиентов (пусто означает клиентов с регистрацией на диске) и имя или путь бинарного файла.
type CheckOptions struct {
	Clients []string
	Binary  string
}

// EN: Check reports the status of the binary, each selected service, each credential and each client; it writes nothing and starts nothing.
// RU: Check сообщает состояние бинарного файла, каждого выбранного сервиса, каждого секрета и каждого клиента; ничего не пишет и не запускает.
func Check(ctx context.Context, env Env, opts CheckOptions) Report {
	binary := opts.Binary
	if binary == "" {
		binary = defaultBinary
	}
	report := Report{Version: ReportVersion}
	report.Components = append(report.Components, checkBinary(env, binary))
	selection, err := ReadSelection(filepath.Join(env.Root, configRelPath))
	if err != nil {
		report.Components = append(report.Components, Component{
			Kind: ComponentKindService, Name: "config", Status: StatusError, Message: "the project configuration cannot be read: " + err.Error(),
		})
	}
	if slices.Contains(selection.Providers, SearXNGID) {
		report.Components = append(report.Components, checkService(ctx, env, selection.SearXNG))
	}
	report.Components = append(report.Components, checkCredentials(env, selection.Providers)...)
	report.Components = append(report.Components, checkClients(env, opts.Clients)...)
	report.OK = true
	for _, c := range report.Components {
		if c.Status != StatusOK {
			report.OK = false
		}
	}
	return report
}

// EN: checkBinary looks the clodus binary up on the path.
// RU: checkBinary ищет бинарный файл clodus в пути.
func checkBinary(env Env, binary string) Component {
	c := Component{Kind: ComponentKindBinary, Name: defaultBinary}
	path, err := env.LookPath(binary)
	if err != nil {
		c.Status, c.Message = StatusMissing, binary+" is not on the path"
		return c
	}
	c.Status, c.Message = StatusOK, "found at "+path
	return c
}

// EN: checkService probes the configured SearXNG instance.
// RU: checkService проверяет настроенный экземпляр SearXNG.
func checkService(ctx context.Context, env Env, s rconfig.SearXNGSettings) Component {
	c := Component{Kind: ComponentKindService, Name: SearXNGID}
	if s.BaseURL == "" {
		s.BaseURL = rconfig.DefaultSearXNGURL
	}
	if env.Probe == nil {
		c.Status, c.Message = StatusError, "no health probe is configured"
		return c
	}
	h := env.Probe(ctx, s)
	c.Message = h.Message
	switch h.Status {
	case backends.StatusOK:
		c.Status = StatusOK
	case backends.StatusUnreachable:
		c.Status = StatusMissing
	default:
		c.Status = StatusError
	}
	if c.Message == "" {
		c.Message = "status " + h.Status
	}
	return c
}

// EN: checkCredentials reports the credential of every selected provider that has one, without reading its value into the report.
// RU: checkCredentials сообщает секрет каждого выбранного провайдера, у которого он есть, не помещая значение в отчет.
func checkCredentials(env Env, selected []string) []Component {
	var out []Component
	for _, e := range Catalog() {
		if e.Kind != KindProvider || e.Credential == CredentialKeyless || !slices.Contains(selected, e.ID) {
			continue
		}
		out = append(out, checkCredential(env, e))
	}
	return out
}

// EN: checkCredential resolves one credential from the environment, then from the keychain.
// RU: checkCredential получает один секрет из окружения, затем из keychain.
func checkCredential(env Env, e Entry) Component {
	c := Component{Kind: ComponentKindCredential, Name: e.CredentialName}
	envVar := secrets.EnvName(e.CredentialName)
	if v, ok := env.LookupEnv(envVar); ok && strings.TrimSpace(v) != "" {
		c.Status, c.Message = StatusOK, "set in the environment variable "+envVar
		return c
	}
	err := secrets.ErrNotFound
	if env.Keys != nil {
		_, err = env.Keys.Get(keychainService, e.CredentialName)
	}
	switch {
	case err == nil:
		c.Status, c.Message = StatusOK, "stored in the keychain"
	case e.Credential == CredentialOptionalToken && (errors.Is(err, secrets.ErrNotFound) || errors.Is(err, secrets.ErrKeychainUnavailable)):
		c.Status, c.Message = StatusOK, "no token is set; "+e.ID+" works under the lower limit (set "+envVar+" to raise it)"
	case errors.Is(err, secrets.ErrNotFound), errors.Is(err, secrets.ErrKeychainUnavailable):
		c.Status, c.Message = StatusMissing, "no key found: set "+envVar+" in the environment or store it in the keychain"
	default:
		c.Status, c.Message = StatusError, "the keychain cannot be read; set "+envVar+" in the environment"
	}
	return c
}

// EN: checkClients reports the selected clients in fixed order; with none selected it takes those with a registration on disk.
// RU: checkClients сообщает о выбранных клиентах в фиксированном порядке; если не выбран ни один, берет клиентов с регистрацией на диске.
func checkClients(env Env, selected []string) []Component {
	names := dedupeInOrder(selected, []string{clientClaude, clientCodex})
	if len(names) == 0 {
		for _, n := range []string{clientClaude, clientCodex} {
			if registrationEntry(env, agentdef.Client(n)) {
				names = append(names, n)
			}
		}
	}
	var out []Component
	for _, n := range names {
		out = append(out, checkClient(env, agentdef.Client(n)))
	}
	return out
}

// EN: checkClient reports one client: its executable on the path and its registration on disk.
// RU: checkClient сообщает об одном клиенте: его исполняемом файле в пути и регистрации на диске.
func checkClient(env Env, client agentdef.Client) Component {
	c := Component{Kind: ComponentKindClient, Name: string(client)}
	switch {
	case !DetectClients(env)[client]:
		c.Status, c.Message = StatusMissing, string(client)+" is not on the path"
	case !registrationEntry(env, client):
		c.Status, c.Message = StatusMissing, "the clodus server is not registered in "+string(client)
	case !agentFormExists(env, client):
		c.Status, c.Message = StatusMissing, "the researcher form of "+string(client)+" is not installed"
	default:
		c.Status, c.Message = StatusOK, "registered with the researcher form"
	}
	return c
}

// EN: registrationEntry reports whether the client config on disk holds the clodus server entry.
// RU: registrationEntry сообщает, содержит ли конфигурация клиента на диске запись сервера clodus.
func registrationEntry(env Env, client agentdef.Client) bool {
	switch client {
	case agentdef.ClientClaude:
		data, err := readBounded(filepath.Join(env.Root, ".mcp.json"))
		if err != nil {
			return false
		}
		var doc struct {
			Servers map[string]json.RawMessage `json:"mcpServers"`
		}
		if json.Unmarshal(data, &doc) != nil {
			return false
		}
		_, ok := doc.Servers["clodus"]
		return ok
	case agentdef.ClientCodex:
		path, err := CodexConfigPath(env)
		if err != nil {
			return false
		}
		data, err := readBounded(path)
		if err != nil {
			return false
		}
		for _, line := range strings.Split(string(data), "\n") {
			if strings.TrimSpace(line) == "[mcp_servers.clodus]" {
				return true
			}
		}
	}
	return false
}

// EN: agentFormExists reports whether the rendered researcher form of the client is on disk.
// RU: agentFormExists сообщает, есть ли на диске отображенная форма researcher клиента.
func agentFormExists(env Env, client agentdef.Client) bool {
	rel := filepath.Join(".claude", "agents", agentName+".md")
	if client == agentdef.ClientCodex {
		rel = filepath.Join(".codex", agentName, "SKILL.md")
	}
	info, err := os.Stat(filepath.Join(env.Root, rel))
	return err == nil && info.Mode().IsRegular()
}

// EN: String renders the report as lines for a terminal.
// RU: String отображает отчет строками для терминала.
func (r Report) String() string {
	var b strings.Builder
	for _, c := range r.Components {
		fmt.Fprintf(&b, "%-8s %-10s %-24s %s\n", c.Status, c.Kind, c.Name, c.Message)
	}
	return b.String()
}
