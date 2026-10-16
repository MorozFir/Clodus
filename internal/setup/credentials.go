package setup

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: keychainService is the service name of every keychain entry that setup writes.
// RU: keychainService - имя сервиса каждой записи keychain, которую пишет setup.
const keychainService = "clodus"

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
	if entry.CredentialName == "" {
		return StoreResult{}, fmt.Errorf("store key of %s: the provider has no credential", entry.ID)
	}
	if strings.TrimSpace(value) == "" {
		return StoreResult{}, fmt.Errorf("store key of %s: the key is empty", entry.ID)
	}
	envVar := secrets.EnvName(entry.CredentialName)
	if env.Keys == nil {
		return noKeychain(env, envVar), nil
	}
	// EN: the keychain error is dropped on purpose: a refusing keychain may echo the value in its message.
	// RU: ошибка keychain отбрасывается намеренно: отказывающий keychain может повторить значение в сообщении.
	if err := env.Keys.Set(keychainService, entry.CredentialName, value); err != nil {
		return noKeychain(env, envVar), nil //nolint:nilerr // the run continues with the variable name.
	}
	return StoreResult{Stored: true}, nil
}

// EN: noKeychain prints the variable that holds the key when the keychain cannot.
// RU: noKeychain печатает переменную, в которой хранится ключ, когда keychain не может его принять.
func noKeychain(env Env, envVar string) StoreResult {
	if env.Err != nil {
		_, _ = fmt.Fprintf(env.Err, "keychain is unavailable: set %s in the environment of the clodus process\n", envVar)
	}
	return StoreResult{EnvVar: envVar}
}

// EN: GitHubToken returns the output of `gh auth token` run through env.Runner; a missing gh, a failure or an empty output is an error.
// RU: GitHubToken возвращает вывод `gh auth token`, запущенного через env.Runner; отсутствие gh, сбой или пустой вывод - ошибка.
func GitHubToken(ctx context.Context, env Env) (string, error) {
	if _, err := env.LookPath("gh"); err != nil {
		return "", errors.New("gh is not on the path")
	}
	out, err := env.Runner.Run(ctx, env.Root, "gh", "auth", "token")
	if err != nil {
		return "", errors.New("gh auth token failed")
	}
	token := strings.TrimSpace(string(out))
	if token == "" {
		return "", errors.New("gh auth token printed nothing")
	}
	return token, nil
}

// EN: PurgeKeys deletes the keychain entries of the given provider ids; a missing entry is not an error.
// RU: PurgeKeys удаляет записи keychain указанных id провайдеров; отсутствующая запись не является ошибкой.
func PurgeKeys(env Env, ids []string) error {
	if env.Keys == nil {
		return nil
	}
	known := providerEntries()
	for _, id := range ids {
		entry, ok := known[id]
		if !ok || entry.CredentialName == "" {
			continue
		}
		err := env.Keys.Delete(keychainService, entry.CredentialName)
		if err != nil && !errors.Is(err, secrets.ErrNotFound) {
			return fmt.Errorf("delete keychain entry %s: %w", entry.CredentialName, err)
		}
	}
	return nil
}
