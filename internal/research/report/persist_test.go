package report_test

import (
	"context"
	"encoding/json"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"unicode/utf8"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"

	"github.com/MorozFir/clodus/internal/research/report"
)

type frontmatter struct {
	Question  string   `yaml:"question"`
	Created   string   `yaml:"created"`
	Providers []string `yaml:"providers"`
	Cost      struct {
		Amount   float64 `yaml:"amount"`
		Currency string  `yaml:"currency"`
	} `yaml:"cost"`
}

// EN: splitFile splits a saved file into its frontmatter block and the body that follows it.
// RU: splitFile делит сохраненный файл на блок frontmatter и следующее за ним тело.
func splitFile(t *testing.T, content string) (frontmatter, string) {
	t.Helper()
	require.True(t, strings.HasPrefix(content, "---\n"), "the file starts with a frontmatter block")
	rest := content[len("---\n"):]
	end := strings.Index(rest, "\n---\n")
	require.GreaterOrEqual(t, end, 0, "the frontmatter block is closed")
	var fm frontmatter
	require.NoError(t, yaml.Unmarshal([]byte(rest[:end+1]), &fm))
	return fm, strings.TrimPrefix(rest[end+len("\n---\n"):], "\n")
}

func readFile(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path) //nolint:gosec // G304: the path is inside a test directory.
	require.NoError(t, err)
	return string(data)
}

func saveDir(t *testing.T) string {
	t.Helper()
	return filepath.Join(t.TempDir(), "memory-bank", "research")
}

func mdFiles(t *testing.T, dir string) []string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	require.NoError(t, err)
	names := make([]string, 0, len(entries))
	for _, e := range entries {
		names = append(names, e.Name())
	}
	return names
}

func TestSave_WritesFrontmatterAndMarkdownBody(t *testing.T) {
	dir := saveDir(t)
	r := sampleReport()

	path, err := report.Save(context.Background(), r, report.SaveOptions{Dir: dir})

	require.NoError(t, err)
	assert.Equal(t, filepath.Join(dir, "how-does-context-cancellation-propagate-in-go.md"), path)
	fm, body := splitFile(t, readFile(t, path))
	assert.Equal(t, r.Question, fm.Question)
	assert.Equal(t, r.Created, fm.Created)
	assert.Equal(t, r.Providers, fm.Providers)
	assert.InDelta(t, r.EstimatedCost.Amount, fm.Cost.Amount, 1e-12)
	assert.Equal(t, r.EstimatedCost.Currency, fm.Cost.Currency)
	rendered, err := report.Render(r)
	require.NoError(t, err)
	assert.Equal(t, rendered, body, "the body is the Markdown form of the report")
}

func TestSave_CreatesMissingDirectories(t *testing.T) {
	dir := saveDir(t)
	require.NoDirExists(t, dir)

	path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir})

	require.NoError(t, err)
	assert.DirExists(t, dir)
	assert.FileExists(t, path)
}

func TestSave_FrontmatterKeepsHostileQuestionIntact(t *testing.T) {
	dir := saveDir(t)
	r := hostileReport()

	path, err := report.Save(context.Background(), r, report.SaveOptions{Dir: dir})

	require.NoError(t, err)
	fm, _ := splitFile(t, readFile(t, path))
	assert.Equal(t, r.Question, fm.Question)
	assert.Equal(t, r.Providers, fm.Providers)
	assert.Equal(t, r.Created, fm.Created)
}

func TestSave_UsesExplicitSlug(t *testing.T) {
	dir := saveDir(t)

	path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir, Slug: "context-cancel-2"})

	require.NoError(t, err)
	assert.Equal(t, filepath.Join(dir, "context-cancel-2.md"), path)
	assert.Equal(t, []string{"context-cancel-2.md"}, mdFiles(t, dir))
}

