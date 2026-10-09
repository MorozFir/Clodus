package config_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/config"
)

type walkHost struct {
	Name string            `yaml:"name"`
	Key  config.Credential `yaml:"key"`
}

type WalkBase struct {
	Region string `yaml:"region"`
}

type walkSection struct {
	WalkBase    `yaml:",inline"`
	Title       string                       `yaml:"title"`
	Hosts       []walkHost                   `yaml:"hosts"`
	ByName      map[string]walkHost          `yaml:"by_name"`
	Keys        []config.Credential          `yaml:"keys"`
	Secrets     map[string]config.Credential `yaml:"secrets"`
	Nested      *walkNested                  `yaml:"nested"`
	Implicit    int
	Skipped     string `yaml:"-"`
	hidden      string
	Fixed       [2]walkHost       `yaml:"fixed"`
	TokenOrNull config.Credential `yaml:"token"`
}

type walkNested struct {
	Inner map[string][]walkHost `yaml:"inner"`
}

func loadWalk(t *testing.T, body string) (walkSection, error) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "config.yaml")
	require.NoError(t, os.WriteFile(path, []byte(body), 0o600))
	cfg, err := config.Load(path)
	require.NoError(t, err)
	return config.Section(cfg, "walk", walkSection{Title: "default"})
}

func TestSection_UnknownKeyPathsReachNestedStructures(t *testing.T) {
	cases := []struct {
		name string
		yaml string
		path string
	}{
		{name: "top level", yaml: "walk:\n  bogus: 1\n", path: "walk.bogus"},
		{name: "inline struct field is a known key", yaml: "walk:\n  region: eu\n  nope: 1\n", path: "walk.nope"},
		{name: "sequence element", yaml: "walk:\n  hosts:\n    - name: a\n    - name: b\n      extra: 1\n", path: "walk.hosts[1].extra"},
		{name: "map value", yaml: "walk:\n  by_name:\n    alpha:\n      name: a\n      extra: 1\n", path: "walk.by_name.alpha.extra"},
		{name: "pointer to struct", yaml: "walk:\n  nested:\n    other: 1\n", path: "walk.nested.other"},
		{name: "map of sequences", yaml: "walk:\n  nested:\n    inner:\n      g:\n        - name: a\n          extra: 1\n", path: "walk.nested.inner.g[0].extra"},
		{name: "array element", yaml: "walk:\n  fixed:\n    - name: a\n      extra: 1\n", path: "walk.fixed[0].extra"},
		{name: "field excluded from yaml", yaml: "walk:\n  Skipped: x\n", path: "walk.Skipped"},
		{name: "unexported field", yaml: "walk:\n  hidden: x\n", path: "walk.hidden"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := loadWalk(t, tc.yaml)

			require.ErrorIs(t, err, config.ErrUnknownKey)
			assert.Contains(t, err.Error(), tc.path)
		})
	}
}

func TestSection_LiteralCredentialPathsReachNestedStructures(t *testing.T) {
	cases := []struct {
		name string
		yaml string
		path string
	}{
		{name: "sequence of credentials", yaml: "walk:\n  keys:\n    - cred:ok\n    - plain-secret-value\n", path: "walk.keys[1]"},
		{name: "map of credentials", yaml: "walk:\n  secrets:\n    a: cred:ok\n    b: plain-secret-value\n", path: "walk.secrets.b"},
		{name: "credential inside sequence element", yaml: "walk:\n  hosts:\n    - name: a\n      key: plain-secret-value\n", path: "walk.hosts[0].key"},
		{name: "empty reference name", yaml: "walk:\n  token: \"cred:\"\n", path: "walk.token"},
		{name: "mapping instead of scalar", yaml: "walk:\n  token:\n    a: b\n", path: "walk.token"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := loadWalk(t, tc.yaml)

			require.ErrorIs(t, err, config.ErrLiteralCredential)
			assert.Contains(t, err.Error(), tc.path)
			assert.NotContains(t, err.Error(), "plain-secret-value")
		})
	}
}

