package secrets_test

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/secrets"
)

type countingKeyring struct {
	calls int
	value string
	err   error
}

func (k *countingKeyring) Get(string, string) (string, error) {
	k.calls++
	return k.value, k.err
}

// EN: isolateKeychain points the OS keychain client at a bus that does not exist so no real keychain is touched.
// RU: isolateKeychain направляет клиент системного хранилища ключей на несуществующую шину, чтобы реальное хранилище не затрагивалось.
func isolateKeychain(t *testing.T) {
	t.Helper()
	t.Setenv("DBUS_SESSION_BUS_ADDRESS", "unix:path=/nonexistent/clodus-test-bus")
}

func TestNew_NilEnvLookupMeansNothingInEnvironment(t *testing.T) {
	kr := &countingKeyring{value: "from-keychain"}
	r := secrets.New(nil, kr)

	got, err := r.Resolve(context.Background(), "token")

	require.NoError(t, err)
	assert.Equal(t, "from-keychain", got)
	assert.Equal(t, 1, kr.calls)
}

func TestNew_NilEnvAndNilKeyringFindsNothing(t *testing.T) {
	r := secrets.New(nil, nil)

	_, err := r.Resolve(context.Background(), "token")

	require.ErrorIs(t, err, secrets.ErrNotFound)
	assert.Contains(t, err.Error(), "token")
}

func TestResolve_CancelledContextFailsBeforeLookup(t *testing.T) {
	kr := &countingKeyring{value: "v"}
	r := secrets.New(envOf(map[string]string{"CLODUS_TOKEN": "env"}), kr)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	_, err := r.Resolve(ctx, "token")

	require.ErrorIs(t, err, context.Canceled)
	assert.Zero(t, kr.calls)
}

func TestResolve_OtherKeychainErrorIsNotReportedAsNotFound(t *testing.T) {
	cause := errors.New("access denied")
	r := secrets.New(envOf(nil), &countingKeyring{err: cause})

	_, err := r.Resolve(context.Background(), "token")

	require.ErrorIs(t, err, cause)
	assert.NotErrorIs(t, err, secrets.ErrNotFound)
	assert.Contains(t, err.Error(), "token")
}

func TestNewDefault_ReadsProcessEnvironment(t *testing.T) {
	isolateKeychain(t)
	t.Setenv("CLODUS_DEFAULT_PROBE", "from-process-env")

	got, err := secrets.NewDefault().Resolve(context.Background(), "default-probe")

	require.NoError(t, err)
	assert.Equal(t, "from-process-env", got)
}

func TestNewDefault_MissingCredentialIsNotFound(t *testing.T) {
	isolateKeychain(t)

	_, err := secrets.NewDefault().Resolve(context.Background(), "clodus-test-missing-entry")

	require.ErrorIs(t, err, secrets.ErrNotFound)
	assert.Contains(t, err.Error(), "clodus-test-missing-entry")
}

func TestNewDefault_CheckReportsKnownStatus(t *testing.T) {
	isolateKeychain(t)

	report := secrets.NewDefault().Check()

	assert.Contains(t, []string{secrets.StatusKeychainAvailable, secrets.StatusKeychainUnavailable}, report.Keychain)
}

func TestCheck_NotFoundProbeMeansKeychainAvailable(t *testing.T) {
	r := secrets.New(nil, &countingKeyring{err: secrets.ErrNotFound})

	assert.Equal(t, secrets.StatusKeychainAvailable, r.Check().Keychain)
}
