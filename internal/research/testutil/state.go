package testutil

import (
	"bufio"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/audit"
	"github.com/MorozFir/clodus/internal/research/fetch"
	"github.com/MorozFir/clodus/internal/state"
)

// EN: OpenStore opens a state database in a temporary directory with the fetch log migration applied.
// RU: OpenStore открывает базу состояния во временном каталоге с примененной миграцией журнала загрузок.
func OpenStore(t testing.TB) *state.Store {
	t.Helper()
	store, err := state.Open(context.Background(), filepath.Join(t.TempDir(), "state"), fetch.Migration())
	require.NoError(t, err)
	t.Cleanup(func() { _ = store.Close() })
	return store
}

// EN: OpenAudit opens an audit log in a temporary directory and returns it with the directory.
// RU: OpenAudit открывает журнал аудита во временном каталоге и возвращает его вместе с каталогом.
func OpenAudit(t testing.TB) (*audit.Logger, string) {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "audit")
	logger, err := audit.Open(dir)
	require.NoError(t, err)
	t.Cleanup(func() { _ = logger.Close() })
	return logger, dir
}

// EN: AuditRecord is one decoded line of the audit log.
// RU: AuditRecord - одна декодированная строка журнала аудита.
type AuditRecord struct {
	TS       string `json:"ts"`
	Tool     string `json:"tool"`
	ArgsHash string `json:"args_hash"`
	Status   string `json:"status"`
}

// EN: ReadAudit decodes the audit log in dir; a missing file gives no records.
// RU: ReadAudit декодирует журнал аудита в каталоге dir; отсутствующий файл не дает записей.
func ReadAudit(t testing.TB, dir string) []AuditRecord {
	t.Helper()
	f, err := os.Open(filepath.Join(dir, "audit.log")) //nolint:gosec // G304: the path is inside a test directory.
	if os.IsNotExist(err) {
		return nil
	}
	require.NoError(t, err)
	defer func() { _ = f.Close() }()
	var records []AuditRecord
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		var rec AuditRecord
		require.NoError(t, json.Unmarshal(sc.Bytes(), &rec))
		records = append(records, rec)
	}
	require.NoError(t, sc.Err())
	return records
}

// EN: ReadAuditText returns the raw audit log text.
// RU: ReadAuditText возвращает необработанный текст журнала аудита.
func ReadAuditText(t testing.TB, dir string) string {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(dir, "audit.log")) //nolint:gosec // G304: the path is inside a test directory.
	if os.IsNotExist(err) {
		return ""
	}
	require.NoError(t, err)
	return string(data)
}

// EN: TryReadAudit decodes the audit log in dir without failing the test; it skips lines that are not complete yet.
// RU: TryReadAudit декодирует журнал аудита в каталоге dir, не проваливая тест; пропускает строки, которые еще не дописаны.
func TryReadAudit(dir string) []AuditRecord {
	data, err := os.ReadFile(filepath.Join(dir, "audit.log")) //nolint:gosec // G304: the path is inside a test directory.
	if err != nil {
		return nil
	}
	var records []AuditRecord
	for _, line := range strings.Split(string(data), "\n") {
		var rec AuditRecord
		if json.Unmarshal([]byte(line), &rec) == nil && rec.Tool != "" {
			records = append(records, rec)
		}
	}
	return records
}
