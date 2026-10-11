package helpers

import "testing"

func runCases(t *testing.T, names []string) {
	for _, name := range names {
		t.Run(name, func(t *testing.T) {})
	}
}
