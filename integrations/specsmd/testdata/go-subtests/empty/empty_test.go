package empty

import "testing"

func TestEmptyTable(t *testing.T) {
	for _, name := range []string{} {
		t.Run(name, func(t *testing.T) {})
	}
}
