package guard_test

import (
	"bytes"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: ledgerSource is a tracked file whose lines are far longer than the default fragment length.
// RU: ledgerSource - отслеживаемый файл, строки которого заметно длиннее длины фрагмента по умолчанию.
const ledgerSource = "package ledger\n\n" +
	"func (s *Store) ReconcilePendingEntries(ctx context.Context, batch []Entry, opts ReconcileOptions) (Summary, error) {\n" +
	"\tfor _, entry := range batch {\n\t\tif err := s.applyEntry(ctx, entry, opts.DryRun); err != nil {\n\t\t\treturn Summary{}, err\n\t\t}\n\t}\n}\n"

func TestViolation_FailureReasonForms(t *testing.T) {
	tests := []struct {
		v    *guard.Violation
		want string
	}{
		{v: &guard.Violation{Reason: guard.ReasonLocalOnly}, want: "local-only"},
		{v: &guard.Violation{Reason: guard.ReasonNotAllowed}, want: "not-allowed"},
		{v: &guard.Violation{Reason: guard.ReasonSecretDetected, Detail: "github-token"}, want: "secret-detected:github-token"},
		{v: &guard.Violation{Reason: guard.ReasonCodeFragment, Detail: "internal/x/y.go"}, want: "code-fragment:internal/x/y.go"},
	}
	for _, tt := range tests {
		assert.Equal(t, tt.want, tt.v.FailureReason())
		assert.Equal(t, "guard: "+tt.want, tt.v.Error())
		assert.ErrorIs(t, tt.v, guard.ErrViolation)
	}
	assert.Equal(t, "secret-detected", guard.ReasonSecretDetected)
	assert.Equal(t, "code-fragment", guard.ReasonCodeFragment)
	assert.Equal(t, "local-only", guard.ReasonLocalOnly)
	assert.Equal(t, "not-allowed", guard.ReasonNotAllowed)
}

func TestCheckQuery_SecretRejectedWithRuleID(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	err := g.CheckQuery(t.Context(), webQuery("why does the deploy fail with "+fixtureGitHub+" in the header"))

	v := requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
	assert.Equal(t, ruleGitHub, v.Detail)
}

func TestCheckQuery_ErrorDoesNotEchoSecret(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	err := g.CheckQuery(t.Context(), webQuery("check "+fixtureAWSKeyID+" and "+fixtureStripe))

	require.Error(t, err)
	var v *guard.Violation
	require.ErrorAs(t, err, &v)
	for _, secret := range []string{fixtureAWSKeyID, fixtureStripe, "J4ZQ7XB2MN5PW3RT", "4eC39HqLyjWDarjtT1zdp7dc"} {
		assert.NotContains(t, err.Error(), secret)
		assert.NotContains(t, v.Detail, secret)
		assert.NotContains(t, v.FailureReason(), secret)
	}
	assert.NotContains(t, fmt.Sprintf("%+v %v", err, v), fixtureAWSKeyID)
}

func TestCheckQuery_SecretInLibraryOrVersionRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	t.Run("library", func(t *testing.T) {
		q := provider.Query{Class: provider.ClassDocs, Text: "how to configure", Library: fixtureGitHub}

		requireViolation(t, g.CheckQuery(t.Context(), q), guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
	})
	t.Run("version", func(t *testing.T) {
		q := provider.Query{Class: provider.ClassDocs, Text: "how to configure", Library: "lib", Version: fixtureStripe}

		requireViolation(t, g.CheckQuery(t.Context(), q), guard.ReasonSecretDetected, "secret-detected:"+ruleStripe)
	})
}

func TestCheckQuery_CleanQueryPasses(t *testing.T) {
	g := newGuard(t, newMemSource("a.go", ledgerSource), 80, guard.Settings{})
	queries := []provider.Query{
		webQuery("how do I reconcile ledger entries in Go"),
		{Class: provider.ClassDocs, Text: "http client timeouts", Library: "net/http", Version: "1.24"},
		{Class: provider.ClassCode, Text: ""},
	}

	for _, q := range queries {
		assert.NoError(t, g.CheckQuery(t.Context(), q), "query %+v", q)
	}
	assert.Error(t, g.CheckQuery(t.Context(), webQuery(fixtureGitHub)), "the same guard rejects a secret")
}

func TestCheckQuery_UUIDAndShaLikeTokensDoNotMatchDefaultRules(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})
	texts := []string{
		"object 3f2504e0-4f89-11d3-9a0c-0305e82c3301 is missing",
		"revert da39a3ee5e6b4b0d3255bfef95601890afd80709 please",
		"image digest e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 not found",
		"build 20261010 version v1.24.3 hash 5f3c9a1d",
	}

	for _, text := range texts {
		assert.NoError(t, g.CheckQuery(t.Context(), webQuery(text)), text)
	}
	assert.Error(t, g.CheckQuery(t.Context(), webQuery(texts[0]+" "+fixtureGoogle)))
}

