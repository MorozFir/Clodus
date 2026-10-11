package tools

import "context"

// EN: FetchGuard checks a URL before it is fetched; a returned error rejects the fetch. An error that implements
// EN: `FailureReason() string` is reported to the client as `fetch rejected: <reason>`.
// RU: FetchGuard проверяет URL перед загрузкой; возвращенная ошибка отклоняет загрузку. Ошибка с методом
// RU: `FailureReason() string` сообщается клиенту как `fetch rejected: <reason>`.
type FetchGuard interface {
	CheckFetch(ctx context.Context, rawURL string) error
}

// EN: WithFetchGuard sets the guard that checks every URL before the fetcher is called.
// RU: WithFetchGuard задает охранника, который проверяет каждый URL до вызова загрузчика.
func WithFetchGuard(g FetchGuard) Option {
	return func(s *Service) { s.fetchGuard = g }
}
