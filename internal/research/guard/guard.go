// EN: Package guard is the outbound guard of the research gateway: secret scan, repository code-fragment scan, local-only
// EN: mode, provider allow-list and the audit of external provider calls.
// RU: Пакет guard - исходящий охранник шлюза исследований: поиск секретов, поиск фрагментов кода репозитория, режим
// RU: local-only, список разрешенных провайдеров и аудит вызовов внешних провайдеров.
package guard

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"sync"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
)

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
	// EN: ReasonUnavailable marks a query that could not be checked because the fragment index could not be built.
	// RU: ReasonUnavailable помечает запрос, который не удалось проверить, потому что индекс фрагментов не построен.
	ReasonUnavailable = "guard-unavailable"
)

// EN: Violation is a rejection of the guard; Detail is the rule id or the repository path, never the matched text.
// RU: Violation - отклонение охранника; Detail - id правила или путь в репозитории, но не найденный текст.
type Violation struct {
	Reason string
	Detail string
}

// EN: Error returns `guard: <FailureReason()>`.
// RU: Error возвращает `guard: <FailureReason()>`.
func (v *Violation) Error() string { return "guard: " + v.FailureReason() }

// EN: FailureReason returns the reason, with `:<detail>` appended when there is a detail. Every control rune (C0 except
// EN: newline and tab, DEL, C1) is replaced with U+FFFD, one replacement per rune, so a tracked file name cannot inject
// EN: terminal sequences into logs or answers.
// RU: FailureReason возвращает причину, с добавлением `:<detail>`, если деталь есть. Каждый управляющий символ (C0, кроме
// RU: перевода строки и табуляции, DEL, C1) заменяется на U+FFFD, по одной замене на символ, поэтому имя отслеживаемого
// RU: файла не может внедрить терминальные последовательности в журналы или ответы.
func (v *Violation) FailureReason() string {
	reason := v.Reason
	if v.Detail != "" {
		reason += ":" + v.Detail
	}
	return strings.Map(neutraliseControl, reason)
}

// EN: neutraliseControl maps a control rune to U+FFFD and leaves every other rune unchanged.
// RU: neutraliseControl превращает управляющий символ в U+FFFD и оставляет остальные символы без изменений.
func neutraliseControl(r rune) rune {
	if r < 0x20 && r != '\n' && r != '\t' || r == 0x7f || r >= 0x80 && r <= 0x9f {
		return '\uFFFD'
	}
	return r
}

// EN: Is reports whether target is ErrViolation.
// RU: Is сообщает, является ли target значением ErrViolation.
func (v *Violation) Is(target error) bool { return target == ErrViolation }

// EN: Guard applies the secret scan, the fragment scan and the provider policy to outgoing queries and fetch URLs.
// RU: Guard применяет поиск секретов, поиск фрагментов и политику провайдеров к исходящим запросам и URL загрузки.
type Guard struct {
	detector *Detector
	index    *Index
	policy   *Policy
	logger   *slog.Logger
	warnOnce sync.Once
}

// EN: Option changes how a Guard is built.
// RU: Option изменяет способ построения Guard.
type Option func(*Guard)

// EN: WithLogger sets the logger that receives the cause when the fragment index cannot be built.
// RU: WithLogger задает логгер, получающий причину, когда индекс фрагментов не удалось построить.
func WithLogger(l *slog.Logger) Option {
	return func(g *Guard) { g.logger = l }
}

// EN: New builds a Guard.
// RU: New строит Guard.
func New(d *Detector, idx *Index, p *Policy, opts ...Option) *Guard {
	g := &Guard{detector: d, index: idx, policy: p}
	for _, opt := range opts {
		opt(g)
	}
	return g
}

