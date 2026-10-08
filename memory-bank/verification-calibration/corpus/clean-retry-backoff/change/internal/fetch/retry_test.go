package fetch

import (
	"context"
	"errors"
	"math"
	"testing"
	"time"
)

type recorder struct{ delays []time.Duration }

func (r *recorder) sleep(ctx context.Context, d time.Duration) error {
	r.delays = append(r.delays, d)
	return ctx.Err()
}

func failing(n int, err error) (func(context.Context) error, *int) {
	calls := 0
	return func(context.Context) error {
		calls++
		if calls <= n {
			return err
		}
		return nil
	}, &calls
}

func TestDo_RetriesWithDoublingCappedDelays(t *testing.T) {
	boom := errors.New("boom")
	cases := []struct {
		name      string
		failures  int
		attempts  int
		wantCalls int
		wantErr   bool
		delays    []time.Duration
	}{
		{"first try", 0, 4, 1, false, nil},
		{"third try", 2, 4, 3, false, []time.Duration{10 * time.Millisecond, 20 * time.Millisecond}},
		{"exhausted", 9, 4, 4, true, []time.Duration{10 * time.Millisecond, 20 * time.Millisecond, 25 * time.Millisecond}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			r := &recorder{}
			op, calls := failing(c.failures, boom)
			err := Do(context.Background(), Policy{Attempts: c.attempts, Base: 10 * time.Millisecond, Max: 25 * time.Millisecond}, r.sleep, op)
			if *calls != c.wantCalls {
				t.Fatalf("calls = %d, want %d", *calls, c.wantCalls)
			}
			if c.wantErr != (err != nil) || (c.wantErr && !errors.Is(err, boom)) {
				t.Fatalf("err = %v", err)
			}
			if len(r.delays) != len(c.delays) {
				t.Fatalf("delays = %v, want %v", r.delays, c.delays)
			}
			for i := range c.delays {
				if r.delays[i] != c.delays[i] {
					t.Fatalf("delays = %v, want %v", r.delays, c.delays)
				}
			}
		})
	}
}

func TestDo_ReturnsTheLastErrorWrapped(t *testing.T) {
	errs := []error{errors.New("attempt 1"), errors.New("attempt 2"), errors.New("attempt 3")}
	calls := 0
	op := func(context.Context) error {
		err := errs[calls]
		calls++
		return err
	}
	r := &recorder{}
	err := Do(context.Background(), Policy{Attempts: len(errs), Base: time.Millisecond, Max: time.Second}, r.sleep, op)
	if calls != len(errs) {
		t.Fatalf("calls = %d, want %d", calls, len(errs))
	}
	if !errors.Is(err, errs[2]) || errors.Is(err, errs[0]) || errors.Is(err, errs[1]) {
		t.Fatalf("err = %v, want only the error of the last attempt", err)
	}
	if err == errs[2] {
		t.Fatalf("err = %v, want the last error wrapped with context", err)
	}
}

func TestDo_LargeMaxDelaysNeverOverflow(t *testing.T) {
	const maxDelay = time.Duration(math.MaxInt64)
	r := &recorder{}
	op, calls := failing(100, errors.New("down"))
	if err := Do(context.Background(), Policy{Attempts: 100, Base: time.Nanosecond, Max: maxDelay}, r.sleep, op); err == nil {
		t.Fatal("err = nil, want the last error")
	}
	if *calls != 100 || len(r.delays) != 99 {
		t.Fatalf("calls = %d, delays = %d, want 100 and 99", *calls, len(r.delays))
	}
	prev := time.Duration(0)
	for i, d := range r.delays {
		if d <= 0 || d < prev || d > maxDelay {
			t.Fatalf("delay %d = %v after %v, want positive, non-decreasing and at most %v", i, d, prev, maxDelay)
		}
		prev = d
	}
	if prev != maxDelay {
		t.Fatalf("last delay = %v, want %v", prev, maxDelay)
	}
}

func TestDo_StopsWhenContextIsCancelled(t *testing.T) {
	boom := errors.New("boom")
	ctx, cancel := context.WithCancel(context.Background())
	op, calls := failing(9, boom)
	sleep := func(ctx context.Context, d time.Duration) error {
		cancel()
		return ctx.Err()
	}
	err := Do(ctx, Policy{Attempts: 5, Base: time.Millisecond, Max: time.Second}, sleep, op)
	if !errors.Is(err, context.Canceled) || !errors.Is(err, boom) || *calls != 1 {
		t.Fatalf("err = %v, calls = %d", err, *calls)
	}
	if err := Do(ctx, Policy{Attempts: 5, Base: time.Millisecond, Max: time.Second}, sleep, op); !errors.Is(err, context.Canceled) || *calls != 1 {
		t.Fatalf("cancelled before start: err = %v, calls = %d", err, *calls)
	}
}

func TestDo_RejectsInvalidPolicy(t *testing.T) {
	op, calls := failing(0, nil)
	for _, p := range []Policy{{0, time.Millisecond, time.Second}, {3, 0, time.Second}, {3, time.Second, time.Millisecond}} {
		if err := Do(context.Background(), p, SleepContext, op); !errors.Is(err, ErrInvalidPolicy) {
			t.Fatalf("policy %+v: err = %v", p, err)
		}
	}
	if *calls != 0 {
		t.Fatalf("op called %d times", *calls)
	}
}

func TestSleepContext_ReturnsOnCancel(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := SleepContext(ctx, time.Hour); !errors.Is(err, context.Canceled) {
		t.Fatalf("err = %v", err)
	}
	if err := SleepContext(context.Background(), time.Millisecond); err != nil {
		t.Fatalf("err = %v", err)
	}
}
