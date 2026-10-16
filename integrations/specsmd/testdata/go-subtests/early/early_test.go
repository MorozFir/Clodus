package early

import "testing"

func failsEarly() bool { return true }

func TestEarly(t *testing.T) {
	if failsEarly() {
		t.Fatal("fails before the table loop")
	}
	for _, name := range []string{"a", "b"} {
		t.Run(name, func(t *testing.T) {})
	}
}