func TestCheckQuery_CodeFragmentRejectedWithPath(t *testing.T) {
	g := newGuard(t, newMemSource("internal/ledger/store.go", ledgerSource, "README.md", "# Ledger\n"), 80, guard.Settings{})
	fragment := frag(ledgerSource, 20, 100)

	err := g.CheckQuery(t.Context(), webQuery("what does this do? "+fragment+" thanks"))

	v := requireViolation(t, err, guard.ReasonCodeFragment, "code-fragment:internal/ledger/store.go")
	assert.Equal(t, "internal/ledger/store.go", v.Detail)
	assert.NotContains(t, err.Error(), "ReconcilePendingEntries", "the fragment is not echoed")
}

func TestCheckQuery_ConfiguredThresholdApplies(t *testing.T) {
	src := newMemSource("store.go", ledgerSource)
	fragment := frag(ledgerSource, 20, 50)
	require.Len(t, fragment, 50)

	short := newGuard(t, src, 30, guard.Settings{})
	long := newGuard(t, src, 80, guard.Settings{})

	requireViolation(t, short.CheckQuery(t.Context(), webQuery(fragment)), guard.ReasonCodeFragment, "code-fragment:store.go")
	assert.NoError(t, long.CheckQuery(t.Context(), webQuery(fragment)), "50 characters are below the default length of 80")
}

func TestCheckQuery_ShortIdentifierPasses(t *testing.T) {
	g := newGuard(t, newMemSource("store.go", ledgerSource), 80, guard.Settings{})

	for _, text := range []string{"ReconcilePendingEntries", "applyEntry ReconcileOptions", "func (s *Store) ReconcilePendingEntries"} {
		assert.NoError(t, g.CheckQuery(t.Context(), webQuery(text)), text)
	}
	assert.Error(t, g.CheckQuery(t.Context(), webQuery(frag(ledgerSource, 10, 90))), "a long fragment of the same file is rejected")
}

func TestCheckQuery_PackageNamePasses(t *testing.T) {
	g := newGuard(t, newMemSource("store.go", ledgerSource), 80, guard.Settings{})

	assert.NoError(t, g.CheckQuery(t.Context(), webQuery("package ledger")))
	assert.NoError(t, g.CheckQuery(t.Context(), webQuery("internal/research/guard")))
	assert.NoError(t, g.CheckQuery(t.Context(), provider.Query{Class: provider.ClassDocs, Text: "ledger", Library: "ledger", Version: "v2"}))
	assert.Error(t, g.CheckQuery(t.Context(), webQuery(frag(ledgerSource, 0, 90))), "the first 90 characters of the file are rejected")
}

func TestCheckQuery_SecretReportedBeforeCodeFragment(t *testing.T) {
	g := newGuard(t, newMemSource("store.go", ledgerSource), 40, guard.Settings{})

	err := g.CheckQuery(t.Context(), webQuery(frag(ledgerSource, 10, 90)+" "+fixtureGitHub))

	requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
}

