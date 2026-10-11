package guard

import (
	"fmt"
	"regexp"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/audit"
	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/tools"
)

// EN: NewDetectorFromSettings builds the detector over the default rules and the allow-list of the settings.
// RU: NewDetectorFromSettings строит детектор по правилам по умолчанию и списку разрешенных из настроек.
func NewDetectorFromSettings(s rconfig.Settings) (*Detector, error) {
	allow := make([]*regexp.Regexp, 0, len(s.Guard.SecretAllowlist))
	for i, pattern := range s.Guard.SecretAllowlist {
		compiled, err := regexp.Compile(pattern)
		if err != nil {
			return nil, fmt.Errorf("research.guard.secret_allowlist[%d] is not a valid regular expression", i)
		}
		allow = append(allow, compiled)
	}
	return NewDetector(DefaultRules(), allow), nil
}

// EN: Module is the fx module of the outbound guard: it provides the settings, the detector, the fragment index over the
// EN: files tracked in the working directory, the policy and the guard, registers the decorator and the audit observer
// EN: with the router and provides the guard as the fetch guard of the tools.
// RU: Module - fx-модуль исходящего охранника: поставляет настройки, детектор, индекс фрагментов по файлам, отслеживаемым
// RU: в рабочем каталоге, политику и охранника, регистрирует декоратор и наблюдателя аудита в маршрутизаторе и
// RU: поставляет охранника как охранника загрузки инструментов.
var Module = fx.Module("research-guard",
	fx.Provide(
		LoadSettings,
		NewDetectorFromSettings,
		func(s rconfig.Settings) *Index {
			return NewIndex(GitSource{Dir: "."}, s.Guard.MaxCodeFragment)
		},
		func(s Settings, reg *provider.Registry) *Policy {
			return NewPolicy(s, NewRegistryEndpoints(reg))
		},
		New,
		func(g *Guard) tools.FetchGuard { return g },
	),
	router.AsDecorator(func(g *Guard) router.Decorator { return g.Decorator() }),
	router.AsObserver(func(l *audit.Logger, p *Policy) router.Observer { return NewAuditObserver(l, p) }),
)
