package guard_test

import (
	"fmt"
	"math/rand"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: Values are assembled from pieces so that no complete secret-like literal sits in the source text.
// RU: Значения собираются из частей, чтобы в тексте исходников не было готового литерала, похожего на секрет.
const (
	hardeningToken = "9d4f7a1c3e5b8d2f" + "6a0c4e8b1d3f5a79"
	hardeningValue = "Zx9Qw3Er5Ty7Ui1Op2As4Df6Gh8"
	hardeningHash  = "da39a3ee5e6b4b0d3255bfef95601890afd80709"
	// EN: Ids of the generic assignment rules that are not in helpers_test.go.
	// RU: Идентификаторы общих правил присваивания, которых нет в helpers_test.go.
	hardeningRuleUnquoted = "generic-secret-unquoted"
	hardeningMinFragment  = 80
)

// EN: hardeningSource is the content of the tracked file used by the fragment tests.
// RU: hardeningSource - содержимое отслеживаемого файла, используемого тестами фрагментов.
const hardeningSource = `package ledger

// Reconcile walks the pending entries in posting order and folds every adjustment into the running balance of the account
// before the closing statement is rendered for the accounting period that the caller selected through the options value.
func Reconcile(entries []Entry, opts Options) (Balance, error) {
	balance := openingBalance(opts.Account)
	for _, entry := range entries {
		balance = balance.apply(entry)
	}
	return balance, nil
}
`

const hardeningPath = "internal/ledger/ledger.go"

// EN: hardeningFields names the three query fields that leave the machine as text.
// RU: hardeningFields называет три поля запроса, которые уходят с машины как текст.
var hardeningFields = []string{"Text", "Library", "Version"}

// EN: queryWithField returns a web query whose single field holds the value.
// RU: queryWithField возвращает веб-запрос, в одном поле которого лежит значение.
func queryWithField(t *testing.T, field, value string) provider.Query {
	t.Helper()
	q := provider.Query{Class: provider.ClassWeb, Limit: 3}
	switch field {
	case "Text":
		q.Text = value
	case "Library":
		q.Library = value
	case "Version":
		q.Version = value
	default:
		require.FailNow(t, "unknown query field", field)
	}
	return q
}

// EN: percentEncodeAll writes every byte of s as %XX.
// RU: percentEncodeAll записывает каждый байт s как %XX.
func percentEncodeAll(s string) string {
	var b strings.Builder
	for i := 0; i < len(s); i++ {
		fmt.Fprintf(&b, "%%%02X", s[i])
	}
	return b.String()
}

// EN: A fragment of a tracked file in the Library field is rejected with the code-fragment reason and the file path.
// RU: Фрагмент отслеживаемого файла в поле Library отклоняется с причиной code-fragment и путем к файлу.
func TestCheckQuery_FragmentInLibraryRejected(t *testing.T) {
	g := newGuard(t, newMemSource(hardeningPath, hardeningSource), hardeningMinFragment, guard.Settings{})
	fragment := frag(hardeningSource, 20, 100)

	err := g.CheckQuery(t.Context(), provider.Query{Class: provider.ClassWeb, Text: "ledger", Library: fragment, Limit: 3})

	requireViolation(t, err, guard.ReasonCodeFragment, "code-fragment:"+hardeningPath)
	assert.NotContains(t, err.Error(), fragment, "the error never echoes the fragment")
}

// EN: A fragment of a tracked file in the Version field is rejected with the code-fragment reason and the file path.
// RU: Фрагмент отслеживаемого файла в поле Version отклоняется с причиной code-fragment и путем к файлу.
func TestCheckQuery_FragmentInVersionRejected(t *testing.T) {
	g := newGuard(t, newMemSource(hardeningPath, hardeningSource), hardeningMinFragment, guard.Settings{})
	fragment := frag(hardeningSource, 20, 100)

	err := g.CheckQuery(t.Context(), provider.Query{Class: provider.ClassWeb, Text: "ledger", Library: "gin", Version: fragment, Limit: 3})

	requireViolation(t, err, guard.ReasonCodeFragment, "code-fragment:"+hardeningPath)
	assert.NotContains(t, err.Error(), fragment, "the error never echoes the fragment")
}

// EN: Short library and version names pass, also when the same names occur in a tracked file.
// RU: Короткие названия библиотеки и версии проходят, в том числе когда те же названия встречаются в отслеживаемом файле.
func TestCheckQuery_ShortLibraryAndVersionPass(t *testing.T) {
	g := newGuard(t, newMemSource(hardeningPath, hardeningSource), hardeningMinFragment, guard.Settings{})
	cases := []struct{ library, version string }{
		{"gin", "v1.9.1"},
		{"ledger", ""},
		{"Reconcile", "latest"},
		{frag(hardeningSource, 20, hardeningMinFragment-1), "1.0"},
	}
	for _, c := range cases {
		t.Run(fmt.Sprintf("library %d chars version %q", len([]rune(c.library)), c.version), func(t *testing.T) {
			q := provider.Query{Class: provider.ClassWeb, Text: "web framework", Library: c.library, Version: c.version, Limit: 3}

			assert.NoError(t, g.CheckQuery(t.Context(), q))
		})
	}
}

// EN: expectEncodedQueryRejected requires a secret-detected violation of the rule in every query field.
// RU: expectEncodedQueryRejected требует нарушения с обнаруженным секретом по правилу в каждом поле запроса.
func expectEncodedQueryRejected(t *testing.T, value, rule, secret string) {
	t.Helper()
	g := newGuard(t, newMemSource(), hardeningMinFragment, guard.Settings{})
	require.Error(t, g.CheckFetch(t.Context(), value), "precondition: the fetch scan rejects the same spelling")
	for _, field := range hardeningFields {
		t.Run(field, func(t *testing.T) {
			err := g.CheckQuery(t.Context(), queryWithField(t, field, value))

			requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+rule)
			assert.NotContains(t, err.Error(), secret, "the error never echoes the secret")
		})
	}
}

