package helpers

import "testing"

func TestAlpha(t *testing.T) {
	runCases(t, []string{"one", "two"})
}

func TestBeta(t *testing.T) {
	runCases(t, []string{"three"})
}
