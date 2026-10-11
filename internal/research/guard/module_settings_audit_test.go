package guard_test

import (
	"bytes"
	"log/slog"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"go.uber.org/fx"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

const allowlistMarker = "EXAMPLE_ALLOWED_MARKER_[0-9]+"

// EN: startedGuard starts the guard module and returns what it wrote to the log and to the audit log during startup.
// RU: startedGuard запускает модуль охранника и возвращает то, что он записал в журнал и в журнал аудита при запуске.
func startedGuard(t *testing.T, yaml string, edit func(*rconfig.Settings)) (logs string, text string, lines []auditLine) {
	t.Helper()
	env := newModuleEnv(t, yaml, func(s *rconfig.Settings) {
		s.Guard.MaxCodeFragment = 80
		if edit != nil {
			edit(s)
		}
	})
	var buf bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&buf, &slog.HandlerOptions{Level: slog.LevelDebug}))
	app := fx.New(env.options(fx.Supply(logger), fx.Invoke(func(*guard.Guard) {}))...)
	require.NoError(t, app.Err())
	require.NoError(t, app.Start(t.Context()))
	t.Cleanup(func() { _ = app.Stop(t.Context()) })
	return buf.String(), testutil.ReadAuditText(t, env.auditDir), readAuditLines(t, env.auditDir)
}

// EN: With the default guard and security settings the module neither warns nor writes an audit entry at startup.
// RU: При настройках охранника и безопасности по умолчанию модуль при запуске не предупреждает и не пишет запись аудита.
func TestModule_DefaultSettingsStartSilently(t *testing.T) {
	logs, _, lines := startedGuard(t, "", nil)

	assert.NotContains(t, logs, "level=WARN", "default settings give no warning")
	assert.Empty(t, lines, "default settings give no audit entry")
}

// EN: Settings that weaken or change the guard are announced by one warn entry and one audit entry at startup.
// RU: Настройки, ослабляющие или меняющие охранника, объявляются одной записью warn и одной записью аудита при запуске.
func TestModule_NonDefaultSettingsWarnAndAuditAtStartup(t *testing.T) {
	cases := []struct {
		name string
		yaml string
		edit func(*rconfig.Settings)
	}{
		{"secret allow-list", "", func(s *rconfig.Settings) { s.Guard.SecretAllowlist = []string{allowlistMarker} }},
		{"fragment length", "", func(s *rconfig.Settings) { s.Guard.MaxCodeFragment = 150 }},
		{"local-only mode", "security:\n  local_only: true\n", nil},
		{"provider allow-list", "security:\n  provider_allowlist: [a]\n", nil},
		{"local providers", "security:\n  local_providers: [a]\n", nil},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			logs, text, lines := startedGuard(t, tc.yaml, tc.edit)

			assert.Contains(t, logs, "level=WARN", "a non-default guard setting is warned about")
			require.Len(t, lines, 1, "exactly one audit entry")
			assert.Equal(t, "research_guard_settings", lines[0].Tool)
			assert.Equal(t, "non-default", lines[0].Status)
			assert.Regexp(t, "^[0-9a-f]{64}$", lines[0].ArgsHash)
			assert.NotEmpty(t, lines[0].TS)
			assert.NotContains(t, text, "EXAMPLE_ALLOWED_MARKER", "the audit entry holds no pattern text")
		})
	}
}

// EN: The hash of the audit entry covers the settings: different settings give different hashes, equal settings equal ones.
// RU: Хеш записи аудита охватывает настройки: разные настройки дают разные хеши, равные - равные.
func TestModule_SettingsAuditHashCoversSettings(t *testing.T) {
	_, _, first := startedGuard(t, "", func(s *rconfig.Settings) { s.Guard.SecretAllowlist = []string{allowlistMarker} })
	_, _, same := startedGuard(t, "", func(s *rconfig.Settings) { s.Guard.SecretAllowlist = []string{allowlistMarker} })
	_, _, other := startedGuard(t, "", func(s *rconfig.Settings) { s.Guard.SecretAllowlist = []string{"OTHER_ALLOWED_[0-9]+"} })
	_, _, length := startedGuard(t, "", func(s *rconfig.Settings) { s.Guard.MaxCodeFragment = 150 })

	require.Len(t, first, 1)
	require.Len(t, same, 1)
	require.Len(t, other, 1)
	require.Len(t, length, 1)
	assert.Equal(t, first[0].ArgsHash, same[0].ArgsHash)
	assert.NotEqual(t, first[0].ArgsHash, other[0].ArgsHash)
	assert.NotEqual(t, first[0].ArgsHash, length[0].ArgsHash)
}
