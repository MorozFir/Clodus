package guard_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	appconfig "github.com/MorozFir/clodus/internal/config"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: moduleEnv holds what the module graph needs from the application: the configuration, the research settings, the audit log.
// RU: moduleEnv хранит то, что графу модуля нужно от приложения: конфигурацию, настройки исследований, журнал аудита.
type moduleEnv struct {
	cfg      *appconfig.Config
	settings rconfig.Settings
	logger   *audit.Logger
	auditDir string
	fake     *testutil.Fake
}

// EN: newModuleEnv writes the security section, chdirs into a repository that tracks the ledger source and prepares the settings.
// RU: newModuleEnv записывает секцию security, переходит в репозиторий с отслеживаемым ledger-файлом и готовит настройки.
func newModuleEnv(t *testing.T, yaml string, edit func(*rconfig.Settings)) *moduleEnv {
	t.Helper()
	t.Chdir(initRepo(t, map[string]string{"store.go": ledgerSource}, ""))
	settings := testutil.Settings("a")
	settings.Guard = rconfig.GuardSettings{MaxCodeFragment: 40}
	if edit != nil {
		edit(&settings)
	}
	logger, dir := testutil.OpenAudit(t)
	return &moduleEnv{cfg: loadConfig(t, yaml), settings: settings, logger: logger, auditDir: dir, fake: testutil.NewFake("a", provider.ClassWeb)}
}

func (e *moduleEnv) options(extra ...fx.Option) []fx.Option {
	return append([]fx.Option{
		fx.NopLogger,
		fx.Supply(e.cfg, e.settings, e.logger),
		fx.Provide(func() provider.CredentialResolver { return &testutil.Resolver{} }),
		provider.Module,
		router.Module,
		guard.Module,
		provider.AsProvider(func() *testutil.Fake { return e.fake }),
	}, extra...)
}

func TestModule_GraphValidates(t *testing.T) {
	env := newModuleEnv(t, "", nil)

	err := fx.ValidateApp(env.options(fx.Invoke(func(*guard.Guard, guard.Settings, tools.FetchGuard, *guard.Detector, *guard.Index) {}))...)

	assert.NoError(t, err)
}

func TestModule_DecoratorAndObserverRegistered(t *testing.T) {
	env := newModuleEnv(t, "", nil)
	var r *router.Router
	app := fx.New(env.options(fx.Populate(&r))...)
	require.NoError(t, app.Err())

	_, secretErr := r.Route(t.Context(), webQuery("why does "+fixtureGitHub+" fail"))
	_, fragmentErr := r.Route(t.Context(), webQuery("explain "+frag(ledgerSource, 10, 60)))
	res, cleanErr := r.Route(t.Context(), webQuery("clean question"))

	assert.Equal(t, []router.Failure{{Provider: "a", Reason: "secret-detected:" + ruleGitHub}}, reasonsOf(t, secretErr),
		"the decorator is registered with the router")
	assert.Equal(t, []router.Failure{{Provider: "a", Reason: "code-fragment:store.go"}}, reasonsOf(t, fragmentErr),
		"the fragment length comes from research.guard.max_code_fragment and the index reads the repository of the working directory")
	require.NoError(t, cleanErr)
	assert.Equal(t, "a", res.ServedBy)
	assert.Equal(t, 1, env.fake.Calls(), "only the clean query reached the provider")
	lines := readAuditLines(t, env.auditDir)
	require.Len(t, lines, 1, "the observer is registered: one line for the one external call")
	assert.Equal(t, "a", lines[0].Provider)
	assert.Equal(t, "research_web_search", lines[0].Tool)
	assert.Equal(t, "ok", lines[0].Status)
}

func TestModule_FetchGuardProvided(t *testing.T) {
	env := newModuleEnv(t, "", nil)
	var fg tools.FetchGuard
	app := fx.New(env.options(fx.Populate(&fg))...)
	require.NoError(t, app.Err())
	require.NotNil(t, fg)

	secretErr := fg.CheckFetch(t.Context(), "https://api.example.test/?token="+fixtureGitHub)
	cleanErr := fg.CheckFetch(t.Context(), "https://example.test/docs")

	requireViolation(t, secretErr, guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
	assert.NoError(t, cleanErr)
}

func TestModule_SecuritySettingsApplied(t *testing.T) {
	env := newModuleEnv(t, "security:\n  local_only: true\n", nil)
	var r *router.Router
	var fg tools.FetchGuard
	app := fx.New(env.options(fx.Populate(&r, &fg))...)
	require.NoError(t, app.Err())

	_, routeErr := r.Route(t.Context(), webQuery("clean question"))
	fetchErr := fg.CheckFetch(t.Context(), "https://example.test/docs")

	assert.Equal(t, []router.Failure{{Provider: "a", Reason: "local-only"}}, reasonsOf(t, routeErr))
	requireViolation(t, fetchErr, guard.ReasonLocalOnly, "local-only")
	assert.Equal(t, 0, env.fake.Calls())
}

func TestModule_AllowlistSettingApplied(t *testing.T) {
	env := newModuleEnv(t, "security:\n  provider_allowlist: [other]\n", nil)
	var r *router.Router
	app := fx.New(env.options(fx.Populate(&r))...)
	require.NoError(t, app.Err())

	_, err := r.Route(t.Context(), webQuery("clean question"))

	assert.Equal(t, []router.Failure{{Provider: "a", Reason: "not-allowed"}}, reasonsOf(t, err))
}

func TestModule_UnknownSecurityKeyFailsBuild(t *testing.T) {
	env := newModuleEnv(t, "security:\n  bogus: true\n", nil)
	var g *guard.Guard

	app := fx.New(env.options(fx.Populate(&g))...)

	require.ErrorIs(t, app.Err(), appconfig.ErrUnknownKey)
	assert.Contains(t, app.Err().Error(), "security.bogus")
}

func TestModule_SecretAllowlistFromSettings(t *testing.T) {
	env := newModuleEnv(t, "", func(s *rconfig.Settings) { s.Guard.SecretAllowlist = []string{"[0-9a-f]{40}"} })
	var g *guard.Guard
	app := fx.New(env.options(fx.Populate(&g))...)
	require.NoError(t, app.Err())

	hashErr := g.CheckQuery(t.Context(), webQuery("build prints "+fixtureHashAssignment))
	tokenErr := g.CheckQuery(t.Context(), webQuery("build prints "+fixtureHashAssignment+" and "+fixtureGitHub))

	assert.NoError(t, hashErr, "the allow-listed pattern from research.guard.secret_allowlist suppresses the match")
	requireViolation(t, tokenErr, guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
}
