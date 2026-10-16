package secrets_test

import (
	"context"
	"errors"
	"math/rand"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: fakeKeyring is an in-memory keychain that records every lookup.
// RU: fakeKeyring - хранилище ключей в памяти, записывающее каждый запрос.
type fakeKeyring struct {
	entries map[[2]string]string
	err     error
	calls   [][2]string
}

func (f *fakeKeyring) Get(service, account string) (string, error) {
	f.calls = append(f.calls, [2]string{service, account})
	if f.err != nil {
		return "", f.err
	}
	if v, ok := f.entries[[2]string{service, account}]; ok {
		return v, nil
	}
	return "", secrets.ErrNotFound
}

func envOf(values map[string]string) func(string) (string, bool) {
	return func(key string) (string, bool) {
		v, ok := values[key]
		return v, ok
	}
}

func TestResolve_EnvWinsOverKeychain(t *testing.T) {
	kr := &fakeKeyring{entries: map[[2]string]string{{"clodus", "anthropic"}: "from-keychain"}}
	r := secrets.New(envOf(map[string]string{"CLODUS_ANTHROPIC": "from-env"}), kr)

	got, err := r.Resolve(context.Background(), "anthropic")

	require.NoError(t, err)
	assert.Equal(t, "from-env", got)
	assert.Empty(t, kr.calls, "the keychain must not be consulted when the env variable is set")
}

func TestResolve_FallsBackToKeychain(t *testing.T) {
	kr := &fakeKeyring{entries: map[[2]string]string{{"clodus", "openai-key"}: "from-keychain"}}
	r := secrets.New(envOf(nil), kr)

	got, err := r.Resolve(context.Background(), "openai-key")

	require.NoError(t, err)
	assert.Equal(t, "from-keychain", got)
	assert.Equal(t, [][2]string{{"clodus", "openai-key"}}, kr.calls, "service clodus, account is the reference name")
}

func TestResolve_NotFoundNamesReferenceOnly(t *testing.T) {
	kr := &fakeKeyring{}
	r := secrets.New(envOf(map[string]string{"CLODUS_OTHER": "unrelated-secret"}), kr)

	_, err := r.Resolve(context.Background(), "missing")

	require.Error(t, err)
	assert.ErrorIs(t, err, secrets.ErrNotFound)
	assert.Contains(t, err.Error(), "missing")
	assert.NotContains(t, err.Error(), "unrelated-secret")
}

func TestResolve_KeychainUnavailableFallsBackToEnv(t *testing.T) {
	t.Run("env set", func(t *testing.T) {
		kr := &fakeKeyring{err: secrets.ErrKeychainUnavailable}
		r := secrets.New(envOf(map[string]string{"CLODUS_TOKEN": "env-value"}), kr)

		got, err := r.Resolve(context.Background(), "token")

		require.NoError(t, err)
		assert.Equal(t, "env-value", got)
	})
	t.Run("env unset", func(t *testing.T) {
		kr := &fakeKeyring{err: secrets.ErrKeychainUnavailable}
		r := secrets.New(envOf(nil), kr)

		_, err := r.Resolve(context.Background(), "token")

		require.Error(t, err)
		assert.ErrorIs(t, err, secrets.ErrNotFound)
	})
	t.Run("no keyring at all", func(t *testing.T) {
		r := secrets.New(envOf(map[string]string{"CLODUS_TOKEN": "env-value"}), nil)

		got, err := r.Resolve(context.Background(), "token")

		require.NoError(t, err)
		assert.Equal(t, "env-value", got)
	})
}

func TestResolve_KeychainFailureIsWrapped(t *testing.T) {
	cause := errors.New("dbus: connection reset")
	r := secrets.New(envOf(nil), &fakeKeyring{err: cause})

	_, err := r.Resolve(context.Background(), "token")

	require.Error(t, err)
	assert.ErrorIs(t, err, cause)
	assert.NotErrorIs(t, err, secrets.ErrNotFound)
}

func TestResolve_EmptyNameFails(t *testing.T) {
	kr := &fakeKeyring{}
	r := secrets.New(envOf(map[string]string{"CLODUS_": "value"}), kr)

	_, err := r.Resolve(context.Background(), "")

	require.Error(t, err)
	assert.Contains(t, strings.ToLower(err.Error()), "empty")
	assert.Empty(t, kr.calls)
}

// EN: Property: the consulted environment variable is CLODUS_ + upper-cased name with '-' replaced by '_'.
// RU: Свойство: запрашиваемая переменная окружения - CLODUS_ + имя в верхнем регистре с заменой '-' на '_'.
func TestResolve_PropertyEnvVariableName(t *testing.T) {
	rng := rand.New(rand.NewSource(20261009))
	alphabet := []rune("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_")

	for i := range 200 {
		n := 1 + rng.Intn(20)
		runes := make([]rune, n)
		for j := range runes {
			runes[j] = alphabet[rng.Intn(len(alphabet))]
		}
		name := string(runes)
		expected := "CLODUS_" + strings.ToUpper(strings.ReplaceAll(name, "-", "_"))
		var asked []string
		lookup := func(key string) (string, bool) {
			asked = append(asked, key)
			if key == expected {
				return "value-" + name, true
			}
			return "", false
		}
		kr := &fakeKeyring{}
		r := secrets.New(lookup, kr)

		got, err := r.Resolve(context.Background(), name)

		require.NoError(t, err, "iteration %d name %q", i, name)
		assert.Equal(t, "value-"+name, got, "iteration %d name %q", i, name)
		assert.Equal(t, []string{expected}, asked, "iteration %d name %q", i, name)
		assert.Empty(t, kr.calls, "iteration %d name %q", i, name)
	}
}

func TestCheck_ReportsKeychainUnavailable(t *testing.T) {
	tests := []struct {
		name string
		kr   secrets.Keyring
		want string
	}{
		{"unavailable keyring", &fakeKeyring{err: secrets.ErrKeychainUnavailable}, secrets.StatusKeychainUnavailable},
		{"missing keyring", nil, secrets.StatusKeychainUnavailable},
		{"available keyring without the probe entry", &fakeKeyring{}, secrets.StatusKeychainAvailable},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := secrets.New(envOf(nil), tt.kr)

			report := r.Check()

			assert.Equal(t, tt.want, report.Keychain)
		})
	}
}
