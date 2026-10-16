package provider_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: blockingResolver waits for the context of the lookup and returns its error, as a locked keychain does.
// RU: blockingResolver ждет контекст получения и возвращает его ошибку, как это делает заблокированное хранилище ключей.
type blockingResolver struct{}

func (blockingResolver) Resolve(ctx context.Context, name string) (string, error) {
	<-ctx.Done()
	return "", fmt.Errorf("resolve credential %s: %w", name, ctx.Err())
}

func warnLogger() (*slog.Logger, *bytes.Buffer) {
	buf := &bytes.Buffer{}
	return slog.New(slog.NewTextHandler(buf, &slog.HandlerOptions{Level: slog.LevelDebug})), buf
}

// EN: A credential error other than a missing secret (a failed or blocked lookup, an empty credential name, a cancelled
// EN: context) does not fail the registry: the provider is disabled as credential-error, a warning names it, the other
// EN: providers stay enabled and startup continues.
// RU: Ошибка секрета, отличная от его отсутствия (сбой или зависание получения, пустое имя секрета, отмененный контекст),
// RU: не прерывает построение реестра: провайдер отключается с причиной credential-error, предупреждение называет его,
// RU: остальные провайдеры остаются включенными, запуск продолжается.
func TestRegistry_CredentialErrorDisablesProviderAndStartupContinues(t *testing.T) {
	cancelled, cancelNow := context.WithCancel(context.Background())
	cancelNow()
	expired, cancelExpired := context.WithTimeout(context.Background(), 20*time.Millisecond)
	t.Cleanup(cancelExpired)
	tests := []struct {
		name     string
		ctx      context.Context
		resolver provider.CredentialResolver
		cred     string
	}{
		{"resolver failure", context.Background(), &testutil.Resolver{Errs: map[string]error{"paid-key": errors.New("keychain exploded")}}, "paid-key"},
		{"blocked lookup hits the deadline", expired, blockingResolver{}, "paid-key"},
		{"cancelled context", cancelled, &testutil.Resolver{Values: map[string]string{"paid-key": "v"}}, "paid-key"},
		{"empty credential name", context.Background(), &testutil.Resolver{Errs: map[string]error{"": errors.New("empty credential name")}}, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			paid := keyed(testutil.NewFake("paid", provider.ClassWeb), tt.cred, 0.01)
			free := testutil.NewFake("free", provider.ClassWeb)
			logger, logs := warnLogger()

			reg, err := provider.NewStaticRegistry(tt.ctx, []provider.Provider{paid, free}, testutil.Settings("paid", "free"), tt.resolver, provider.WithLogger(logger))

			require.NoError(t, err, "a credential error does not fail startup")
			require.NotNil(t, reg)
			entries := entriesByID(reg)
			assert.False(t, entries["paid"].Enabled)
			assert.Equal(t, "credential-error", entries["paid"].Reason)
			assert.Equal(t, provider.ReasonCredentialError, entries["paid"].Reason)
			assert.True(t, entries["free"].Enabled, "other providers are not affected")
			assert.Equal(t, []string{"free"}, testutil.IDs(reg.Enabled(provider.ClassWeb)))
			assert.Contains(t, logs.String(), "level=WARN", "a warning is written")
			assert.Contains(t, logs.String(), "paid", "the warning names the provider")
		})
	}
}

// EN: A missing secret stays the quiet no-credential case: no warning is written.
// RU: Отсутствие секрета остается тихим случаем no-credential: предупреждение не пишется.
func TestRegistry_MissingSecretIsNotAWarning(t *testing.T) {
	paid := keyed(testutil.NewFake("paid", provider.ClassWeb), "paid-key", 0.01)
	logger, logs := warnLogger()

	reg, err := provider.NewStaticRegistry(context.Background(), []provider.Provider{paid}, testutil.Settings("paid"), &testutil.Resolver{}, provider.WithLogger(logger))

	require.NoError(t, err)
	assert.Equal(t, provider.ReasonNoCredential, entriesByID(reg)["paid"].Reason)
	assert.NotContains(t, logs.String(), "level=WARN")
}

// EN: The fx constructor behaves the same: a failing resolver and the logger from the parameters.
// RU: Конструктор fx ведет себя так же: сбойный резолвер и журнал из параметров.
func TestRegistry_NewRegistryDisablesProviderOnCredentialError(t *testing.T) {
	paid := keyed(testutil.NewFake("paid", provider.ClassWeb), "paid-key", 0.01)
	logger, logs := warnLogger()
	params := provider.RegistryParams{
		Providers: []provider.Provider{paid},
		Settings:  testutil.Settings("paid"),
		Resolver:  &testutil.Resolver{Errs: map[string]error{"paid-key": errors.New("keychain exploded")}},
		Logger:    logger,
	}

	reg, err := provider.NewRegistry(params)

	require.NoError(t, err)
	assert.Equal(t, provider.ReasonCredentialError, entriesByID(reg)["paid"].Reason)
	assert.Contains(t, logs.String(), "level=WARN")
}

// EN: A key of research.order that is not a source class (typo, different case) is rejected when the registry is built
// EN: and the error names the key; the four class names are accepted.
// RU: Ключ research.order, не являющийся классом источников (опечатка, другой регистр), отклоняется при построении
// RU: реестра, ошибка называет ключ; четыре имени классов принимаются.
func TestRegistry_UnknownOrderClassIsRejected(t *testing.T) {
	tests := []struct {
		name    string
		order   map[string][]string
		badKey  string
		wantErr bool
	}{
		{"different case", map[string][]string{"Web": {"a"}}, "Web", true},
		{"typo", map[string][]string{"papers": {"a"}}, "papers", true},
		{"unknown next to a valid key", map[string][]string{"web": {"a"}, "images": {"a"}}, "images", true},
		{"empty key", map[string][]string{"": {"a"}}, "", true},
		{"all four classes", map[string][]string{"web": {"a"}, "docs": {"a"}, "code": {"a"}, "paper": {"a"}}, "", false},
		{"no order", nil, "", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			settings := testutil.Settings("a")
			settings.Order = tt.order
			a := testutil.NewFake("a", provider.ClassWeb, provider.ClassDocs, provider.ClassCode, provider.ClassPaper)

			reg, err := provider.NewStaticRegistry(context.Background(), []provider.Provider{a}, settings, &testutil.Resolver{})

			if !tt.wantErr {
				require.NoError(t, err)
				assert.NotNil(t, reg)
				return
			}
			require.Error(t, err, "an order key that is not a source class is rejected")
			assert.Nil(t, reg)
			assert.True(t, strings.Contains(err.Error(), fmt.Sprintf("%q", tt.badKey)), "the error names the key: %v", err)
		})
	}
}