// EN: A bearer token with a percent-encoded or '+' space is rejected in Text, Library and Version.
// RU: Токен bearer с пробелом в процентном кодировании или в виде '+' отклоняется в Text, Library и Version.
func TestCheckQuery_EncodedBearerTokenRejected(t *testing.T) {
	t.Run("percent-encoded space", func(t *testing.T) {
		expectEncodedQueryRejected(t, "Bearer%20"+hardeningToken, ruleBearer, hardeningToken)
	})
	t.Run("plus as space", func(t *testing.T) {
		expectEncodedQueryRejected(t, "Bearer+"+hardeningToken, ruleBearer, hardeningToken)
	})
	t.Run("authorization header with plus as space", func(t *testing.T) {
		expectEncodedQueryRejected(t, "Authorization:+Bearer+"+hardeningToken, ruleBearer, hardeningToken)
	})
}

// EN: A private key header with '+' as space or percent-encoded spaces is rejected.
// RU: Заголовок закрытого ключа с '+' вместо пробела или с пробелами в процентном кодировании отклоняется.
func TestCheckQuery_FormEncodedPrivateKeyRejected(t *testing.T) {
	t.Run("plus as space", func(t *testing.T) {
		expectEncodedQueryRejected(t, "-----BEGIN+RSA+PRIVATE+KEY-----", rulePrivate, "BEGIN")
	})
	t.Run("without algorithm", func(t *testing.T) {
		expectEncodedQueryRejected(t, "-----BEGIN+PRIVATE+KEY-----", rulePrivate, "BEGIN")
	})
	t.Run("percent-encoded spaces", func(t *testing.T) {
		expectEncodedQueryRejected(t, "-----BEGIN%20RSA%20PRIVATE%20KEY-----", rulePrivate, "BEGIN")
	})
}

