package router_test

import (
	"errors"
	"fmt"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: Route returns at most Query.Limit items and keeps the order of the provider; a limit of 0 means no cap; served_by
// EN: and failures are not affected by the cap.
// RU: Route возвращает не более Query.Limit элементов и сохраняет порядок провайдера; лимит 0 означает отсутствие
// RU: ограничения; served_by и failures от ограничения не зависят.
func TestRoute_CapsItemsAtQueryLimit(t *testing.T) {
	tests := []struct {
		name      string
		limit     int
		available int
		want      int
	}{
		{"limit below the page", 3, 10, 3},
		{"limit of one", 1, 10, 1},
		{"limit equal to the page", 10, 10, 10},
		{"limit above the page", 50, 10, 10},
		{"omitted limit means no cap", 0, 10, 10},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			a := testutil.NewFake("a", provider.ClassWeb).Do(testutil.Fail(errors.New("down")))
			b := testutil.NewFake("b", provider.ClassWeb).Do(testutil.Succeed("b", tt.available))
			r, _ := newRouter(t, asProviders(a, b))

			res, err := r.Route(testCtx(t), provider.Query{Class: provider.ClassWeb, Text: "q", Limit: tt.limit})

			require.NoError(t, err)
			require.Len(t, res.Items, tt.want)
			for i, item := range res.Items {
				assert.Equal(t, "b", item.Provider)
				assert.Equal(t, fmt.Sprintf("https://b.example.test/result-%d", i+1), item.URL, "the first items of the provider are kept in order")
			}
			assert.Equal(t, "b", res.ServedBy)
			assert.Equal(t, failures("a", "error"), res.Failures)
		})
	}
}
