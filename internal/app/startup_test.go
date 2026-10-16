package app_test

import (
	"context"
	"errors"
	"testing"

	"github.com/stretchr/testify/assert"
	"go.uber.org/fx"
)

func TestRun_GraphConstructionFailureExitsWithErrorCode(t *testing.T) {
	code, stdout, stderr := run(t, []string{"version"}, fx.Invoke(func() error { return errors.New("wiring broke") }))

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "error:")
	assert.Contains(t, stderr, "wiring broke")
}

func TestRun_StartHookFailureExitsWithErrorCode(t *testing.T) {
	failing := fx.Invoke(func(lc fx.Lifecycle) {
		lc.Append(fx.Hook{OnStart: func(context.Context) error { return errors.New("start refused") }})
	})

	code, stdout, stderr := run(t, []string{"version"}, failing)

	assert.Equal(t, 1, code)
	assert.Empty(t, stdout)
	assert.Contains(t, stderr, "start refused")
}

func TestRun_StopHookFailureIsReportedButKeepsCommandCode(t *testing.T) {
	failing := fx.Invoke(func(lc fx.Lifecycle) {
		lc.Append(fx.Hook{OnStop: func(context.Context) error { return errors.New("stop refused") }})
	})

	code, stdout, stderr := run(t, []string{"version"}, failing)

	assert.Equal(t, 0, code)
	assert.Contains(t, stdout, "clodus")
	assert.Contains(t, stderr, "stop refused")
}