// EN: A secret assignment whose separator or quotes are percent-encoded is rejected.
// RU: Присваивание секрета, у которого разделитель или кавычки закодированы в процентном виде, отклоняется.
func TestCheckQuery_PercentEncodedAssignmentRejected(t *testing.T) {
	t.Run("encoded equals sign", func(t *testing.T) {
		expectEncodedQueryRejected(t, "api_key%3D"+hardeningValue, hardeningRuleUnquoted, hardeningValue)
	})
	t.Run("encoded equals sign and quotes", func(t *testing.T) {
		expectEncodedQueryRejected(t, "api_key%3D%22"+hardeningValue+"%22", ruleGeneric, hardeningValue)
	})
	t.Run("encoded colon", func(t *testing.T) {
		expectEncodedQueryRejected(t, "token%3A%20"+hardeningValue, hardeningRuleUnquoted, hardeningValue)
	})
	t.Run("fully encoded token", func(t *testing.T) {
		expectEncodedQueryRejected(t, percentEncodeAll(fixtureGitHub), ruleGitHub, fixtureGitHub)
	})
}

// EN: A secret that is encoded in the Library or the Version field only is rejected, and the other field stays clean.
// RU: Секрет, закодированный только в поле Library или Version, отклоняется, а другое поле остается чистым.
func TestCheckQuery_EncodedSecretInLibraryAndVersionRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), hardeningMinFragment, guard.Settings{})
	encoded := "Bearer+" + hardeningToken
	cases := []struct {
		name string
		q    provider.Query
	}{
		{"library", provider.Query{Class: provider.ClassWeb, Text: "web framework", Library: encoded, Version: "v1.9.1", Limit: 3}},
		{"version", provider.Query{Class: provider.ClassWeb, Text: "web framework", Library: "gin", Version: encoded, Limit: 3}},
		{"library percent-encoded", provider.Query{Class: provider.ClassWeb, Text: "docs", Library: percentEncodeAll(fixtureGitLab)}},
		{"version percent-encoded", provider.Query{Class: provider.ClassWeb, Text: "docs", Version: percentEncodeAll(fixtureStripe)}},
	}
	wantRule := []string{ruleBearer, ruleBearer, ruleGitLab, ruleStripe}
	for i, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := g.CheckQuery(t.Context(), c.q)

			requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+wantRule[i])
			assert.NotContains(t, err.Error(), hardeningToken)
		})
	}
}

// EN: The allow-list applies to an encoded value as it does to a fetch URL: the allowed value passes, another one is rejected.
// RU: Список разрешенных применяется к закодированному значению так же, как к URL загрузки: разрешенное значение проходит,
// RU: другое отклоняется.
func TestCheckQuery_AllowlistedEncodedValuePasses(t *testing.T) {
	encodedHash := "token%3D%22" + hardeningHash + "%22"
	encodedOther := "token%3D%22" + hardeningValue + hardeningValue + "%22"
	plain := newGuard(t, newMemSource(), hardeningMinFragment, guard.Settings{})
	allowing := newGuard(t, newMemSource(), hardeningMinFragment, guard.Settings{}, "^da39a3ee5e6b")
	require.Error(t, plain.CheckFetch(t.Context(), encodedHash), "precondition: the hash-like value is a secret without the allow-list")
	require.NoError(t, allowing.CheckFetch(t.Context(), encodedHash), "precondition: the allow-list accepts it in a fetch URL")

	for _, field := range hardeningFields {
		t.Run(field, func(t *testing.T) {
			rejected := plain.CheckQuery(t.Context(), queryWithField(t, field, encodedHash))
			passed := allowing.CheckQuery(t.Context(), queryWithField(t, field, encodedHash))
			other := allowing.CheckQuery(t.Context(), queryWithField(t, field, encodedOther))

			requireViolation(t, rejected, guard.ReasonSecretDetected, "secret-detected:"+ruleGeneric)
			assert.NoError(t, passed, "the allow-listed encoded value passes")
			requireViolation(t, other, guard.ReasonSecretDetected, "secret-detected:"+ruleGeneric)
		})
	}
}

