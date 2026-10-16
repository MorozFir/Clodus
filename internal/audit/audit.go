// EN: Package audit writes the append-only JSON-lines audit log without argument content.
// RU: Пакет audit пишет журнал аудита в формате JSON-строк без содержимого аргументов.
package audit

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/config"
)

const (
	// EN: fileName is the audit log file inside the state directory.
	// RU: fileName - файл журнала аудита внутри каталога состояния.
	fileName = "audit.log"
	// EN: dirMode and fileMode keep the log readable by the owner only.
	// RU: dirMode и fileMode оставляют журнал доступным только владельцу.
	dirMode  os.FileMode = 0o700
	fileMode os.FileMode = 0o600
)

// EN: ErrSymlink reports an audit log path that is a symbolic link.
// RU: ErrSymlink сообщает, что путь журнала аудита является символической ссылкой.
var ErrSymlink = errors.New("audit log is a symbolic link")

// EN: Module is the fx module of the audit package.
// RU: Module - fx-модуль пакета audit.
var Module = fx.Module("audit", fx.Provide(New))

// EN: Event is one audit record; ArgsHash is the hex SHA-256 of the arguments. Provider and CostUSD describe an external
// EN: provider call; an event without Provider keeps the original four-field line.
// RU: Event - одна запись аудита; ArgsHash - hex SHA-256 аргументов. Provider и CostUSD описывают вызов внешнего
// RU: провайдера; событие без Provider сохраняет исходную строку из четырех полей.
type Event struct {
	Tool     string
	ArgsHash string
	Status   string
	Provider string
	CostUSD  float64
}

// EN: record is the serialized form of an event.
// RU: record - сериализованная форма события.
type record struct {
	TS       string `json:"ts"`
	Tool     string `json:"tool"`
	ArgsHash string `json:"args_hash"`
	Status   string `json:"status"`
}

// EN: providerRecord is the serialized form of an event that describes an external provider call.
// RU: providerRecord - сериализованная форма события, описывающего вызов внешнего провайдера.
type providerRecord struct {
	record

	Provider string  `json:"provider"`
	CostUSD  float64 `json:"cost_usd"`
}

// EN: Logger appends events to `<dir>/audit.log`.
// RU: Logger дописывает события в `<dir>/audit.log`.
type Logger struct {
	mu   sync.Mutex
	file *os.File
	now  func() time.Time
}

// EN: New opens the log in the state directory and closes it when the application stops.
// RU: New открывает журнал в каталоге состояния и закрывает его при остановке приложения.
func New(lc fx.Lifecycle, dir config.Dir) (*Logger, error) {
	l, err := Open(string(dir))
	if err != nil {
		return nil, err
	}
	lc.Append(fx.StopHook(l.Close))
	return l, nil
}

// EN: Open prepares the log in dir, creating the directory when missing.
// RU: Open подготавливает журнал в каталоге dir, создавая каталог при отсутствии.
func Open(dir string) (*Logger, error) {
	if err := config.RefuseSymlink(dir); err != nil {
		return nil, fmt.Errorf("audit directory: %w", err)
	}
	if err := os.MkdirAll(dir, dirMode); err != nil {
		return nil, fmt.Errorf("create audit directory %s: %w", dir, err)
	}
	path := filepath.Join(dir, fileName)
	if info, err := os.Lstat(path); err == nil && info.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("open audit log %s: %w", path, ErrSymlink)
	}
	//nolint:gosec // G304: the path is the audit file inside the configured state directory.
	f, err := os.OpenFile(path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, fileMode)
	if err != nil {
		return nil, fmt.Errorf("open audit log %s: %w", path, err)
	}
	if err := f.Chmod(fileMode); err != nil {
		_ = f.Close()
		return nil, fmt.Errorf("restrict audit log %s: %w", path, err)
	}
	return &Logger{file: f, now: time.Now}, nil
}

// EN: Write appends one JSON line for the event; cancellation of the context does not drop the record of a canceled call.
// RU: Write дописывает одну JSON-строку для события; отмена контекста не отбрасывает запись об отмененном вызове.
func (l *Logger) Write(_ context.Context, ev Event) error {
	base := record{
		TS:       l.now().UTC().Format(time.RFC3339Nano),
		Tool:     ev.Tool,
		ArgsHash: ev.ArgsHash,
		Status:   ev.Status,
	}
	var payload any = base
	if ev.Provider != "" {
		payload = providerRecord{record: base, Provider: ev.Provider, CostUSD: ev.CostUSD}
	}
	line, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("encode audit event: %w", err)
	}
	line = append(line, '\n')

	l.mu.Lock()
	defer l.mu.Unlock()
	if _, err := l.file.Write(line); err != nil {
		return fmt.Errorf("append audit event: %w", err)
	}
	return nil
}

// EN: Close releases the log file.
// RU: Close освобождает файл журнала.
func (l *Logger) Close() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	if err := l.file.Close(); err != nil {
		return fmt.Errorf("close audit log: %w", err)
	}
	return nil
}

// EN: HashArgs returns the hex SHA-256 of the raw arguments.
// RU: HashArgs возвращает hex SHA-256 исходных аргументов.
func HashArgs(raw []byte) string {
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}
