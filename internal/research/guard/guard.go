// EN: Package guard is the outbound guard of the research gateway: secret scan, repository code-fragment scan, local-only
// EN: mode, provider allow-list and the audit of external provider calls.
// RU: Пакет guard - исходящий охранник шлюза исследований: поиск секретов, поиск фрагментов кода репозитория, режим
// RU: local-only, список разрешенных провайдеров и аудит вызовов внешних провайдеров.
package guard

import (
	"context"
	"errors"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
)

// EN: ErrNotImplemented marks a declaration that has no behaviour yet.
// RU: ErrNotImplemented помечает объявление, у которого еще нет поведения.
var ErrNotImplemented = errors.New("not implemented")

// EN: ErrViolation is matched by every rejection of the guard.
// RU: ErrViolation совпадает с любым отклонением охранника.
var ErrViolation = errors.New("guard violation")

// EN: Rejection reasons.
// RU: Причины отклонения.
const (
	ReasonSecretDetected = "secret-detected"
	ReasonCodeFragment   = "code-fragment"
	ReasonLocalOnly      = "local-only"
	ReasonNotAllowed     = "not-allowed"
)

// EN: Violation is a rejection of the guard; Detail is the rule id or the repository path, never the matched text.
// RU: Violation - отклонение охранника; Detail - id правила или путь в репозитории, но не найденный текст.
type Violation struct {
	Reason string
	Detail string
}

// EN: Error returns `guard: <FailureReason()>`.
// RU: Error возвращает `guard: <FailureReason()>`.
func (v *Violation) Error() string { return "" }

// EN: FailureReason returns the reason, with `:<detail>` appended when there is a detail.
// RU: FailureReason возвращает причину, с добавлением `:<detail>`, если деталь есть.
func (v *Violation) FailureReason() string { return "" }

// EN: Is reports whether target is ErrViolation.
// RU: Is сообщает, является ли target значением ErrViolation.
func (v *Violation) Is(_ error) bool { return false }

// EN: Guard applies the secret scan, the fragment scan and the provider policy to outgoing queries and fetch URLs.
// RU: Guard применяет поиск секретов, поиск фрагментов и политику провайдеров к исходящим запросам и URL загрузки.
type Guard struct{}

// EN: New builds a Guard.
// RU: New строит Guard.
func New(_ *Detector, _ *Index, _ *Policy) *Guard { return &Guard{} }

// EN: CheckQuery scans Text, Library and Version for secrets, then Text for repository code fragments.
// RU: CheckQuery ищет секреты в Text, Library и Version, затем фрагменты кода репозитория в Text.
func (g *Guard) CheckQuery(_ context.Context, _ provider.Query) error { return ErrNotImplemented }

// EN: CheckFetch applies local-only mode, then scans the URL and its percent-decoded form for secrets.
// RU: CheckFetch применяет режим local-only, затем ищет секреты в URL и в его декодированном виде.
func (g *Guard) CheckFetch(_ context.Context, _ string) error { return ErrNotImplemented }

// EN: Decorator returns the router decorator: local-only, allow-list, then CheckQuery.
// RU: Decorator возвращает декоратор маршрутизатора: local-only, список разрешенных, затем CheckQuery.
func (g *Guard) Decorator() router.Decorator {
	return func(context.Context, router.Attempt) error { return ErrNotImplemented }
}
