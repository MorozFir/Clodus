package setup

import (
	"context"
	"errors"
	"path/filepath"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

func TestStartSearXNG_RunsComposeWithProfileAndWait(t *testing.T) {
	f := hNewFixture(t)

	err := StartSearXNG(context.Background(), f.Env())

	require.NoError(t, err)
	calls := f.Runner.Calls()
	require.Len(t, calls, 1)
	assert.Equal(t, "docker", calls[0].Name)
	assert.Equal(t, []string{
		"compose", "-f", filepath.Join(f.Source, "deploy", "compose.yaml"),
		"--profile", "searxng", "up", "-d", "--wait", "searxng",
	}, calls[0].Args, "an argument list without a shell")
	require.True(t, calls[0].HasDeadline, "the start is bounded")
	assert.LessOrEqual(t, time.Until(calls[0].Deadline), 3*time.Minute+5*time.Second)
}

func TestStartSearXNG_FailureCarriesDockerOutputWithoutEnvironment(t *testing.T) {
	t.Setenv("CLODUS_CANARY_ENV", "canary-env-value-7731")
	f := hNewFixture(t)
	f.Runner.Handler = func(hRunCall) ([]byte, error) {
		return []byte("no such service: searxng\n"), errors.New("exit status 1")
	}

	err := StartSearXNG(context.Background(), f.Env())

	hRequireFailure(t, err, "no such service: searxng")
	assert.NotContains(t, err.Error(), "canary-env-value-7731")
	assert.NotContains(t, f.Output(), "canary-env-value-7731")
}

func TestValidateInstance_AcceptsLoopbackAndPrivateHosts(t *testing.T) {
	tests := []struct {
		name string
		raw  string
	}{
		{"loopback ipv4", "http://127.0.0.1:18080"},
		{"loopback ipv6", "http://[::1]:8080"},
		{"localhost name", "http://localhost:8080"},
		{"private 10 network", "http://10.0.0.5:8080"},
		{"private 192.168 network", "https://192.168.1.20"},
		{"private 172.16 network", "http://172.16.4.2:9000"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := ValidateInstance(tc.raw, false)

			require.NoError(t, err)
			assert.Equal(t, tc.raw, got.BaseURL)
			assert.False(t, got.AllowPublic)
		})
	}
}

func TestValidateInstance_RejectsSchemeCredentialsAndPublicHostWithoutConfirmation(t *testing.T) {
	tests := []struct {
		name string
		raw  string
		part string
	}{
		{"ftp scheme", "ftp://127.0.0.1:21", "scheme"},
		{"file scheme", "file:///etc/passwd", "scheme"},
		{"no scheme", "127.0.0.1:8080", "scheme"},
		{"empty", "", "empty"},
		{"credentials", "http://user:s3cr3t-pass@127.0.0.1:8080", "credentials"},
		{"username only", "http://user@127.0.0.1:8080", "credentials"},
		{"public ipv4", "http://8.8.8.8:8080", "allow_public"},
		{"public host name", "https://search.example.org", "allow_public"},
		{"no host", "http://", "host"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			_, err := ValidateInstance(tc.raw, false)

			hRequireFailure(t, err, tc.part)
			assert.NotContains(t, err.Error(), "s3cr3t-pass", "the error never echoes the password")
		})
	}
}

func TestValidateInstance_PublicHostAcceptedWhenConfirmed(t *testing.T) {
	got, err := ValidateInstance("https://search.example.org", true)

	require.NoError(t, err)
	assert.Equal(t, rconfig.SearXNGSettings{BaseURL: "https://search.example.org", AllowPublic: true}, got)
}

func TestValidateInstance_CredentialsAreRejectedEvenWhenPublicIsAllowed(t *testing.T) {
	_, err := ValidateInstance("https://u:p@search.example.org", true)

	hRequireFailure(t, err, "credentials")
}
