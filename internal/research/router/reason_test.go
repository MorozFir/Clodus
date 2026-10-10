package router_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: reasonError is a decorator error that names its own failure reason.
// RU: reasonError - ошибка декоратора, которая сама называет причину сбоя.
type reasonError struct{ reason string }

func (e reasonError) Error() string         { return "decorator error text that is never reported" }
func (e reasonError) FailureReason() string { return e.reason }

// EN: rejectProviders returns a decorator that rejects the attempts of the listed providers with the given errors.
// RU: rejectProviders возвращает декоратор, отклоняющий попытки перечисленных провайдеров заданными ошибками.
func rejectProviders(errs map[string]error) router.Decorator {
	return func(_ context.Context, a router.Attempt) error { return errs[a.Provider.ID] }
}

func TestRoute_DecoratorFailureReasonUsed(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a, b),
		router.WithDecorators(rejectProviders(map[string]error{"a": reasonError{reason: "secret-detected:rule-x"}})))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "b", res.ServedBy)
	assert.Equal(t, failures("a", "secret-detected:rule-x"), res.Failures, "the reason of the decorator error is reported")
	assert.Equal(t, 0, a.Calls(), "a rejected attempt never reaches the provider")
}

func TestRoute_WrappedFailureReasonUsed(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	wrapped := fmt.Errorf("outer: %w", fmt.Errorf("inner: %w", reasonError{reason: "not-allowed"}))
	r, _ := newRouter(t, asProviders(a, b), router.WithDecorators(rejectProviders(map[string]error{"a": wrapped})))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, failures("a", "not-allowed"), res.Failures)
}

func TestRoute_PlainDecoratorErrorStaysRejected(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	c := testutil.NewFake("c", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a, b, c), router.WithDecorators(rejectProviders(map[string]error{
		"a": errors.New("plain failure"),
		"b": reasonError{reason: "local-only"},
	})))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, "c", res.ServedBy)
	assert.Equal(t, failures("a", router.ReasonRejected, "b", "local-only"), res.Failures,
		"an error without a reason stays rejected, an error with a reason reports it")
}

func TestRoute_EmptyFailureReasonStaysRejected(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	c := testutil.NewFake("c", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a, b, c), router.WithDecorators(rejectProviders(map[string]error{
		"a": reasonError{reason: ""},
		"b": reasonError{reason: "not-allowed"},
	})))

	res, err := r.Route(testCtx(t), webQuery)

	require.NoError(t, err)
	assert.Equal(t, failures("a", router.ReasonRejected, "b", "not-allowed"), res.Failures)
}

func TestRoute_AllRejectedWithReasonsIsAllFailed(t *testing.T) {
	a := testutil.NewFake("a", provider.ClassWeb)
	b := testutil.NewFake("b", provider.ClassWeb)
	r, _ := newRouter(t, asProviders(a, b), router.WithDecorators(rejectProviders(map[string]error{
		"a": reasonError{reason: "local-only"},
		"b": reasonError{reason: "local-only"},
	})))

	_, err := r.Route(testCtx(t), webQuery)

	var all *router.AllFailedError
	require.ErrorAs(t, err, &all)
	assert.Equal(t, failures("a", "local-only", "b", "local-only"), all.Failures)
	assert.Contains(t, err.Error(), "a: local-only; b: local-only", "the reasons reach the error text")
}
