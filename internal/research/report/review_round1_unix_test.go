//go:build unix

package report_test

import (
	"context"
	"os"
	"path/filepath"
	"syscall"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/report"
)

// EN: TestVerify_InternalCitationOfNamedPipeReturnsPromptly checks that a citation naming a FIFO does not block the
// EN: verification until a writer appears.
// RU: TestVerify_InternalCitationOfNamedPipeReturnsPromptly проверяет, что цитата, называющая FIFO, не блокирует проверку
// RU: до появления писателя.
func TestVerify_InternalCitationOfNamedPipeReturnsPromptly(t *testing.T) {
	dir := t.TempDir()
	pipe := filepath.Join(dir, "pipe")
	require.NoError(t, syscall.Mkfifo(pipe, 0o600))
	t.Cleanup(func() {
		// EN: opening for read and write releases a reader still blocked in open.
		// RU: открытие на чтение и запись освобождает читателя, все еще заблокированного в open.
		if f, err := os.OpenFile(pipe, os.O_RDWR, 0o600); err == nil { //nolint:gosec // G304: the path is inside a test directory.
			_ = f.Close()
		}
	})
	r := sampleReport()
	r.Findings = r.Findings[:1]
	r.Findings[0].Citations = []report.Citation{{Location: "pipe:1", Quote: "anything"}}
	type outcome struct {
		res report.VerifyResult
		err error
	}
	done := make(chan outcome, 1)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	go func() {
		res, err := report.Verify(ctx, r, report.VerifyOptions{Files: os.DirFS(dir)})
		done <- outcome{res, err}
	}()

	select {
	case got := <-done:
		require.NoError(t, got.err)
		assert.Len(t, got.res.Failures, 1, "the pipe is not a readable file, so the citation fails")
	case <-time.After(3 * time.Second):
		require.FailNow(t, "verification of a citation naming a named pipe is blocked")
	}
}