func TestSave_DerivesSlugFromQuestion(t *testing.T) {
	slugOf := func(t *testing.T, question string) string {
		t.Helper()
		r := sampleReport()
		r.Question = question
		dir := saveDir(t)
		path, err := report.Save(context.Background(), r, report.SaveOptions{Dir: dir})
		require.NoError(t, err)
		require.Equal(t, dir, filepath.Dir(path))
		return strings.TrimSuffix(filepath.Base(path), ".md")
	}
	t.Run("punctuation becomes hyphens", func(t *testing.T) {
		assert.Equal(t, "how-does-go-s-context-cancel-work", slugOf(t, "How does Go's context cancel work?"))
	})
	t.Run("edges are trimmed", func(t *testing.T) {
		assert.Equal(t, "hello-world", slugOf(t, "  ...Hello,   World!!!  "))
	})
	t.Run("digits are kept", func(t *testing.T) {
		assert.Equal(t, "http-2-vs-http-3", slugOf(t, "HTTP/2 vs HTTP/3"))
	})
	t.Run("non-latin letters are kept", func(t *testing.T) {
		assert.Equal(t, "как-работает-контекст", slugOf(t, "Как работает контекст?"))
	})
	t.Run("question without letters falls back", func(t *testing.T) {
		assert.Equal(t, "report", slugOf(t, "?!... ---"))
	})
	t.Run("long question is cut at sixty characters", func(t *testing.T) {
		slug := slugOf(t, strings.Repeat("abcdefghi ", 20))

		assert.LessOrEqual(t, utf8.RuneCountInString(slug), 60)
		assert.True(t, strings.HasPrefix(slug, "abcdefghi-abcdefghi-abcdefghi-"))
		assert.False(t, strings.HasSuffix(slug, "-"), "no hyphen is left at the cut")
	})
	t.Run("long non-latin question is cut by characters", func(t *testing.T) {
		slug := slugOf(t, strings.Repeat("я", 200))

		assert.Equal(t, 60, utf8.RuneCountInString(slug))
	})
	t.Run("path characters never reach the name", func(t *testing.T) {
		slug := slugOf(t, "../../etc/passwd and a\\b")

		assert.Equal(t, "etc-passwd-and-a-b", slug)
	})
}

func TestSave_RejectsInvalidExplicitSlug(t *testing.T) {
	reject := func(t *testing.T, slug string) {
		t.Helper()
		dir := saveDir(t)

		path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir, Slug: slug})

		requireFailure(t, err)
		assert.ErrorIs(t, err, report.ErrInvalidSlug)
		assert.Empty(t, path)
		assert.NoDirExists(t, dir, "nothing is created for a rejected slug")
	}
	t.Run("path separator", func(t *testing.T) { reject(t, "a/b") })
	t.Run("parent traversal", func(t *testing.T) { reject(t, "../evil") })
	t.Run("only dots", func(t *testing.T) { reject(t, "..") })
	t.Run("backslash", func(t *testing.T) { reject(t, `a\b`) })
	t.Run("uppercase", func(t *testing.T) { reject(t, "Report") })
	t.Run("leading hyphen", func(t *testing.T) { reject(t, "-report") })
	t.Run("space", func(t *testing.T) { reject(t, "my report") })
	t.Run("extension", func(t *testing.T) { reject(t, "report.md") })
	t.Run("non-ascii letters", func(t *testing.T) { reject(t, "отчет") })
	t.Run("null byte", func(t *testing.T) { reject(t, "a\x00b") })
}

