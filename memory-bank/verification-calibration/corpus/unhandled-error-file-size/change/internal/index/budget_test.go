package index

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func writeFiles(t *testing.T, sizes ...int) []string {
	t.Helper()
	dir := t.TempDir()
	var paths []string
	for i, n := range sizes {
		p := filepath.Join(dir, "f"+string(rune('a'+i))+".md")
		if err := os.WriteFile(p, make([]byte, n), 0o644); err != nil {
			t.Fatal(err)
		}
		paths = append(paths, p)
	}
	return paths
}

func TestTotalSize_SumsFiles(t *testing.T) {
	if got := TotalSize(writeFiles(t, 10, 20, 30)); got != 60 {
		t.Fatalf("TotalSize = %d, want 60", got)
	}
}

func TestCheckBudget_Limit(t *testing.T) {
	cases := []struct {
		name  string
		sizes []int
		limit int64
		want  error
	}{
		{"under", []int{10, 20}, 40, nil},
		{"equal", []int{20, 20}, 40, nil},
		{"over", []int{30, 20}, 40, ErrBudgetExceeded},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := CheckBudget(Limits{MaxBytes: c.limit}, writeFiles(t, c.sizes...))
			if !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
		})
	}
}
