package state_test

import (
	"context"
	"sync"
	"testing"
	"testing/fstest"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/state"
)

// EN: Several stores opening one fresh database at the same moment must all succeed and apply each migration once.
// RU: Несколько хранилищ, одновременно открывающих одну новую базу, должны все успешно открыться и применить каждую миграцию один раз.
func TestOpen_ConcurrentFreshOpenAppliesMigrationsOnce(t *testing.T) {
	const (
		rounds  = 10
		workers = 8
	)
	// EN: Plain CREATE TABLE fails when a migration body runs a second time.
	// RU: Простой CREATE TABLE падает, если тело миграции выполняется второй раз.
	migration := state.Migration{Module: "race", FS: fstest.MapFS{
		"00001_a.sql": &fstest.MapFile{Data: []byte("-- +goose Up\nCREATE TABLE race_a (id INTEGER);\n-- +goose Down\nDROP TABLE race_a;\n")},
		"00002_b.sql": &fstest.MapFile{Data: []byte("-- +goose Up\nCREATE TABLE race_b (id INTEGER);\n-- +goose Down\nDROP TABLE race_b;\n")},
	}}

	for round := 0; round < rounds; round++ {
		ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
		dir := t.TempDir()
		start := make(chan struct{})
		stores := make([]*state.Store, workers)
		errs := make([]error, workers)
		var wg sync.WaitGroup
		for i := 0; i < workers; i++ {
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				stores[i], errs[i] = state.Open(ctx, dir, migration)
			}()
		}
		close(start)
		wg.Wait()

		for i, err := range errs {
			assert.NoError(t, err, "round %d worker %d", round, i)
		}
		for i, s := range stores {
			if s == nil {
				continue
			}
			versions, err := s.Applied(ctx, "race")
			assert.NoError(t, err)
			assert.Equal(t, []int64{1, 2}, versions, "round %d worker %d", round, i)
		}
		for _, s := range stores {
			if s != nil {
				var count int
				err := s.DB().QueryRowContext(ctx, "SELECT COUNT(*) FROM goose_race WHERE version_id = 1").Scan(&count)
				require.NoError(t, err)
				assert.Equal(t, 1, count, "round %d: version 1 recorded exactly once", round)
				break
			}
		}
		for _, s := range stores {
			if s != nil {
				_ = s.Close()
			}
		}
		cancel()
		if t.Failed() {
			return
		}
	}
}