func TestSave_ExistingFileGetsNumericSuffix(t *testing.T) {
	dir := saveDir(t)
	first := sampleReport()
	second := sampleReport()
	second.ShortAnswer = "A different short answer."
	third := sampleReport()
	third.ShortAnswer = "A third short answer."

	p1, err := report.Save(context.Background(), first, report.SaveOptions{Dir: dir, Slug: "topic"})
	require.NoError(t, err)
	p2, err := report.Save(context.Background(), second, report.SaveOptions{Dir: dir, Slug: "topic"})
	require.NoError(t, err)
	p3, err := report.Save(context.Background(), third, report.SaveOptions{Dir: dir, Slug: "topic"})
	require.NoError(t, err)

	assert.Equal(t, filepath.Join(dir, "topic.md"), p1)
	assert.Equal(t, filepath.Join(dir, "topic-2.md"), p2)
	assert.Equal(t, filepath.Join(dir, "topic-3.md"), p3)
	for path, want := range map[string]report.Report{p1: first, p2: second, p3: third} {
		loaded, err := report.Load(path)
		require.NoError(t, err)
		assertSameJSON(t, want, loaded)
	}
}

func TestSave_SuffixAlsoAppliesToDerivedSlug(t *testing.T) {
	dir := saveDir(t)
	_, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir})
	require.NoError(t, err)

	path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir})

	require.NoError(t, err)
	assert.Equal(t, filepath.Join(dir, "how-does-context-cancellation-propagate-in-go-2.md"), path)
}

func TestSave_SuffixSkipsNamesThatAreTaken(t *testing.T) {
	dir := saveDir(t)
	require.NoError(t, os.MkdirAll(dir, 0o750))
	for _, name := range []string{"topic.md", "topic-2.md"} {
		require.NoError(t, os.WriteFile(filepath.Join(dir, name), []byte("kept"), 0o600))
	}

	path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir, Slug: "topic"})

	require.NoError(t, err)
	assert.Equal(t, filepath.Join(dir, "topic-3.md"), path)
	assert.Equal(t, "kept", readFile(t, filepath.Join(dir, "topic.md")), "existing files are not touched")
	assert.Equal(t, "kept", readFile(t, filepath.Join(dir, "topic-2.md")))
}

func TestSave_OverwriteReplacesTheFile(t *testing.T) {
	dir := saveDir(t)
	_, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir, Slug: "topic"})
	require.NoError(t, err)
	replacement := sampleReport()
	replacement.ShortAnswer = "The replacement answer."

	path, err := report.Save(context.Background(), replacement, report.SaveOptions{Dir: dir, Slug: "topic", Overwrite: true})

	require.NoError(t, err)
	assert.Equal(t, filepath.Join(dir, "topic.md"), path)
	assert.Equal(t, []string{"topic.md"}, mdFiles(t, dir), "no suffixed copy and no temporary file remain")
	loaded, err := report.Load(path)
	require.NoError(t, err)
	assert.Equal(t, "The replacement answer.", loaded.ShortAnswer)
}

func TestSave_OverwriteCreatesTheFileWhenAbsent(t *testing.T) {
	dir := saveDir(t)

	path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir, Slug: "fresh", Overwrite: true})

	require.NoError(t, err)
	assert.Equal(t, filepath.Join(dir, "fresh.md"), path)
	assert.Equal(t, []string{"fresh.md"}, mdFiles(t, dir))
}

func TestSave_ConcurrentSavesGetDistinctFiles(t *testing.T) {
	const writers = 8
	dir := saveDir(t)
	require.NoError(t, os.MkdirAll(dir, 0o750))
	paths := make([]string, writers)
	errs := make([]error, writers)
	var wg sync.WaitGroup
	for i := range writers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			r := sampleReport()
			r.ShortAnswer = "answer number " + string(rune('A'+i))
			paths[i], errs[i] = report.Save(context.Background(), r, report.SaveOptions{Dir: dir, Slug: "race"})
		}()
	}
	wg.Wait()

	seen := map[string]bool{}
	answers := map[string]bool{}
	for i := range writers {
		require.NoError(t, errs[i])
		assert.False(t, seen[paths[i]], "path %s was handed out twice", paths[i])
		seen[paths[i]] = true
		loaded, err := report.Load(paths[i])
		require.NoError(t, err)
		answers[loaded.ShortAnswer] = true
	}
	assert.Len(t, mdFiles(t, dir), writers)
	assert.Len(t, answers, writers, "no save replaced another one")
}