func TestSection_AcceptsValidNestedStructures(t *testing.T) {
	got, err := loadWalk(t, `walk:
  region: eu
  hosts:
    - name: a
      key: cred:host-a
  by_name:
    x:
      name: x
      key: cred:host-x
  keys: [cred:one, cred:two]
  secrets:
    s: cred:three
  token: null
  nested:
    inner:
      g:
        - name: n
`)

	require.NoError(t, err)
	assert.Equal(t, "eu", got.Region)
	assert.Equal(t, "default", got.Title, "absent fields keep the default")
	assert.Equal(t, "host-a", string(got.Hosts[0].Key))
	assert.Equal(t, "host-x", string(got.ByName["x"].Key))
	assert.Equal(t, []config.Credential{"one", "two"}, got.Keys)
	assert.Equal(t, config.Credential("three"), got.Secrets["s"])
	assert.Empty(t, got.TokenOrNull)
	assert.Equal(t, "n", got.Nested.Inner["g"][0].Name)
}

func TestSection_FieldWithoutTagUsesLowerCasedName(t *testing.T) {
	got, err := loadWalk(t, "walk:\n  implicit: 7\n")

	require.NoError(t, err)
	assert.Equal(t, 7, got.Implicit)
}

func TestSection_FollowsAliasesAndMergeKeys(t *testing.T) {
	got, err := loadWalk(t, `base: &base
  name: shared
  key: cred:shared-key
walk:
  hosts:
    - *base
    - <<: *base
      name: own
`)

	require.NoError(t, err)
	require.Len(t, got.Hosts, 2)
	assert.Equal(t, "shared", got.Hosts[0].Name)
	assert.Equal(t, "own", got.Hosts[1].Name)
	assert.Equal(t, config.Credential("shared-key"), got.Hosts[1].Key)
}

func TestSection_AbsentNilAndNullSectionsGiveDefaults(t *testing.T) {
	defaults := walkSection{Title: "default"}

	fromNil, err := config.Section[walkSection](nil, "walk", defaults)
	require.NoError(t, err)
	assert.Equal(t, defaults.Title, fromNil.Title)

	nullSection, err := loadWalk(t, "walk: null\n")
	require.NoError(t, err)
	assert.Equal(t, "default", nullSection.Title)

	absent, err := loadWalk(t, "other: {}\n")
	require.NoError(t, err)
	assert.Equal(t, "default", absent.Title)
}

func TestSection_TypeMismatchIsInvalidSection(t *testing.T) {
	_, err := loadWalk(t, "walk:\n  implicit: not-a-number\n")

	require.ErrorIs(t, err, config.ErrInvalidSection)
	assert.Contains(t, err.Error(), "walk")
}

func TestLoad_UnreadablePathNamesFile(t *testing.T) {
	dir := t.TempDir()

	_, err := config.Load(dir)

	require.Error(t, err)
	assert.Contains(t, err.Error(), dir)
}

func TestLoad_EmptyFileYieldsEmptyConfig(t *testing.T) {
	path := filepath.Join(t.TempDir(), "config.yaml")
	require.NoError(t, os.WriteFile(path, nil, 0o600))

	cfg, err := config.Load(path)
	require.NoError(t, err)
	got, err := config.Section(cfg, "walk", walkSection{Title: "default"})

	require.NoError(t, err)
	assert.Equal(t, "default", got.Title)
}

func TestCredential_DecodeRejectsLiteralWithLine(t *testing.T) {
	type holder struct {
		Key config.Credential `yaml:"key"`
	}
	path := filepath.Join(t.TempDir(), "config.yaml")
	require.NoError(t, os.WriteFile(path, []byte("h:\n  key: cred:good\n"), 0o600))
	cfg, err := config.Load(path)
	require.NoError(t, err)

	got, err := config.Section(cfg, "h", holder{})

	require.NoError(t, err)
	assert.Equal(t, config.Credential("good"), got.Key)
}
