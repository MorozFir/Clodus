package guard_test

import (
	"context"
	"fmt"
	"net/netip"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: ctxResolver answers with its addresses only while the lookup context is alive, as a real resolver does.
// RU: ctxResolver отвечает своими адресами только пока контекст получения жив, как это делает настоящий резолвер.
type ctxResolver struct{ addrs []netip.Addr }

func (r ctxResolver) LookupNetIP(ctx context.Context, _, host string) ([]netip.Addr, error) {
	if err := ctx.Err(); err != nil {
		return nil, fmt.Errorf("lookup %s: %w", host, err)
	}
	return r.addrs, nil
}

// EN: A provider whose host resolves to a private address is local also when the request context is cancelled: its call
// EN: gets no external audit line.
// RU: Провайдер, имя узла которого разрешается в частный адрес, остается локальным и при отмененном контексте запроса:
// RU: его вызов не получает строку аудита внешнего вызова.
func TestAuditObserver_CancelledContextKeepsLocalProviderUnaudited(t *testing.T) {
	logger, dir := testutil.OpenAudit(t)
	res := ctxResolver{addrs: []netip.Addr{netip.MustParseAddr("192.168.1.10")}}
	p := guard.NewPolicy(guard.Settings{}, endpointsOf("searx", "http://searx.lan:8080"), guard.WithResolver(res))
	observe := guard.NewAuditObserver(logger, p)
	q := provider.Query{Class: provider.ClassWeb, Text: "q"}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()

	require.NoError(t, observe(ctx, attemptOf(provider.Descriptor{ID: "searx"}, q), router.Outcome{Reason: router.ReasonCancelled, Called: true}))
	assert.Empty(t, readAuditLines(t, dir), "a local provider is not audited, also after the cancellation")

	require.NoError(t, observe(ctx, attemptOf(serpDescriptor(), q), router.Outcome{Reason: router.ReasonCancelled, Called: true}))
	lines := readAuditLines(t, dir)
	require.Len(t, lines, 1, "an external provider still gets its line after the cancellation")
	assert.Equal(t, "serp", lines[0].Provider)
	assert.Equal(t, "cancelled", lines[0].Status)
}
