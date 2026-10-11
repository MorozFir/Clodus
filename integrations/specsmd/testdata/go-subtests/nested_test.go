package gosub

import "testing"

func TestNested(t *testing.T) {
	cases := []string{"case one", "case two"}
	t.Run("lit", func(t *testing.T) {
		for _, name := range cases {
			t.Run(name, func(t *testing.T) {
				if name == "" {
					t.Fatal("empty")
				}
			})
		}
	})
}
