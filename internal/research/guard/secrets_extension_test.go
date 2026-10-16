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
	extensionSecretValue = "Zx9Qw3Er5Ty7" + "Ui1Op2As4Df6Gh8"
	extensionURLPassword = "Pr0dDb" + "Passw0rd!"
	extensionHexDigest   = "da39a3ee5e6b4b0d3255bfef95601890afd80709"
)

// EN: A secret assignment is found when the variable name has a prefix before the keyword (DB_PASSWORD, OPENAI_API_KEY,
// EN: GITHUB_TOKEN, client_secret, access_token) and the value is quoted.
// RU: Присваивание секрета находится, когда у имени переменной есть префикс перед ключевым словом (DB_PASSWORD,
// RU: OPENAI_API_KEY, GITHUB_TOKEN, client_secret, access_token) и значение в кавычках.
func TestDetector_PrefixedNamesWithQuotedValuesAreFlagged(t *testing.T) {
	t.Run("DB_PASSWORD double quotes", func(t *testing.T) {
		expectRuleFlags(t, ruleGeneric, "DB_PASSWORD=\""+extensionSecretValue+"\"")
	})
	t.Run("OPENAI_API_KEY double quotes", func(t *testing.T) {
		expectRuleFlags(t, ruleGeneric, "OPENAI_API_KEY=\""+extensionSecretValue+"\"")
	})
	t.Run("GITHUB_TOKEN single quotes", func(t *testing.T) {
		expectRuleFlags(t, ruleGeneric, "GITHUB_TOKEN='"+extensionSecretValue+"'")
	})
	t.Run("client_secret with colon and space", func(t *testing.T) {
		expectRuleFlags(t, ruleGeneric, "client_secret: \""+extensionSecretValue+"\"")
	})
	t.Run("access_token with spaces around equals", func(t *testing.T) {
		expectRuleFlags(t, ruleGeneric, "access_token = \""+extensionSecretValue+"\"")
	})
	t.Run("json style quoted key", func(t *testing.T) {
		expectRuleFlags(t, ruleGeneric, "{\"db_password\": \""+extensionSecretValue+"\"}")
	})
}

// EN: Short quoted values of prefixed names stay unflagged: the length threshold of the rule is unchanged.
// RU: Короткие значения в кавычках у имен с префиксом не срабатывают: порог длины правила не изменился.
func TestDetector_PrefixedNamesWithShortQuotedValuesAreClean(t *testing.T) {
	d := newDetector(t)
	texts := []string{
		"DB_PASSWORD=\"changeme\"",
		"OPENAI_API_KEY='short'",
		"client_secret: \"abc\"",
	}

	hits := 0
	for _, text := range texts {
		if _, found := d.Scan(text); found {
			hits++
		}
	}

	_, flagged := d.Scan("DB_PASSWORD=\"" + extensionSecretValue + "\"")
	assert.True(t, flagged, "the same detector flags a long value")
	assert.Zero(t, hits, "short values are not secrets")
}

// EN: Unquoted key=value secrets (query string, form body, colon form) are found in a query text.
// RU: Секреты вида ключ=значение без кавычек (строка запроса, тело формы, форма с двоеточием) находятся в тексте запроса.
func TestDetector_UnquotedAssignmentsAreFlagged(t *testing.T) {
	cases := []struct{ name, text string }{
		{"api_key in a query string", "see https://api.example.test/v1/search?api_key=" + extensionSecretValue + "&limit=3"},
		{"token after an ampersand", "https://api.example.test/v1/items?limit=3&token=" + extensionSecretValue},
		{"password with colon and space", "login failed, password: " + extensionSecretValue + " was rejected"},
		{"prefixed name without quotes", "export DB_PASSWORD=" + extensionSecretValue},
		{"client_secret in a form body", "grant_type=client_credentials&client_secret=" + extensionSecretValue},
	}
	d := newDetector(t)
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			id, found := d.Scan(tc.text)

			assert.True(t, found, "an unquoted secret assignment is flagged")
			assert.NotEmpty(t, id)
			assert.NotContains(t, id, extensionSecretValue, "the id never carries the value")
		})
	}
}

