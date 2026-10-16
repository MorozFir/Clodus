package setup

import (
	"context"
)

// EN: StoreResult reports where a key went: Stored is true when the keychain took it; otherwise EnvVar names the variable to set.
// RU: StoreResult сообщает, куда попал ключ: Stored равен true, если его принял keychain; иначе EnvVar называет переменную.
type StoreResult struct {
	Stored bool
	EnvVar string
}

// EN: StoreKey stores value in the keychain entry clodus/<CredentialName>; when the keychain is unavailable or fails it prints
// EN: the variable name CLODUS_<NAME> and reports no error. The value never reaches a file, an output or an error text.
// RU: StoreKey сохраняет value в записи keychain clodus/<CredentialName>; если keychain недоступен или дает сбой, печатает имя
// RU: переменной CLODUS_<NAME> и не сообщает об ошибке. Значение не попадает ни в файл, ни в вывод, ни в текст ошибки.
func StoreKey(env Env, entry Entry, value string) (StoreResult, error) {
	return StoreResult{}, ErrNotImplemented
}

// EN: GitHubToken returns the output of `gh auth token` run through env.Runner; a missing gh, a failure or an empty output is an error.
// RU: GitHubToken возвращает вывод `gh auth token`, запущенного через env.Runner; отсутствие gh, сбой или пустой вывод - ошибка.
func GitHubToken(ctx context.Context, env Env) (string, error) { return "", ErrNotImplemented }

// EN: PurgeKeys deletes the keychain entries of the given provider ids; a missing entry is not an error.
// RU: PurgeKeys удаляет записи keychain указанных id провайдеров; отсутствующая запись не является ошибкой.
func PurgeKeys(env Env, ids []string) error { return ErrNotImplemented }
