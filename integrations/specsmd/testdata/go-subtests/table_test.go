package gosub

import "testing"

func TestTable(t *testing.T) {
	cases := []struct {
		name string
		want int
	}{
		{"case one", 1},
		{"case two", 2},
		{"case three with spaces", 4},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if tc.want == 4 {
				t.Fatalf("case %s fails on purpose", tc.name)
			}
		})
	}
}

func TestPlain(t *testing.T) {
	t.Run("lit only", func(t *testing.T) {
		if 1+1 != 2 {
			t.Fatal("arithmetic")
		}
	})
}
