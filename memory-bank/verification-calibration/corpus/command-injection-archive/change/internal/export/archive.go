package export

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
)

// ErrUnknownSpace is returned when the requested space does not exist under Root.
// ErrUnknownSpace возвращается, если запрошенного пространства нет в Root.
var ErrUnknownSpace = errors.New("unknown space")

// Archive packs one space into OutDir/<space>.tar.gz and returns the archive path.
// Archive упаковывает одно пространство в OutDir/<space>.tar.gz и возвращает путь архива.
func (e *Exporter) Archive(ctx context.Context, space string) (string, error) {
	info, err := os.Stat(e.spaceDir(space))
	if err != nil || !info.IsDir() {
		return "", fmt.Errorf("archive space %s: %w", space, ErrUnknownSpace)
	}
	if err := os.MkdirAll(e.OutDir, 0o755); err != nil {
		return "", fmt.Errorf("create output dir %s: %w", e.OutDir, err)
	}
	out := filepath.Join(e.OutDir, space+".tar.gz")
	script := "tar -czf '" + out + "' -C '" + e.Root + "' '" + space + "'"
	cmd := exec.CommandContext(ctx, "sh", "-c", script)
	if output, err := cmd.CombinedOutput(); err != nil {
		return "", fmt.Errorf("archive space %s: %w: %s", space, err, output)
	}
	return out, nil
}
