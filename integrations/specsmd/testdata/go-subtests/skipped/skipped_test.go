package skipped

import "testing"

func skipsEarly() bool { return true }

func TestSkippedEarly(t *testing.T) {
	if skipsEarly() {
		t.Skip("skipped before the table loop")
	}
	for _, name := range []string{"a", "b"} {
		t.Run(name, func(t *testing.T) {})
	}
}
