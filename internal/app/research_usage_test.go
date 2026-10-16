package app_test

import (
	"encoding/json"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestRun_ResearchUsageJSONThroughTheApplication(t *testing.T) {
	_, code, stdout, stderr := runWith(t, map[string]string{".clodus/config.yaml": researchConfig},
		[]string{"research", "usage", "--json"}, fakeProvider())

	require.Equal(t, 0, code, stderr)
	var report struct {
		Providers []struct {
			Provider string `json:"provider"`
		} `json:"providers"`
	}
	require.NoError(t, json.Unmarshal([]byte(stdout), &report), "stdout: %q", stdout)
	ids := make([]string, 0, len(report.Providers))
	for _, p := range report.Providers {
		ids = append(ids, p.Provider)
	}
	assert.Contains(t, ids, "fake", "the reporter reaches the command through the application graph")
}
