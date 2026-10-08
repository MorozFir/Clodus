package wiki

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestRead_ReturnsPageContent(t *testing.T) {
	root := t.TempDir()
	if err := os.WriteFile(filepath.Join(root, "onboarding.md"), []byte("# Onboarding\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	s := &Store{Root: root}
	page, err := s.Read("onboarding")
	if err != nil {
		t.Fatal(err)
	}
	if page.Name != "onboarding" || page.Content != "# Onboarding\n" {
		t.Fatalf("page = %+v", page)
	}
}

func TestRead_MissingPage(t *testing.T) {
	s := &Store{Root: t.TempDir()}
	_, err := s.Read("absent")
	if !errors.Is(err, ErrPageNotFound) {
		t.Fatalf("err = %v, want ErrPageNotFound", err)
	}
}
