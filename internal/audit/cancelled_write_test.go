package audit_test

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/audit"
)

// EN: The record of a call whose context was canceled is still appended to the log.
// RU: Запись о вызове с отмененным контекстом все равно дописывается в журнал.
func TestWrite_CancelledContextStillAppendsRecord(t *testing.T) {
	dir := t.TempDir()
	l, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = l.Close() })
	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	_ = l.Write(ctx, audit.Event{Tool: "search", ArgsHash: audit.HashArgs([]byte("x")), Status: "canceled"})

	data, err := os.ReadFile(filepath.Join(dir, "audit.log"))
	require.NoError(t, err)
	sc := bufio.NewScanner(bytes.NewReader(data))
	var lines []map[string]string
	for sc.Scan() {
		var rec map[string]string
		require.NoError(t, json.Unmarshal(sc.Bytes(), &rec))
		lines = append(lines, rec)
	}
	require.Len(t, lines, 1, "exactly one record must be appended")
	assert.Equal(t, "search", lines[0]["tool"])
	assert.Equal(t, "canceled", lines[0]["status"])
}
