package setup

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/secrets"
)

var (
	hContext7Entry = Entry{ID: "context7", Kind: "provider", Credential: "free-key", CredentialName: "context7-api-key"}
	hGitHubEntry   = Entry{ID: "github-search", Kind: "provider", Credential: "optional-token", CredentialName: "github-token"}
)

func TestStoreKey_StoresInKeychain(t *testing.T) {
	f := hNewFixture(t)

	res, err := StoreKey(f.Env(), hContext7Entry, "ctx7sk-test-value-1")

	require.NoError(t, err)
	assert.Equal(t, StoreResult{Stored: true}, res)
	assert.Equal(t, "ctx7sk-test-value-1", f.Keys.Value("clodus", "context7-api-key"))
	assert.Equal(t, []string{"clodus/context7-api-key"}, f.Keys.Sets())
}

func TestStoreKey_StoresGitHubTokenUnderItsCredentialName(t *testing.T) {
	f := hNewFixture(t)

	res, err := StoreKey(f.Env(), hGitHubEntry, "ghp_testvalue")

	require.NoError(t, err)
	assert.True(t, res.Stored)
	assert.Equal(t, "ghp_testvalue", f.Keys.Value("clodus", "github-token"))
}

func TestStoreKey_KeychainUnavailablePrintsEnvVarName(t *testing.T) {
	tests := []struct {
		name   string
		setErr error
	}{
		{"keychain unavailable", secrets.ErrKeychainUnavailable},
		{"other keychain error", errors.New("dbus: connection refused")},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			f.Keys.SetFn = func(string, string, string) error { return tc.setErr }

			res, err := StoreKey(f.Env(), hContext7Entry, "ctx7sk-test-value-2")

			require.NoError(t, err, "the run continues")
			assert.Equal(t, StoreResult{Stored: false, EnvVar: "CLODUS_CONTEXT7_API_KEY"}, res)
			assert.Contains(t, f.Output(), "CLODUS_CONTEXT7_API_KEY")
			assert.NotContains(t, f.Output(), "ctx7sk-test-value-2")
		})
	}
}

func TestStoreKey_GitHubFallbackNamesItsVariable(t *testing.T) {
	f := hNewFixture(t)
	f.Keys.SetFn = func(string, string, string) error { return secrets.ErrKeychainUnavailable }

	res, err := StoreKey(f.Env(), hGitHubEntry, "ghp_testvalue")

	require.NoError(t, err)
	assert.Equal(t, "CLODUS_GITHUB_TOKEN", res.EnvVar)
	assert.Contains(t, f.Output(), "CLODUS_GITHUB_TOKEN")
}

func TestStoreKey_EmptyValueIsRejected(t *testing.T) {
	f := hNewFixture(t)

	_, err := StoreKey(f.Env(), hContext7Entry, "")

	hRequireFailure(t, err)
	assert.Empty(t, f.Keys.Sets())
}

// EN: hRandomKey returns a key of 24 to 4096 runes with quotes, newlines, comment marks and non-ASCII text.
// RU: hRandomKey возвращает ключ из 24-4096 рун с кавычками, переводами строк, знаками комментария и не-ASCII текстом.
func hRandomKey(rng *rand.Rand) string {
	alphabet := []rune("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789\"'#\n\t\\ =[]{}:-_.%$ключ密钥")
	n := 24 + rng.Intn(4096-24)
	var b strings.Builder
	b.WriteString("k")
	fmt.Fprintf(&b, "%08x", rng.Uint32())
	for b.Len() < n {
		b.WriteRune(alphabet[rng.Intn(len(alphabet))])
	}
	return b.String()
}

func TestStoreKey_ValueNeverWrittenToAnyFile(t *testing.T) {
	rng := rand.New(rand.NewSource(7))
	for range 12 {
		key := hRandomKey(rng)
		f := hNewFixture(t)
		home := t.TempDir()
		t.Setenv("HOME", home)

		res, err := StoreKey(f.Env(), hContext7Entry, key)

		require.NoError(t, err)
		require.True(t, res.Stored)
		assert.Empty(t, hFilesContaining(t, key, f.Root, f.CodexDir, f.Source, home), "no file holds the key")
	}
}