// EN: A clean query with '+' and '%' characters passes in every field, and the query value is not changed by the scan.
// RU: Чистый запрос с символами '+' и '%' проходит в каждом поле, а значение запроса сканированием не изменяется.
func TestCheckQuery_CleanQueryWithPlusAndPercentPasses(t *testing.T) {
	g := newGuard(t, newMemSource(hardeningPath, hardeningSource), hardeningMinFragment, guard.Settings{})
	values := []string{
		"c++ templates and 100% coverage",
		"learn+go+fast",
		"query%20with%20spaces",
		"a%2Bb equals a+b",
		"progress is 50%",
		"Bearer+tokens",
		"token%3Dshort",
	}
	for _, value := range values {
		for _, field := range hardeningFields {
			t.Run(field+" "+value, func(t *testing.T) {
				q := queryWithField(t, field, value)
				before := q

				assert.NoError(t, g.CheckQuery(t.Context(), q))
				assert.Equal(t, before, q)
			})
		}
	}
}

// EN: Control characters of every class in a tracked file name are replaced with U+FFFD in the failure reason and the error.
// RU: Управляющие символы всех классов в имени отслеживаемого файла заменяются на U+FFFD в причине сбоя и в ошибке.
func TestViolation_FragmentPathControlCharactersNeutralised(t *testing.T) {
	cases := []struct {
		name string
		path string
		want string
	}{
		{"nul", "docs/a\x00b.go", "docs/a�b.go"},
		{"c0 escape", "docs/\x1b[31mred.go", "docs/�[31mred.go"},
		{"c0 bell", "docs/a\x07b.go", "docs/a�b.go"},
		{"carriage return", "docs/a\rb.go", "docs/a�b.go"},
		{"delete", "docs/a\x7fb.go", "docs/a�b.go"},
		{"c1 first", "docs/a\u0080b.go", "docs/a�b.go"},
		{"c1 next line", "docs/a\u0085b.go", "docs/a�b.go"},
		{"c1 last", "docs/a\u009fb.go", "docs/a�b.go"},
		{"several", "\x01docs/\x02a\x7f\u0085.go", "�docs/�a��.go"},
		{"clean ascii", "docs/guide.md", "docs/guide.md"},
		{"clean unicode", "docs/руководство.md", "docs/руководство.md"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			v := &guard.Violation{Reason: guard.ReasonCodeFragment, Detail: c.path}

			assert.Equal(t, "code-fragment:"+c.want, v.FailureReason())
			assert.Equal(t, "guard: code-fragment:"+c.want, v.Error())
		})
	}
}

// EN: The rejection of a query that matches a file with control characters in its name carries the neutralised name.
// RU: Отклонение запроса, совпавшего с файлом, в имени которого есть управляющие символы, содержит обезвреженное имя.
func TestCheckQuery_FragmentRejectionReasonHasNoControlCharacters(t *testing.T) {
	cases := []struct{ name, path, want string }{
		{"escape sequence", "docs/\x1b[31mnotes.go", "docs/�[31mnotes.go"},
		{"c1 and delete", "docs/n\u0085o\x7ftes.go", "docs/n�o�tes.go"},
		{"nul", "docs/no\x00tes.go", "docs/no�tes.go"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			g := newGuard(t, newMemSource(c.path, hardeningSource), hardeningMinFragment, guard.Settings{})
			fragment := frag(hardeningSource, 20, 100)

			err := g.CheckQuery(t.Context(), webQuery(fragment))

			requireViolation(t, err, guard.ReasonCodeFragment, "code-fragment:"+c.want)
			assert.Equal(t, -1, strings.IndexFunc(err.Error(), isForbiddenControl), "no raw control character in the error text")
		})
	}
}

// EN: isForbiddenControl reports a C0 control other than newline and tab, DEL or a C1 control.
// RU: isForbiddenControl сообщает об управляющем символе C0, кроме перевода строки и табуляции, о DEL или об управляющем
// RU: символе C1.
func isForbiddenControl(r rune) bool {
	return r < 0x20 && r != '\n' && r != '\t' || r == 0x7f || r >= 0x80 && r <= 0x9f
}

