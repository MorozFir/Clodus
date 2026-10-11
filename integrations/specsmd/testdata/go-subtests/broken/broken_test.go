package broken

import "testing"

func TestBroken(t *testing.T) {
	names := []string{"a b", "c d"}
	for _, name := range names {
		t.Run(name, func(t *testing.T) {
			undefinedSymbol(name)
		})
	}
	t.Run(names[0]+"x", func(t *testing.T) {})
}
