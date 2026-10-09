package secrets_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/secrets"
)

type valueKeyring struct{ value string }

func (k valueKeyring) Get(string, string) (string, error) { return k.value, nil }

// EN: blockingKeyring blocks in Get until released and ignores any context.
// RU: blockingKeyring блокируется в Get до освобождения и игнорирует любой контекст.
type blockingKeyring struct {
	entered chan struct{}
	release chan struct{}
}

func (k blockingKeyring) Get(string, string) (string, error) {
	select {
	case k.entered <- struct{}{}:
	default:
	}
	<-k.release
	return "late", nil
}

func TestResolve_EmptyEnvironmentValueFallsThroughToKeychain(t *testing.T) {
	env := func(key string) (string, bool) {
		if key == "CLODUS_API_KEY" {
			return "", true
		}
		return "", false
	}
	r := secrets.New(env, valueKeyring{value: "from-keychain"})

	got, err := r.Resolve(context.Background(), "api-key")

	require.NoError(t, err)
	assert.Equal(t, "from-keychain", got)
}

func TestResolve_EmptyEnvironmentValueWithoutKeychainIsNotFound(t *testing.T) {
	env := func(string) (string, bool) { return "", true }
	r := secrets.New(env, nil)

	got, err := r.Resolve(context.Background(), "api-key")

	assert.ErrorIs(t, err, secrets.ErrNotFound)
	assert.Empty(t, got)
}

func TestResolve_BlockedKeychainReturnsWhenContextExpires(t *testing.T) {
	kr := blockingKeyring{entered: make(chan struct{}, 1), release: make(chan struct{})}
	t.Cleanup(func() { close(kr.release) })
	r := secrets.New(func(string) (string, bool) { return "", false }, kr)
	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	type result struct {
		value string
		err   error
	}
	done := make(chan result, 1)
	go func() {
		v, err := r.Resolve(ctx, "token")
		done <- result{v, err}
	}()

	select {
	case res := <-done:
		assert.True(t, errors.Is(res.err, context.DeadlineExceeded), "got %v", res.err)
		assert.Empty(t, res.value)
	case <-time.After(2 * time.Second):
		t.Fatal("Resolve did not return after the context deadline while the keychain was blocked")
	}
}
