package secrets_test

import (
	"testing"
	"time"

	"github.com/stretchr/testify/assert"

	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: Check must not wait for a keychain that never answers; the contract is an internal bound of at most 2 seconds.
// RU: Check не должен ждать хранилище ключей, которое не отвечает; контракт - внутренний предел не более 2 секунд.
func TestCheck_BlockedKeychainReturnsWithinBoundAsUnavailable(t *testing.T) {
	kr := blockingKeyring{entered: make(chan struct{}, 1), release: make(chan struct{})}
	t.Cleanup(func() { close(kr.release) })
	r := secrets.New(func(string) (string, bool) { return "", false }, kr)
	done := make(chan secrets.Report, 1)
	go func() { done <- r.Check() }()

	select {
	case report := <-done:
		assert.Equal(t, secrets.StatusKeychainUnavailable, report.Keychain)
	case <-time.After(3 * time.Second):
		t.Fatal("Check did not return within the bound while the keychain was blocked")
	}
}
