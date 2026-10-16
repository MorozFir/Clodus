package guard_test

import (
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

// EN: Values are assembled from pieces so that no complete secret-like literal sits in the source text.
// RU: Значения собираются из частей, чтобы в тексте исходников не было готового литерала, похожего на секрет.
const (
	round4BearerToken = "9d4f7a1c3e5b8d2f" + "6a0c4e8b1d3f5a79"
	// EN: round4PlusSecret is a 40-character base64-like value with literal plus signs.
	// RU: round4PlusSecret - 40-символьное значение вида base64 с буквальными знаками плюс.
	round4PlusSecret = "wJalrXUtnFEMI" + "+K7MDENG+bPxRfiCYzq3nB8vLpA"
)

// EN: expectFetchSecretRejected requires a secret-detected violation of the given rule and no value in the error.
// RU: expectFetchSecretRejected требует нарушения с обнаруженным секретом по заданному правилу и без значения в ошибке.
func expectFetchSecretRejected(t *testing.T, rawURL, rule, value string) {
	t.Helper()
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	err := g.CheckFetch(t.Context(), rawURL)

	require.ErrorIs(t, err, guard.ErrViolation)
	var v *guard.Violation
	require.True(t, errors.As(err, &v))
	assert.Equal(t, guard.ReasonSecretDetected, v.Reason)
	assert.Equal(t, rule, v.Detail)
	assert.NotContains(t, err.Error(), value, "the error never echoes the value")
}

// EN: A secret split by form-encoded spaces ('+') in a fetch URL query string is rejected like the plain form.
// RU: Секрет с пробелами в форменном кодировании ('+') в строке запроса URL загрузки отклоняется как и обычная форма.
func TestCheckFetch_FormEncodedSpaceSecretsRejected(t *testing.T) {
	t.Run("bearer token with plus as space", func(t *testing.T) {
		expectFetchSecretRejected(t,
			"https://api.example.test/v1/items?h=Bearer+"+round4BearerToken, ruleBearer, round4BearerToken)
	})
	t.Run("authorization header with plus as space", func(t *testing.T) {
		expectFetchSecretRejected(t,
			"https://api.example.test/v1/items?Authorization=Bearer+"+round4BearerToken+"&page=2", ruleBearer, round4BearerToken)
	})
	t.Run("private key header with plus as space", func(t *testing.T) {
		expectFetchSecretRejected(t,
			"https://api.example.test/v1/items?k=-----BEGIN+RSA+PRIVATE+KEY-----", rulePrivate, "BEGIN")
	})
	t.Run("private key header without algorithm", func(t *testing.T) {
		expectFetchSecretRejected(t,
			"https://api.example.test/v1/items?k=-----BEGIN+PRIVATE+KEY-----", rulePrivate, "BEGIN")
	})
	t.Run("bearer token with percent-encoded space still rejected", func(t *testing.T) {
		expectFetchSecretRejected(t,
			"https://api.example.test/v1/items?h=Bearer%20"+round4BearerToken, ruleBearer, round4BearerToken)
	})
}

// EN: A base64 secret keeps its literal '+' and a percent-encoded '+' (%2B) still decodes to '+': both stay detected.
// RU: Секрет в base64 сохраняет буквальный '+', а закодированный '+' (%2B) по-прежнему декодируется в '+': оба находятся.
func TestCheckFetch_PlusInsideBase64SecretStillRejected(t *testing.T) {
	t.Run("literal plus", func(t *testing.T) {
		expectFetchSecretRejected(t,
			"https://api.example.test/v1/items?aws_secret_access_key="+round4PlusSecret, ruleAWSSecret, round4PlusSecret)
	})
	t.Run("percent-encoded plus", func(t *testing.T) {
		expectFetchSecretRejected(t,
			"https://api.example.test/v1/items?aws_secret_access_key=wJalrXUtnFEMI%2BK7MDENG%2BbPxRfiCYzq3nB8vLpA",
			ruleAWSSecret, round4PlusSecret)
	})
}

// EN: A URL with '+' between ordinary words, or a short word after "bearer", stays clean.
// RU: URL со знаком '+' между обычными словами или с коротким словом после "bearer" остается чистым.
func TestCheckFetch_PlusBetweenWordsStaysClean(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	for name, rawURL := range map[string]string{
		"search words":        "https://docs.example.test/search?q=how+to+read+a+private+key+file",
		"bearer in prose":     "https://docs.example.test/search?q=bearer+tokens+explained",
		"begin in prose":      "https://docs.example.test/search?q=begin+private+key+rotation",
		"plus in path":        "https://docs.example.test/c++/guide",
		"plus and percent 20": "https://docs.example.test/search?q=go+concurrency%20patterns",
	} {
		t.Run(name, func(t *testing.T) {
			assert.NoError(t, g.CheckFetch(t.Context(), rawURL))
		})
	}
}
