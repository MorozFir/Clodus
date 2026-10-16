package guard

import (
	"context"
	"fmt"
	"log/slog"
	"slices"
	"strings"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: settingsAuditTool and settingsAuditStatus identify the audit entry of non-default guard settings.
// RU: settingsAuditTool и settingsAuditStatus обозначают запись аудита настроек охранника, отличных от настроек по умолчанию.
const (
	settingsAuditTool   = "research_guard_settings"
	settingsAuditStatus = "non-default"
)

// EN: announceSettings registers a start hook that reports guard settings which weaken or change the guard: one warn
// EN: entry in the log and one audit entry. Default settings give neither.
// RU: announceSettings регистрирует хук запуска, сообщающий о настройках, ослабляющих или меняющих охранника: одна запись
// RU: warn в журнале и одна запись аудита. Настройки по умолчанию не дают ни той, ни другой.
func announceSettings(lc fx.Lifecycle, research rconfig.Settings, security Settings, auditLog *audit.Logger, logger *slog.Logger) {
	changed := nonDefaultSettings(research, security)
	if len(changed) == 0 {
		return
	}
	lc.Append(fx.Hook(fx.StartHook(func(ctx context.Context) error {
		if logger != nil {
			logger.WarnContext(ctx, "research guard: non-default settings in effect", "settings", strings.Join(changed, ","))
		}
		err := auditLog.Write(ctx, audit.Event{
			Tool:     settingsAuditTool,
			ArgsHash: audit.HashArgs([]byte(settingsFingerprint(research, security))),
			Status:   settingsAuditStatus,
		})
		if err != nil {
			return fmt.Errorf("write audit entry of guard settings: %w", err)
		}
		return nil
	})))
}

// EN: nonDefaultSettings returns the names of the guard settings that differ from the defaults.
// RU: nonDefaultSettings возвращает имена настроек охранника, отличающихся от значений по умолчанию.
func nonDefaultSettings(r rconfig.Settings, s Settings) []string {
	var changed []string
	if len(r.Guard.SecretAllowlist) > 0 {
		changed = append(changed, "research.guard.secret_allowlist")
	}
	if r.Guard.MaxCodeFragment != rconfig.DefaultMaxCodeFragment {
		changed = append(changed, "research.guard.max_code_fragment")
	}
	if s.LocalOnly {
		changed = append(changed, "security.local_only")
	}
	if len(s.ProviderAllowlist) > 0 {
		changed = append(changed, "security.provider_allowlist")
	}
	if s.LocalProviders != nil {
		changed = append(changed, "security.local_providers")
	}
	return changed
}

// EN: settingsFingerprint is the text that the audit hash covers: every guard setting, in a fixed order.
// RU: settingsFingerprint - текст, который охватывает хеш аудита: все настройки охранника в фиксированном порядке.
func settingsFingerprint(r rconfig.Settings, s Settings) string {
	return fmt.Sprintf("%d\x00%q\x00%t\x00%q\x00%q\x00%t",
		r.Guard.MaxCodeFragment, slices.Clone(r.Guard.SecretAllowlist), s.LocalOnly, s.ProviderAllowlist, s.LocalProviders, s.LocalProviders != nil)
}
