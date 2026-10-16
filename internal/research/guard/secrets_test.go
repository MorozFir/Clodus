package guard_test

import (
	"regexp"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
)

func compileAll(t *testing.T, patterns []string) []*regexp.Regexp {
	t.Helper()
	out := make([]*regexp.Regexp, 0, len(patterns))
	for _, p := range patterns {
		out = append(out, regexp.MustCompile(p))
	}
	return out
}

// EN: expectRuleFlags checks that the rule with the id flags the fixture when it is the only rule, and that the whole
// EN: default set flags the same text with some default rule id.
// RU: expectRuleFlags проверяет, что правило с заданным id срабатывает на образец, будучи единственным, и что весь набор
// RU: по умолчанию срабатывает на тот же текст с некоторым id правила по умолчанию.
func expectRuleFlags(t *testing.T, id, fixture string) {
	t.Helper()
	single := guard.NewDetector([]guard.Rule{ruleByID(t, id)}, nil)

	got, found := single.Scan("please look at this: " + fixture + " and tell me more")

	assert.True(t, found, "rule %s flags its fixture", id)
	assert.Equal(t, id, got)
	full, foundFull := newDetector(t).Scan(fixture)
	assert.True(t, foundFull, "the default set flags the fixture of %s", id)
	assert.Contains(t, defaultRuleIDs, full)
}

func TestDetector_FlagsEachDefaultRule(t *testing.T) {
	t.Run("aws access key id", func(t *testing.T) { expectRuleFlags(t, ruleAWSKeyID, fixtureAWSKeyID) })
	t.Run("aws secret access key", func(t *testing.T) { expectRuleFlags(t, ruleAWSSecret, fixtureAWSSecret) })
	t.Run("github token", func(t *testing.T) { expectRuleFlags(t, ruleGitHub, fixtureGitHub) })
	t.Run("gitlab token", func(t *testing.T) { expectRuleFlags(t, ruleGitLab, fixtureGitLab) })
	t.Run("slack token", func(t *testing.T) { expectRuleFlags(t, ruleSlack, fixtureSlack) })
	t.Run("google api key", func(t *testing.T) { expectRuleFlags(t, ruleGoogle, fixtureGoogle) })
	t.Run("stripe key", func(t *testing.T) { expectRuleFlags(t, ruleStripe, fixtureStripe) })
	t.Run("jwt", func(t *testing.T) { expectRuleFlags(t, ruleJWT, fixtureJWT) })
	t.Run("private key block header", func(t *testing.T) { expectRuleFlags(t, rulePrivate, fixturePrivateKey) })
	t.Run("generic secret assignment", func(t *testing.T) { expectRuleFlags(t, ruleGeneric, fixtureGeneric) })
	t.Run("bearer token", func(t *testing.T) { expectRuleFlags(t, ruleBearer, fixtureBearer) })
	t.Run("url with embedded credentials", func(t *testing.T) { expectRuleFlags(t, ruleURLCreds, fixtureURLCreds) })
}

func TestDefaultRules_IDsAreUniqueAndCompiled(t *testing.T) {
	rules := guard.DefaultRules()

	require.NotEmpty(t, rules)
	seen := map[string]bool{}
	var ids []string
	for _, rule := range rules {
		assert.NotEmpty(t, rule.ID)
		assert.NotNil(t, rule.Pattern, "rule %s has a compiled pattern", rule.ID)
		assert.False(t, seen[rule.ID], "rule id %s is unique", rule.ID)
		seen[rule.ID] = true
		ids = append(ids, rule.ID)
	}
	assert.Subset(t, ids, defaultRuleIDs, "the gitleaks-style set covers every documented kind of secret")
}

func TestDetector_ReportsRuleIDOnly(t *testing.T) {
	text := "deploy with " + fixtureGitHub + " now"

	id, found := newDetector(t).Scan(text)

	require.True(t, found)
	assert.Equal(t, ruleGitHub, id)
	assert.NotContains(t, id, strings.TrimPrefix(fixtureGitHub, "ghp_"), "the id does not carry the matched text")
	assert.NotContains(t, id, fixtureGitHub)
}

func TestDetector_CleanTextIsNotFlagged(t *testing.T) {
	clean := []string{
		"",
		"how do I parse a YAML file in Go",
		"error handling in the router package",
		"commit 5f3c9a1d7b2e4f60a8c1d3e5f7091a2b3c4d5e6f",
		"id 3f2504e0-4f89-11d3-9a0c-0305e82c3301",
		"sha256 e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
		"what is the bearer authentication scheme",
	}
	d := newDetector(t)

	hits := 0
	for _, text := range clean {
		if _, found := d.Scan(text); found {
			hits++
		}
	}

	_, flagged := d.Scan(fixtureGitHub)
	assert.True(t, flagged, "the same detector flags a real token")
	assert.Zero(t, hits, "ordinary text, UUIDs and hashes are not flagged")
}

func TestDetector_FindsSecretInMultilineText(t *testing.T) {
	text := "first line\nsecond line with config\n  " + fixtureAWSKeyID + "\nlast line"

	id, found := newDetector(t).Scan(text)

	assert.True(t, found)
	assert.Equal(t, ruleAWSKeyID, id)
}

func TestDetector_AllowlistSuppressesMatchingToken(t *testing.T) {
	text := "the build prints " + fixtureHashAssignment + " in its log"

	withoutAllow, foundWithout := newDetector(t).Scan(text)
	withAllow, foundWith := newDetector(t, "[0-9a-f]{40}").Scan(text)

	require.True(t, foundWithout, "a hash-like value in an assignment is a false positive of the generic rule")
	assert.Equal(t, ruleGeneric, withoutAllow)
	assert.False(t, foundWith, "the documented allow-list pattern suppresses it, got %q", withAllow)
}

func TestDetector_AllowlistDoesNotSuppressOtherSecret(t *testing.T) {
	d := newDetector(t, "[0-9a-f]{40}")

	_, hashFound := d.Scan(fixtureHashAssignment)
	id, tokenFound := d.Scan(fixtureHashAssignment + " and " + fixtureGitHub)
	genericID, genericFound := d.Scan(fixtureGeneric)

	assert.False(t, hashFound, "the allow-listed token alone is ignored")
	require.True(t, tokenFound, "a real secret next to an allow-listed token is still found")
	assert.Equal(t, ruleGitHub, id)
	require.True(t, genericFound, "a secret that does not match the pattern is still found")
	assert.Equal(t, ruleGeneric, genericID)
}
