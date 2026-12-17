package fetch

import (
	"context"
	"errors"
	"fmt"
	"time"
)

// ErrInvalidPolicy is returned for a policy with no attempts or non-positive delays.
// ErrInvalidPolicy возвращается для политики без попыток или с неположительными задержками.
var ErrInvalidPolicy = errors.New("invalid retry policy")

// Policy bounds a retry loop: at most Attempts calls, delays doubling from Base up to Max.
// Policy ограничивает цикл повторов: не более Attempts вызовов, задержки удваиваются от Base до Max.
type Policy struct {
	Attempts int
	Base     time.Duration
	Max      time.Duration
}

// Sleeper waits for d or until ctx is done, returning ctx.Err() in the latter case.
// Sleeper ждет d или завершения ctx и во втором случае возвращает ctx.Err().
type Sleeper func(ctx context.Context, d time.Duration) error

// SleepContext is the production Sleeper.
// SleepContext - Sleeper для продукта.
func SleepContext(ctx context.Context, d time.Duration) error {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-t.C:
		return nil
	}
}

// Do calls op until it succeeds or the policy is exhausted; every error is retried.
// Do вызывает op, пока вызов не удастся или политика не исчерпана; повторяется любая ошибка.
func Do(ctx context.Context, p Policy, sleep Sleeper, op func(context.Context) error) error {
	if p.Attempts < 1 || p.Base <= 0 || p.Max < p.Base {
		return fmt.Errorf("retry: %w", ErrInvalidPolicy)
	}
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("retry: before first attempt: %w", err)
	}
	delay := p.Base
	for attempt := 1; ; attempt++ {
		err := op(ctx)
		if err == nil {
			return nil
		}
		if attempt == p.Attempts {
			return fmt.Errorf("retry: %d attempts: %w", attempt, err)
		}
		if serr := sleep(ctx, delay); serr != nil {
			return fmt.Errorf("retry: wait after attempt %d: %w", attempt, errors.Join(serr, err))
		}
		if delay > p.Max/2 {
			delay = p.Max
		} else {
			delay *= 2
		}
	}
}
