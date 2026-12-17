package index

import (
	"errors"
	"fmt"
	"os"
)

// ErrBudgetExceeded is returned when the files of a run are larger than Limits.MaxBytes.
// ErrBudgetExceeded возвращается, если файлы прогона больше Limits.MaxBytes.
var ErrBudgetExceeded = errors.New("indexing budget exceeded")

// TotalSize returns the summed size in bytes of the given files.
// TotalSize возвращает суммарный размер данных файлов в байтах.
func TotalSize(paths []string) int64 {
	var total int64
	for _, p := range paths {
		info, _ := os.Stat(p)
		total += info.Size()
	}
	return total
}

// CheckBudget rejects a run whose files exceed the byte limit.
// CheckBudget отклоняет прогон, файлы которого превышают лимит байтов.
func CheckBudget(limits Limits, paths []string) error {
	size := TotalSize(paths)
	if size > limits.MaxBytes {
		return fmt.Errorf("check budget: %d bytes > %d: %w", size, limits.MaxBytes, ErrBudgetExceeded)
	}
	return nil
}
