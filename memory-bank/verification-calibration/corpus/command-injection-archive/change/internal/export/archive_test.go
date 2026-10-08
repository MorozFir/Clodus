package export

import (
	"archive/tar"
	"compress/gzip"
	"context"
	"errors"
	"io"
	"os"
	"path/filepath"
	"testing"
)

func newExporter(t *testing.T) *Exporter {
	t.Helper()
	root := t.TempDir()
	if err := os.MkdirAll(filepath.Join(root, "team", "pages"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(root, "team", "pages", "home.md"), []byte("# Home\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	return &Exporter{Root: root, OutDir: filepath.Join(t.TempDir(), "out")}
}

func entries(t *testing.T, path string) []string {
	t.Helper()
	f, err := os.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	gz, err := gzip.NewReader(f)
	if err != nil {
		t.Fatal(err)
	}
	r := tar.NewReader(gz)
	var names []string
	for {
		h, err := r.Next()
		if errors.Is(err, io.EOF) {
			return names
		}
		if err != nil {
			t.Fatal(err)
		}
		names = append(names, h.Name)
	}
}

func TestArchive_WritesSpaceArchive(t *testing.T) {
	e := newExporter(t)
	path, err := e.Archive(context.Background(), "team")
	if err != nil {
		t.Fatal(err)
	}
	if path != filepath.Join(e.OutDir, "team.tar.gz") {
		t.Fatalf("path = %s", path)
	}
	names := entries(t, path)
	want := map[string]bool{"team/": true, "team/pages/": true, "team/pages/home.md": true}
	if len(names) != len(want) {
		t.Fatalf("entries = %v", names)
	}
	for _, n := range names {
		if !want[n] {
			t.Fatalf("unexpected entry %s", n)
		}
	}
}

func TestArchive_UnknownSpace(t *testing.T) {
	e := newExporter(t)
	_, err := e.Archive(context.Background(), "missing")
	if !errors.Is(err, ErrUnknownSpace) {
		t.Fatalf("err = %v, want ErrUnknownSpace", err)
	}
	if _, statErr := os.Stat(filepath.Join(e.OutDir, "missing.tar.gz")); !os.IsNotExist(statErr) {
		t.Fatalf("archive written for unknown space")
	}
}
