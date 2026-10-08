package render

import (
	"errors"
	"testing"
)

func TestCache_RendersOnceAndReuses(t *testing.T) {
	loads := 0
	c := NewCache(func(name string) (string, error) {
		loads++
		return "# " + name, nil
	})
	for i := 0; i < 3; i++ {
		html, err := c.Page("home")
		if err != nil {
			t.Fatal(err)
		}
		if html != "<h1>home</h1>\n" {
			t.Fatalf("html = %q", html)
		}
	}
	if loads != 1 {
		t.Fatalf("loads = %d, want 1", loads)
	}
}

func TestCache_InvalidateReloads(t *testing.T) {
	src := "# v1"
	c := NewCache(func(string) (string, error) { return src, nil })
	if _, err := c.Page("home"); err != nil {
		t.Fatal(err)
	}
	src = "# v2"
	c.Invalidate("home")
	html, err := c.Page("home")
	if err != nil {
		t.Fatal(err)
	}
	if html != "<h1>v2</h1>\n" {
		t.Fatalf("html = %q", html)
	}
}

func TestCache_LoadErrorIsReturnedAndNotCached(t *testing.T) {
	fail := errors.New("boom")
	calls := 0
	c := NewCache(func(string) (string, error) { calls++; return "", fail })
	for i := 0; i < 2; i++ {
		if _, err := c.Page("x"); !errors.Is(err, fail) {
			t.Fatalf("err = %v", err)
		}
	}
	if calls != 2 {
		t.Fatalf("calls = %d, want 2", calls)
	}
}
