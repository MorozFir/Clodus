package provider_test

import (
	"fmt"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
)

func TestRateLimitError_SatisfiesErrRateLimited(t *testing.T) {
	err := fmt.Errorf("search: %w", &provider.RateLimitError{RetryAfter: 3 * time.Second})

	assert.ErrorIs(t, err, provider.ErrRateLimited)
	assert.NotErrorIs(t, err, provider.ErrQuotaExhausted)
	var limited *provider.RateLimitError
	require.ErrorAs(t, err, &limited)
	assert.Equal(t, 3*time.Second, limited.RetryAfter)
	assert.NotEmpty(t, limited.Error())
}
