package config_test

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: research.guard.max_code_fragment above 200 is rejected at load and the error names the key; 200 is accepted.
// RU: research.guard.max_code_fragment выше 200 отклоняется при загрузке, ошибка называет ключ; 200 допустимо.
func TestLoad_MaxCodeFragmentTooLargeFails(t *testing.T) {
	t.Run("200 is the largest accepted length", func(t *testing.T) {
		got, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: 200\n"))

		require.NoError(t, err)
		assert.Equal(t, 200, got.Guard.MaxCodeFragment)
	})
	t.Run("201 is rejected", func(t *testing.T) {
		_, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: 201\n"))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "research.guard.max_code_fragment")
	})
	t.Run("a huge value is rejected", func(t *testing.T) {
		_, err := rconfig.Load(load(t, "research:\n  guard:\n    max_code_fragment: 1000000\n"))

		require.Error(t, err)
		assert.Contains(t, err.Error(), "research.guard.max_code_fragment")
	})
}

// EN: An allow-list pattern that matches the empty string or a built-in sample secret would switch the secret scan off: it
// EN: is rejected at load, the error names the key path and does not echo the pattern.
// RU: Шаблон списка разрешенных, совпадающий с пустой строкой или с образцом секрета из встроенных правил, отключил бы
// RU: поиск секретов: он отклоняется при загрузке, ошибка называет путь ключа и не повторяет шаблон.
func TestLoad_BroadAllowlistPatternFails(t *testing.T) {
	cases := []struct{ name, pattern string }{
		{"dot star matches the empty string", ".*"},
		{"empty pattern", ""},
		{"optional group matches the empty string", "(?:x)?"},
		{"anchors only", "^$"},
		{"any word characters match a sample secret", "[A-Za-z0-9]+"},
		{"any character matches a sample secret", "."},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := rconfig.Load(load(t, "research:\n  guard:\n    secret_allowlist: ['ok-pattern-qzv', '"+tc.pattern+"']\n"))

			require.Error(t, err)
			assert.Contains(t, err.Error(), "research.guard.secret_allowlist")
			assert.NotContains(t, err.Error(), "ok-pattern-qzv", "the error names the key, not a value")
		})
	}
}

// EN: Legitimate narrow patterns still load.
// RU: Допустимые узкие шаблоны по-прежнему загружаются.
func TestLoad_NarrowAllowlistPatternsLoad(t *testing.T) {
	got, err := rconfig.Load(load(t, "research:\n  guard:\n    secret_allowlist: ['[0-9a-f]{40}', '^EXAMPLE_KEY_[0-9]+$', 'sha256:[0-9a-f]{64}']\n"))

	require.NoError(t, err)
	assert.Equal(t, []string{"[0-9a-f]{40}", "^EXAMPLE_KEY_[0-9]+$", "sha256:[0-9a-f]{64}"}, got.Guard.SecretAllowlist)
}
