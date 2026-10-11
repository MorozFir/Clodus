package testutil

import "testing"

func RunCases(t *testing.T, names []string) {
	for _, name := range names {
		t.Run(name, func(t *testing.T) {})
	}
}