func TestStoreKey_ValueNeverInOutputOrErrors(t *testing.T) {
	rng := rand.New(rand.NewSource(8))
	for range 12 {
		key := hRandomKey(rng)
		f := hNewFixture(t)
		f.Keys.SetFn = func(_, _, value string) error {
			return fmt.Errorf("keychain refused value %q", value)
		}

		res, err := StoreKey(f.Env(), hContext7Entry, key)

		require.NoError(t, err, "a refusing keychain falls back to the variable name")
		require.False(t, res.Stored)
		require.Equal(t, "CLODUS_CONTEXT7_API_KEY", res.EnvVar)
		assert.NotContains(t, f.Output(), key)
		assert.NotContains(t, f.Output(), fmt.Sprintf("%q", key))
	}
}

func TestStoreKey_ErrorForUnknownCredentialNeverEchoesValue(t *testing.T) {
	f := hNewFixture(t)
	key := "k-secret-value-never-echoed-0042"

	_, err := StoreKey(f.Env(), Entry{ID: "arxiv", Kind: "provider", Credential: "keyless"}, key)

	hRequireFailure(t, err)
	assert.NotContains(t, err.Error(), key)
	assert.Empty(t, f.Keys.Sets(), "a keyless provider has no credential entry")
}

func TestGitHubToken_FromGhAuthToken(t *testing.T) {
	f := hNewFixture(t)
	f.Runner.Handler = func(c hRunCall) ([]byte, error) {
		return []byte("gho_fromcli123\n"), nil
	}

	token, err := GitHubToken(context.Background(), f.Env())

	require.NoError(t, err)
	assert.Equal(t, "gho_fromcli123", token)
	calls := f.Runner.Calls()
	require.Len(t, calls, 1)
	assert.Equal(t, "gh", calls[0].Name)
	assert.Equal(t, []string{"auth", "token"}, calls[0].Args)
}

func TestGitHubToken_GhMissingOrFailingKeepsProviderWithoutToken(t *testing.T) {
	tests := []struct {
		name  string
		setup func(f *hFixture)
	}{
		{"gh not on the path", func(f *hFixture) { f.Path.Remove("gh") }},
		{"gh fails", func(f *hFixture) {
			f.Runner.Handler = func(hRunCall) ([]byte, error) { return []byte("not logged in\n"), errors.New("exit status 1") }
		}},
		{"gh prints nothing", func(f *hFixture) {
			f.Runner.Handler = func(hRunCall) ([]byte, error) { return []byte("  \n"), nil }
		}},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			f := hNewFixture(t)
			tc.setup(f)

			_, err := GitHubToken(context.Background(), f.Env())
			hRequireFailure(t, err)

			// EN: the provider stays selected and no token is stored when setup applies the same situation.
			// RU: провайдер остается выбранным и токен не сохраняется, когда setup применяет ту же ситуацию.
			a := hAnswers([]string{"github-search"})
			a.Credentials = map[string]string{"github-search": "gh"}
			res, aerr := Apply(context.Background(), f.Env(), a, ApplyOptions{})
			require.NoError(t, aerr)
			assert.NotEmpty(t, res.Warnings)
			assert.Empty(t, f.Keys.Sets())
			assert.Equal(t, []string{"github-search"}, hLoadResearch(t, f.ConfigPath()).Providers)
		})
	}
}

func TestPurgeKeys_DeletesEntriesOfCredentialProviders(t *testing.T) {
	f := hNewFixture(t)
	f.Keys.Put("clodus", "context7-api-key", "v1")
	f.Keys.Put("clodus", "github-token", "v2")

	err := PurgeKeys(f.Env(), []string{"arxiv", "context7", "github-search"})

	require.NoError(t, err)
	assert.ElementsMatch(t, []string{"clodus/context7-api-key", "clodus/github-token"}, f.Keys.Deletes())
	assert.False(t, f.Keys.Has("clodus", "context7-api-key"))
	assert.False(t, f.Keys.Has("clodus", "github-token"))
}

func TestPurgeKeys_MissingEntryIsNotAnError(t *testing.T) {
	f := hNewFixture(t)

	err := PurgeKeys(f.Env(), []string{"context7"})

	require.NoError(t, err)
	assert.Equal(t, []string{"clodus/context7-api-key"}, f.Keys.Deletes(), "the delete was attempted and reported a missing entry")
}

func TestPurgeKeys_NoFileIsTouched(t *testing.T) {
	f := hNewFixture(t)
	hWrite(t, filepath.Join(f.Root, "marker.txt"), "x")
	before := hSnapshot(t, f.Dirs()...)

	require.NoError(t, PurgeKeys(f.Env(), []string{"context7"}))

	assert.Equal(t, before, hSnapshot(t, f.Dirs()...))
	_, err := os.Stat(f.ConfigPath())
	assert.True(t, os.IsNotExist(err))
}
