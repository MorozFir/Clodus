package testutil

import "testing"

func TestSelf(t *testing.T) {
	RunCases(t, []string{"x", "y"})
}