func TestCheckQuery_FragmentIndexErrorIsReturned(t *testing.T) {
	const cause = "repository is unavailable"
	src := newMemSource("store.go", ledgerSource)
	src.listErr = errors.New(cause)
	var logs bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	g := guard.New(newDetector(t), guard.NewIndex(src, 80), guard.NewPolicy(guard.Settings{}, endpointsOf()), guard.WithLogger(logger))

	err := g.CheckQuery(t.Context(), webQuery(frag(ledgerSource, 10, 90)))

	// EN: An unreadable repository is fail-closed: a reasoned violation without the internal cause; the cause is logged.
	// RU: Нечитаемый репозиторий - fail-closed: violation с причиной без внутренней причины; причина уходит в лог.
	requireViolation(t, err, "guard-unavailable", "guard-unavailable")
	assert.NotContains(t, err.Error(), cause)
	assert.Contains(t, logs.String(), cause)
}

func TestCheckFetch_SecretInQueryStringRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	err := g.CheckFetch(t.Context(), "https://api.example.test/v1/items?page=2&access_token="+fixtureGitHub)

	v := requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
	assert.NotContains(t, err.Error(), fixtureGitHub)
	assert.NotContains(t, v.Detail, "A1b2C3d4")
}

func TestCheckFetch_SecretInUserinfoRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	err := g.CheckFetch(t.Context(), fixtureURLCreds)

	requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+ruleURLCreds)
	assert.NotContains(t, err.Error(), "Pa55w0rdZ9q")
}

func TestCheckFetch_SecretInFragmentRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	err := g.CheckFetch(t.Context(), "https://docs.example.test/guide#key="+fixtureStripe)

	requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+ruleStripe)
}

func TestCheckFetch_SecretPercentEncodedRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})
	var encoded strings.Builder
	for _, b := range []byte(fixtureGitHub) {
		fmt.Fprintf(&encoded, "%%%02X", b)
	}
	target := "https://api.example.test/v1?token=" + encoded.String()
	require.NotContains(t, target, "ghp_", "the secret is hidden by percent-encoding")
	decoded, err := url.QueryUnescape(encoded.String())
	require.NoError(t, err)
	require.Equal(t, fixtureGitHub, decoded)

	got := g.CheckFetch(t.Context(), target)

	requireViolation(t, got, guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
}

func TestCheckFetch_MalformedPercentEncodingStillScansRaw(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	err := g.CheckFetch(t.Context(), "https://api.example.test/v1?bad=%zz%&key="+fixtureGitHub)

	requireViolation(t, err, guard.ReasonSecretDetected, "secret-detected:"+ruleGitHub)
	assert.NoError(t, g.CheckFetch(t.Context(), "https://api.example.test/v1?bad=%zz%"), "a malformed escape without a secret is not a violation")
}

func TestCheckFetch_CleanURLPasses(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{})

	for _, target := range []string{
		"https://example.test/docs/guide?page=2&lang=en#section",
		"https://github.com/MorozFir/clodus/blob/main/README.md",
		"http://example.test/",
	} {
		assert.NoError(t, g.CheckFetch(t.Context(), target), target)
	}
	assert.Error(t, g.CheckFetch(t.Context(), "https://example.test/?k="+fixtureGitLab), "the same guard rejects a secret")
}

func TestCheckFetch_LocalOnlyRejected(t *testing.T) {
	g := newGuard(t, newMemSource(), 80, guard.Settings{LocalOnly: true})

	for _, target := range []string{"https://example.test/page", "http://127.0.0.1:8080/page", "http://192.168.1.5/internal"} {
		requireViolation(t, g.CheckFetch(t.Context(), target), guard.ReasonLocalOnly, "local-only")
	}
	requireViolation(t, g.CheckFetch(t.Context(), "https://example.test/?k="+fixtureGitHub), guard.ReasonLocalOnly, "local-only")
}