// EN: CheckQuery scans Text, Library and Version for secrets in the four spellings of CheckFetch (raw, percent-decoded,
// EN: and both with '+' read as a space), then the same three fields for repository code fragments; empty fields are skipped.
// RU: CheckQuery ищет секреты в Text, Library и Version в четырёх видах CheckFetch (исходном, декодированном и обоих же с
// RU: '+' как пробелом), затем в тех же трёх полях фрагменты кода репозитория; пустые поля пропускаются.
func (g *Guard) CheckQuery(ctx context.Context, q provider.Query) error {
	fields := []string{q.Text, q.Library, q.Version}
	for _, field := range fields {
		if v := g.scanSecret(field); v != nil {
			return v
		}
	}
	for _, field := range fields {
		if field == "" {
			continue
		}
		path, found, err := g.index.Find(ctx, field)
		if err != nil {
			if ctxErr := ctx.Err(); ctxErr != nil {
				return fmt.Errorf("scan query for repository code: %w", err)
			}
			// EN: The check stays closed: the cause goes to the log, the answer carries only the reason.
			// RU: Проверка остается закрытой: причина идет в журнал, ответ содержит только причину.
			if g.logger != nil {
				g.logger.ErrorContext(ctx, "research guard: fragment index unavailable", "error", err)
			}
			return &Violation{Reason: ReasonUnavailable}
		}
		if found {
			return &Violation{Reason: ReasonCodeFragment, Detail: path}
		}
	}
	if g.logger != nil && g.index.NoRepository() {
		// EN: Without a repository the fragment scan does nothing; this is said once, not per query.
		// RU: Без репозитория поиск фрагментов ничего не делает; об этом сообщается один раз, а не на каждый запрос.
		g.warnOnce.Do(func() {
			g.logger.WarnContext(ctx, "research guard: no git repository found, the code-fragment scan is inactive")
		})
	}
	return nil
}

// EN: CheckFetch applies local-only mode, then scans the URL for secrets in four forms: raw, percent-decoded,
// EN: and both again with '+' read as a space (decoded before percent-decoding, so %2B stays '+').
// RU: CheckFetch применяет режим local-only, затем ищет секреты в URL в четырёх видах: исходном, декодированном
// RU: и обоих же с '+' как пробелом (замена до декодирования, поэтому %2B остаётся '+').
func (g *Guard) CheckFetch(_ context.Context, rawURL string) error {
	if g.policy.LocalOnly() {
		return &Violation{Reason: ReasonLocalOnly}
	}
	if v := g.scanSecret(rawURL); v != nil {
		return v
	}
	return nil
}

// EN: scanSecret scans s for secrets in four spellings (raw, percent-decoded, and both with '+' read as a space) and
// EN: returns the violation of the first match or nil; it is shared by CheckQuery and CheckFetch.
// RU: scanSecret ищет секреты в s в четырёх видах (исходном, декодированном и обоих же с '+' как пробелом) и возвращает
// RU: нарушение первого совпадения или nil; используется и в CheckQuery, и в CheckFetch.
func (g *Guard) scanSecret(s string) *Violation {
	spaced := strings.ReplaceAll(s, "+", " ")
	for _, form := range []string{s, unescapeLenient(s), spaced, unescapeLenient(spaced)} {
		if id, found := g.detector.Scan(form); found {
			return &Violation{Reason: ReasonSecretDetected, Detail: id}
		}
	}
	return nil
}

// EN: unescapeLenient decodes every valid %XX escape and leaves malformed ones as they are.
// RU: unescapeLenient декодирует каждую корректную последовательность %XX и оставляет неверные как есть.
func unescapeLenient(s string) string {
	var b strings.Builder
	for i := 0; i < len(s); i++ {
		if s[i] == '%' && i+2 < len(s) && isHex(s[i+1]) && isHex(s[i+2]) {
			hi, lo := unhex(s[i+1]), unhex(s[i+2])
			b.WriteByte(hi<<4 | lo)
			i += 2
			continue
		}
		b.WriteByte(s[i])
	}
	return b.String()
}

// EN: isHex reports whether c is a hexadecimal digit.
// RU: isHex сообщает, является ли c шестнадцатеричной цифрой.
func isHex(c byte) bool {
	return '0' <= c && c <= '9' || 'a' <= c && c <= 'f' || 'A' <= c && c <= 'F'
}

// EN: unhex returns the value of a hexadecimal digit.
// RU: unhex возвращает значение шестнадцатеричной цифры.
func unhex(c byte) byte {
	switch {
	case c <= '9':
		return c - '0'
	case c >= 'a':
		return c - 'a' + 10
	default:
		return c - 'A' + 10
	}
}

// EN: Decorator returns the router decorator: local-only, allow-list, then CheckQuery.
// RU: Decorator возвращает декоратор маршрутизатора: local-only, список разрешенных, затем CheckQuery.
func (g *Guard) Decorator() router.Decorator {
	return func(ctx context.Context, a router.Attempt) error {
		if err := g.policy.Allow(ctx, a.Provider); err != nil {
			return err
		}
		return g.CheckQuery(ctx, a.Query)
	}
}