func TestSave_RefusesInvalidReport(t *testing.T) {
	dir := saveDir(t)

	path, err := report.Save(context.Background(), uncitedReport(), report.SaveOptions{Dir: dir})

	verr := requireValidationError(t, err)
	assert.Contains(t, verr.Error(), "findings[2]")
	assert.Empty(t, path)
	assert.NoDirExists(t, dir, "an invalid report leaves no trace")
}

func TestSave_ReportsUnwritableDirectory(t *testing.T) {
	t.Run("parent is a regular file", func(t *testing.T) {
		blocker := filepath.Join(t.TempDir(), "blocker")
		require.NoError(t, os.WriteFile(blocker, []byte("file"), 0o600))

		path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: filepath.Join(blocker, "research")})

		requireFailure(t, err)
		assert.Empty(t, path)
	})
	t.Run("directory itself is a regular file", func(t *testing.T) {
		blocker := filepath.Join(t.TempDir(), "research")
		require.NoError(t, os.WriteFile(blocker, []byte("file"), 0o600))

		path, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: blocker})

		requireFailure(t, err)
		assert.Empty(t, path)
	})
	t.Run("target name is a directory", func(t *testing.T) {
		dir := saveDir(t)
		require.NoError(t, os.MkdirAll(filepath.Join(dir, "topic.md"), 0o750))

		_, err := report.Save(context.Background(), sampleReport(), report.SaveOptions{Dir: dir, Slug: "topic", Overwrite: true})

		requireFailure(t, err)
	})
}

func TestSave_SavedFileValidatesLikeTheJSONReport(t *testing.T) {
	dir := saveDir(t)
	r := sampleReport()
	path, err := report.Save(context.Background(), r, report.SaveOptions{Dir: dir})
	require.NoError(t, err)

	loaded, err := report.Load(path)

	require.NoError(t, err)
	require.NoError(t, report.ValidateReport(loaded))
	assertSameJSON(t, r, loaded)
	again, err := report.Validate(reportJSON(t, loaded))
	require.NoError(t, err, "the loaded report passes the JSON validation")
	assertSameJSON(t, r, again)
}

func TestSave_SavedFileKeepsUnverifiedFinding(t *testing.T) {
	dir := saveDir(t)
	r := sampleReport()
	r.Findings[1].Citations = []report.Citation{}
	r.Findings[1].Unverified = true
	path, err := report.Save(context.Background(), r, report.SaveOptions{Dir: dir})
	require.NoError(t, err)

	loaded, err := report.Load(path)

	require.NoError(t, err)
	require.NoError(t, report.ValidateReport(loaded))
	assert.True(t, loaded.Findings[1].Unverified)
}

func TestSave_HostileReportSurvivesTheFile(t *testing.T) {
	dir := saveDir(t)
	r := hostileReport()
	path, err := report.Save(context.Background(), r, report.SaveOptions{Dir: dir})
	require.NoError(t, err)

	loaded, err := report.Load(path)

	require.NoError(t, err)
	data, err := json.Marshal(loaded)
	require.NoError(t, err)
	assert.JSONEq(t, string(reportJSON(t, r)), string(data))
}

func TestLoad_ReportsUnreadableFiles(t *testing.T) {
	t.Run("missing file", func(t *testing.T) {
		_, err := report.Load(filepath.Join(t.TempDir(), "absent.md"))

		requireFailure(t, err)
		assert.ErrorIs(t, err, fs.ErrNotExist)
	})
	t.Run("file that is not a report", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "notes.md")
		require.NoError(t, os.WriteFile(path, []byte("# Notes\n\nNothing here.\n"), 0o600))

		_, err := report.Load(path)

		requireFailure(t, err)
	})
}