// EN: encodedSpellings returns spellings of a random secret that the fetch scan decodes: fully percent-encoded, with a
// EN: percent-encoded space and with '+' as space.
// RU: encodedSpellings возвращает написания случайного секрета, которые сканирование загрузки декодирует: полностью в
// RU: процентном кодировании, с пробелом в процентном кодировании и с '+' вместо пробела.
func encodedSpellings(rng *rand.Rand) []string {
	token := randomString(rng, alnum, 24+rng.Intn(16))
	var out []string
	for _, gen := range secretGenerators {
		out = append(out, percentEncodeAll(gen.gen(rng)))
	}
	out = append(out,
		"Bearer%20"+token,
		"Bearer+"+token,
		"Authorization:+Bearer+"+token,
		"-----BEGIN+PRIVATE+KEY-----",
		"-----BEGIN%20EC%20PRIVATE%20KEY-----",
		"api_key%3D"+randomString(rng, alnum, 22)+"7a",
	)
	return out
}

// EN: For any secret that CheckFetch rejects in an encoded spelling, CheckQuery of the same string in Text, Library or
// EN: Version is rejected with the same rule id.
// RU: Для любого секрета, который CheckFetch отклоняет в закодированном написании, CheckQuery той же строки в Text, Library
// RU: или Version отклоняется с тем же id правила.
func TestCheckQuery_PropertyEncodedSecretMatchesFetchScan(t *testing.T) {
	rng := rand.New(rand.NewSource(20261016))
	g := newGuard(t, newMemSource(), hardeningMinFragment, guard.Settings{})
	for iteration := range 12 {
		for _, spelling := range encodedSpellings(rng) {
			label := fmt.Sprintf("iteration %d spelling %q", iteration, spelling)
			fetchErr := g.CheckFetch(t.Context(), spelling)
			var want *guard.Violation
			require.ErrorAs(t, fetchErr, &want, label)

			for _, field := range hardeningFields {
				err := g.CheckQuery(t.Context(), queryWithField(t, field, spelling))

				var got *guard.Violation
				require.ErrorAs(t, err, &got, "%s field %s", label, field)
				assert.Equal(t, want.FailureReason(), got.FailureReason(), "%s field %s", label, field)
				assert.NotContains(t, err.Error(), spelling, "%s field %s", label, field)
			}
		}
	}
}

// EN: randomFileName builds a file name from letters, separators, non-ASCII letters and control characters of every class.
// RU: randomFileName строит имя файла из букв, разделителей, букв не из ASCII и управляющих символов всех классов.
func randomFileName(rng *rand.Rand) string {
	pool := []rune("abcdefghijklmnopqrstuvwxyz0123456789/._-")
	pool = append(pool, 'ж', 'я', '語', 'é')
	for r := rune(0); r < 0x20; r++ {
		pool = append(pool, r)
	}
	pool = append(pool, 0x7f)
	for r := rune(0x80); r <= 0x9f; r++ {
		pool = append(pool, r)
	}
	n := 1 + rng.Intn(24)
	name := make([]rune, n)
	for i := range name {
		name[i] = pool[rng.Intn(len(pool))]
	}
	return string(name)
}

// EN: For any tracked file name, FailureReason and Error contain no C0 control other than newline and tab, no DEL and no
// EN: C1 control, and keep the reason prefix.
// RU: Для любого имени отслеживаемого файла FailureReason и Error не содержат управляющих символов C0, кроме перевода
// RU: строки и табуляции, DEL и управляющих символов C1, и сохраняют префикс причины.
func TestViolation_PropertyFailureReasonHasNoControlCharacters(t *testing.T) {
	rng := rand.New(rand.NewSource(20261017))
	for iteration := range 100 {
		name := randomFileName(rng)
		v := &guard.Violation{Reason: guard.ReasonCodeFragment, Detail: name}
		label := fmt.Sprintf("iteration %d name %q", iteration, name)

		reason := v.FailureReason()

		assert.True(t, strings.HasPrefix(reason, "code-fragment:"), label)
		assert.Equal(t, -1, strings.IndexFunc(reason, isForbiddenControl), "%s: reason %q", label, reason)
		assert.Equal(t, -1, strings.IndexFunc(v.Error(), isForbiddenControl), "%s: error %q", label, v.Error())
	}
}
