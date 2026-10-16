package cli_test

import (
	"errors"
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/MorozFir/clodus/internal/cli"
)

func TestUsageError_ErrorReturnsMessage(t *testing.T) {
	err := &cli.UsageError{Msg: "nothing to do: pass --check"}

	assert.Equal(t, "nothing to do: pass --check", err.Error())
}

func TestExitCode_MapsErrorsToProcessCodes(t *testing.T) {
	cases := []struct {
		name string
		err  error
		want int
	}{
		{name: "nil is success", err: nil, want: cli.ExitOK},
		{name: "usage error", err: &cli.UsageError{Msg: "bad call"}, want: cli.ExitUsage},
		{name: "wrapped usage error", err: fmt.Errorf("run: %w", &cli.UsageError{Msg: "bad call"}), want: cli.ExitUsage},
		{name: "cobra unknown command", err: errors.New(`unknown command "x" for "clodus"`), want: cli.ExitUsage},
		{name: "cobra unknown flag", err: errors.New("unknown flag: --bogus"), want: cli.ExitUsage},
		{name: "cobra unknown shorthand", err: errors.New("unknown shorthand flag: 'z' in -z"), want: cli.ExitUsage},
		{name: "cobra missing flag argument", err: errors.New("flag needs an argument: --x"), want: cli.ExitUsage},
		{name: "cobra invalid argument", err: errors.New(`invalid argument "x" for "--n"`), want: cli.ExitUsage},
		{name: "cobra argument count", err: errors.New("accepts 0 arg(s), received 1"), want: cli.ExitUsage},
		{name: "cobra required arguments", err: errors.New("requires at least 1 arg(s)"), want: cli.ExitUsage},
		{name: "generic failure", err: errors.New("disk is full"), want: cli.ExitError},
		{name: "usage text inside a longer message is not a usage error", err: errors.New("failed: unknown flag"), want: cli.ExitError},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			assert.Equal(t, tc.want, cli.ExitCode(tc.err))
		})
	}
}

func TestIsUsage_ReportsInvocationErrorsOnly(t *testing.T) {
	assert.True(t, cli.IsUsage(&cli.UsageError{Msg: "x"}))
	assert.True(t, cli.IsUsage(fmt.Errorf("outer: %w", &cli.UsageError{Msg: "x"})))
	assert.False(t, cli.IsUsage(errors.New("io failure")))
}

func TestExitCodes_AreZeroOneTwo(t *testing.T) {
	assert.Equal(t, 0, cli.ExitOK)
	assert.Equal(t, 1, cli.ExitError)
	assert.Equal(t, 2, cli.ExitUsage)
}
