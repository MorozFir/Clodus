package setup

import (
	"context"
)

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
	return Result{}, ErrNotImplemented
}
