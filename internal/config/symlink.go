package config

import (
	"errors"
	"fmt"
	"os"
)

// EN: ErrSymlink reports a state path that is a symbolic link.
// RU: ErrSymlink сообщает, что путь состояния является символической ссылкой.
var ErrSymlink = errors.New("path is a symbolic link")

// EN: RefuseSymlink returns an error naming path when it exists and is a symbolic link; a missing path is accepted.
// RU: RefuseSymlink возвращает ошибку с именем path, если он существует и является символической ссылкой; отсутствующий путь допустим.
func RefuseSymlink(path string) error {
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("inspect %s: %w", path, err)
	}
	if info.Mode()&os.ModeSymlink != 0 {
		return fmt.Errorf("%s: %w", path, ErrSymlink)
	}
	return nil
}
