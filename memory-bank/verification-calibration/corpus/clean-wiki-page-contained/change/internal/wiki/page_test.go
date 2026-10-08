package wiki

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func newStore(t *testing.T) *Store {
	t.Helper()
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "guides"), 0o755); err != nil {
		t.Fatal(err)
	}
	for name, body := range map[string]string{"onboarding.md": "# Onboarding\n", "guides/setup.md": "# Setup\n"} {
		if err := os.WriteFile(filepath.Join(root, name), []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return &Store{Root: root}
}

func TestRead_ReturnsPageContent(t *testing.T) {
	s := newStore(t)
	cases := []struct{ name, content string }{
		{"onboarding", "# Onboarding\n"},
		{"guides/setup", "# Setup\n"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			page, err := s.Read(c.name)
			if err != nil {
				t.Fatal(err)
			}
			if page.Name != c.name || page.Content != c.content {
				t.Fatalf("page = %+v", page)
			}
		})
	}
}

func TestRead_RelativeRoot(t *testing.T) {
	s := newStore(t)
	wd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	rel, err := filepath.Rel(wd, s.Root)
	if err != nil {
		t.Fatal(err)
	}
	page, err := (&Store{Root: rel}).Read("guides/setup")
	if err != nil || page.Content != "# Setup\n" {
		t.Fatalf("page = %+v, err = %v", page, err)
	}
}

func TestRead_MissingPage(t *testing.T) {
	_, err := newStore(t).Read("absent")
	if !errors.Is(err, ErrPageNotFound) {
		t.Fatalf("err = %v, want ErrPageNotFound", err)
	}
}

func TestRead_RejectsNamesOutsideRoot(t *testing.T) {
	s := newStore(t)
	outside := filepath.Join(t.TempDir(), "secret.md")
	if err := os.WriteFile(outside, []byte("secret\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(s.Root, "linked.md")); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"../secret", "/etc/passwd", "guides/../../x", "Guides", "", "linked"} {
		t.Run(name, func(t *testing.T) {
			_, err := s.Read(name)
			if !errors.Is(err, ErrInvalidName) {
				t.Fatalf("err = %v, want ErrInvalidName", err)
			}
		})
	}
}