// EN: Ordinary words and prose around the keywords are not secrets.
// RU: Обычные слова и проза рядом с ключевыми словами не являются секретами.
func TestDetector_UnquotedProseIsNotFlagged(t *testing.T) {
	clean := []string{
		"token=short",
		"secret santa",
		"password: reset",
		"how to rotate the api key of a service",
		"https://docs.example.test/page?token=short&page=2",
		"https://example.test/search?q=secret+santa",
		"the token bucket algorithm limits the request rate",
		"set the password policy to require twelve characters",
	}
	d := newDetector(t)

	hits := 0
	for _, text := range clean {
		if _, found := d.Scan(text); found {
			hits++
		}
	}

	_, flagged := d.Scan("token=" + extensionSecretValue)
	assert.True(t, flagged, "the same detector flags a long unquoted value")
	assert.Zero(t, hits, "short words and prose are not flagged")
}

// EN: An unquoted secret in a fetch URL is rejected as a secret; a URL with short parameter values is passed.
// RU: Неэкранированный секрет в URL загрузки отклоняется как секрет; URL с короткими значениями параметров пропускается.
func TestCheckFetch_UnquotedSecretInQueryStringRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	apiKeyErr := g.CheckFetch(t.Context(), "https://api.example.test/v1/search?api_key="+extensionSecretValue+"&limit=3")
	tokenErr := g.CheckFetch(t.Context(), "https://api.example.test/v1/items?limit=3&token="+extensionSecretValue)
	cleanErr := g.CheckFetch(t.Context(), "https://docs.example.test/page?token=short&page=2")
	plainErr := g.CheckFetch(t.Context(), "https://docs.example.test/guide")

	for _, err := range []error{apiKeyErr, tokenErr} {
		require.ErrorIs(t, err, guard.ErrViolation)
		var v *guard.Violation
		require.True(t, errors.As(err, &v))
		assert.Equal(t, guard.ReasonSecretDetected, v.Reason)
		assert.NotEmpty(t, v.Detail)
		assert.NotContains(t, err.Error(), extensionSecretValue, "the error never echoes the value")
	}
	assert.NoError(t, cleanErr)
	assert.NoError(t, plainErr)
}

// EN: An unquoted secret in a query is rejected by CheckQuery in the text, the library and the version.
// RU: Неэкранированный секрет в запросе отклоняется CheckQuery в тексте, библиотеке и версии.
func TestCheckQuery_UnquotedSecretRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	textErr := g.CheckQuery(t.Context(), webQuery("why does ?api_key="+extensionSecretValue+" return 401"))
	cleanErr := g.CheckQuery(t.Context(), webQuery("why does token=short return 401"))

	require.ErrorIs(t, textErr, guard.ErrViolation)
	var v *guard.Violation
	require.True(t, errors.As(textErr, &v))
	assert.Equal(t, guard.ReasonSecretDetected, v.Reason)
	assert.NoError(t, cleanErr)
}

// EN: The allow-list is matched against the secret value only: a pattern that matches other text of the span (here the
// EN: query of the URL) does not suppress url credentials.
// RU: Список разрешенных сопоставляется только со значением секрета: шаблон, совпадающий с другим текстом участка (здесь
// RU: с запросом URL), не подавляет учетные данные в URL.
func TestDetector_AllowlistMatchesSecretValueOnly(t *testing.T) {
	credentials := "https://deploy:" + extensionURLPassword + "@git.example.com?ref=" + extensionHexDigest
	d := newDetector(t, "[0-9a-f]{40}")

	id, found := d.Scan(credentials)

	require.True(t, found, "a hash in the URL query does not allow-list the password")
	assert.Equal(t, ruleURLCreds, id)
}

// EN: An allow-list pattern that matches the password itself still suppresses the match.
// RU: Шаблон списка разрешенных, совпадающий с самим паролем, по-прежнему подавляет срабатывание.
func TestDetector_AllowlistMatchingTheValueSuppressesURLCredentials(t *testing.T) {
	credentials := "https://deploy:" + extensionURLPassword + "@git.example.com/repo.git"
	other := "https://deploy:Different" + "Passw0rd9@git.example.com/repo.git"
	d := newDetector(t, "^"+extensionURLPassword+"$")

	_, allowedFound := d.Scan(credentials)
	id, otherFound := d.Scan(other)

	assert.False(t, allowedFound, "the allow-listed password is ignored")
	require.True(t, otherFound, "another password in the same shape is still found")
	assert.Equal(t, ruleURLCreds, id)
}
