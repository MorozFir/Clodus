package setup

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch/backends"
	"github.com/MorozFir/clodus/internal/secrets"
)

const hCheckConfig = `research:
  providers: [arxiv, deepwiki, context7, github-search, searxng]
  searxng:
    base_url: http://127.0.0.1:19999
`

// EN: hHealthyFixture is a completed setup: configuration, both client registrations, keys and a healthy service.
// RU: hHealthyFixture - завершенная установка: конфигурация, обе регистрации клиентов, ключи и здоровый сервис.
func hHealthyFixture(t *testing.T) *hFixture {
	t.Helper()
	f := hNewFixture(t)
	hWriteConfig(t, f, hCheckConfig)
	hRegisterClaudeByHand(t, f)
	hRegisterCodexByHand(t, f)
	f.EnvVars["CLODUS_CONTEXT7_API_KEY"] = "ctx7-check-secret-4455"
	return f
}

// EN: hSummary reduces a report to kind/name/status triples.
// RU: hSummary сводит отчет к тройкам вид/имя/статус.
func hSummary(r Report) []string {
	var out []string
	for _, c := range r.Components {
		out = append(out, c.Kind+"/"+c.Name+"/"+c.Status)
	}
	return out
}

func hComponent(t *testing.T, r Report, kind, name string) Component {
	t.Helper()
	for _, c := range r.Components {
		if c.Kind == kind && c.Name == name {
			return c
		}
	}
	require.Failf(t, "component not found", "%s/%s in %v", kind, name, hSummary(r))
	return Component{}
}

func hCheckBoth() CheckOptions { return CheckOptions{Clients: []string{"claude", "codex"}} }

func TestCheck_ReportsEveryComponentKind(t *testing.T) {
	f := hHealthyFixture(t)

	report := Check(context.Background(), f.Env(), hCheckBoth())

	assert.Equal(t, 1, report.Version)
	assert.True(t, report.OK)
	assert.Equal(t, []string{
		"binary/clodus/ok",
		"service/searxng/ok",
		"credential/context7-api-key/ok",
		"credential/github-token/ok",
		"client/claude/ok",
		"client/codex/ok",
	}, hSummary(report))
	calls := f.Probe.Calls()
	require.Len(t, calls, 1)
	assert.Equal(t, "http://127.0.0.1:19999", calls[0].BaseURL, "the service is probed at the configured address")
}

func TestCheck_JSONSchemaAndFixedOrder(t *testing.T) {
	f := hHealthyFixture(t)
	opts := CheckOptions{Clients: []string{"codex", "claude"}}

	report := Check(context.Background(), f.Env(), opts)

	data, err := json.Marshal(report)
	require.NoError(t, err)
	var doc map[string]any
	require.NoError(t, json.Unmarshal(data, &doc))
	assert.Len(t, doc, 3)
	assert.EqualValues(t, 1, doc["version"])
	assert.Equal(t, true, doc["ok"])
	components, ok := doc["components"].([]any)
	require.True(t, ok)
	require.NotEmpty(t, components)
	rank := map[string]int{"binary": 0, "service": 1, "credential": 2, "client": 3}
	last := -1
	for _, raw := range components {
		c := raw.(map[string]any)
		assert.Len(t, c, 4, "kind, name, status, message")
		kind, _ := c["kind"].(string)
		require.Contains(t, rank, kind)
		assert.GreaterOrEqual(t, rank[kind], last, "binary, services, credentials, clients")
		last = rank[kind]
		assert.Contains(t, []string{"ok", "missing", "error"}, c["status"])
		assert.IsType(t, "", c["name"])
		assert.IsType(t, "", c["message"])
	}
	assert.Equal(t, []string{"client/claude/ok", "client/codex/ok"}, hSummary(report)[len(components)-2:], "clients keep a fixed order")
}

func TestCheck_MissingCredentialClientAndServiceStatuses(t *testing.T) {
	f := hNewFixture(t)
	hWriteConfig(t, f, "research:\n  providers: [context7, searxng]\n")
	hRegisterCodexByHand(t, f)
	f.Path.Remove("codex")
	f.Path.Remove("clodus")
	f.Probe.Health = backends.Health{Status: backends.StatusUnreachable, Message: "searxng is unreachable: connection refused"}

	report := Check(context.Background(), f.Env(), hCheckBoth())

	assert.False(t, report.OK)
	assert.Equal(t, []string{
		"binary/clodus/missing",
		"service/searxng/missing",
		"credential/context7-api-key/missing",
		"client/claude/missing",
		"client/codex/missing",
	}, hSummary(report))
	for _, c := range report.Components {
		assert.NotEmpty(t, c.Message, "%s/%s explains its status", c.Kind, c.Name)
	}
	assert.Contains(t, hComponent(t, report, "service", "searxng").Message, "connection refused")
}

func TestCheck_ErrorStatusOnUnhealthyService(t *testing.T) {
	tests := []struct {
		name   string
		health backends.Health
	}{
		{"misconfigured instance", backends.Health{Status: backends.StatusMisconfigured, Message: "searxng does not return json"}},
		{"failing instance", backends.Health{Status: backends.StatusError, Message: "searxng answered http status 500"}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hHealthyFixture(t)
			f.Probe.Health = tc.health

			report := Check(context.Background(), f.Env(), hCheckBoth())

			assert.False(t, report.OK)
			svc := hComponent(t, report, "service", "searxng")
			assert.Equal(t, "error", svc.Status)
			assert.Contains(t, svc.Message, tc.health.Message)
		})
	}
}

func TestCheck_CredentialResolvesFromEnvironmentOrKeychain(t *testing.T) {
	t.Run("keychain only", func(t *testing.T) {
		f := hHealthyFixture(t)
		delete(f.EnvVars, "CLODUS_CONTEXT7_API_KEY")
		f.Keys.Put("clodus", "context7-api-key", "ctx7-in-keychain")

		report := Check(context.Background(), f.Env(), hCheckBoth())

		assert.Equal(t, "ok", hComponent(t, report, "credential", "context7-api-key").Status)
	})
	t.Run("keychain unavailable and no variable", func(t *testing.T) {
		f := hHealthyFixture(t)
		delete(f.EnvVars, "CLODUS_CONTEXT7_API_KEY")
		f.Keys.GetErr = secrets.ErrKeychainUnavailable

		report := Check(context.Background(), f.Env(), hCheckBoth())

		c := hComponent(t, report, "credential", "context7-api-key")
		assert.Equal(t, "missing", c.Status)
		assert.Contains(t, c.Message, "CLODUS_CONTEXT7_API_KEY", "the message names the variable to set")
	})
}

func TestCheck_OptionalGitHubTokenIsOkAndSaysWhenNoTokenIsSet(t *testing.T) {
	f := hHealthyFixture(t)

	report := Check(context.Background(), f.Env(), hCheckBoth())
	without := hComponent(t, report, "credential", "github-token")
	f.EnvVars["CLODUS_GITHUB_TOKEN"] = "ghp_check_token_0001"
	with := hComponent(t, Check(context.Background(), f.Env(), hCheckBoth()), "credential", "github-token")

	assert.Equal(t, "ok", without.Status)
	assert.Contains(t, strings.ToLower(without.Message), "no token")
	assert.Equal(t, "ok", with.Status)
	assert.NotContains(t, strings.ToLower(with.Message), "no token")
}

func TestCheck_ClientsDefaultToThoseRegisteredOnDisk(t *testing.T) {
	f := hNewFixture(t)
	hWriteConfig(t, f, "research:\n  providers: [arxiv]\n")
	hRegisterClaudeByHand(t, f)

	report := Check(context.Background(), f.Env(), CheckOptions{})

	assert.Equal(t, []string{"binary/clodus/ok", "client/claude/ok"}, hSummary(report))
	assert.True(t, report.OK)
}

func TestCheck_NeverPrintsCredentialValue(t *testing.T) {
	f := hHealthyFixture(t)
	f.Keys.Put("clodus", "github-token", "ghp_keychain_check_value_77")
	f.EnvVars["CLODUS_GITHUB_TOKEN"] = "ghp_env_check_value_88"

	report := Check(context.Background(), f.Env(), hCheckBoth())

	data, err := json.Marshal(report)
	require.NoError(t, err)
	require.NotEmpty(t, report.Components)
	for _, secret := range []string{"ctx7-check-secret-4455", "ghp_keychain_check_value_77", "ghp_env_check_value_88"} {
		assert.NotContains(t, string(data), secret)
		assert.NotContains(t, f.Output(), secret)
	}
}

func TestCheck_WritesNothingAndStartsNothing(t *testing.T) {
	f := hHealthyFixture(t)
	hAgeFiles(t, f.Dirs()...)
	before := hSnapshot(t, f.Dirs()...)

	report := Check(context.Background(), f.Env(), hCheckBoth())

	require.NotEmpty(t, report.Components)
	assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
	assert.Empty(t, f.Runner.Calls(), "no program is started")
	assert.Empty(t, f.Keys.Sets())
	assert.Empty(t, f.Keys.Deletes())
}
