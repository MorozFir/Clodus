package fetch_test

import (
	"fmt"
	"math/rand"
	"net/http"
	"net/netip"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/fetch"
)

// EN: randomAddr builds an address inside the prefix with random host bits.
// RU: randomAddr строит адрес внутри префикса со случайными битами узла.
func randomAddr(rng *rand.Rand, prefix netip.Prefix) netip.Addr {
	raw := prefix.Addr().AsSlice()
	for bit := prefix.Bits(); bit < len(raw)*8; bit++ {
		if rng.Intn(2) == 1 {
			raw[bit/8] |= 1 << (7 - bit%8)
		} else {
			raw[bit/8] &^= 1 << (7 - bit%8)
		}
	}
	addr, _ := netip.AddrFromSlice(raw)
	return addr
}

// EN: For any address in a loopback, private, link-local, unspecified, multicast, CGNAT or metadata range, in IPv4 or
// EN: IPv4-mapped form, PublicOnly rejects it; addresses of known public blocks are allowed.
// RU: Любой адрес из диапазонов loopback, частных, link-local, неопределенных, multicast, CGNAT или метаданных, в форме IPv4
// RU: или IPv4-mapped, PublicOnly отклоняет; адреса известных публичных блоков разрешены.
func TestPublicOnly_PropertyForbiddenRangesAreRejected(t *testing.T) {
	forbidden := []string{
		"127.0.0.0/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16",
		"224.0.0.0/4", "100.64.0.0/10", "198.18.0.0/15", "192.0.2.0/24", "198.51.100.0/24", "203.0.113.0/24",
		"::1/128", "fc00::/7", "fe80::/10", "ff00::/8", "2001:db8::/32",
	}
	public := []string{"8.0.0.0/8", "13.0.0.0/8", "52.0.0.0/8", "151.101.0.0/16", "185.199.108.0/22", "2606:4700::/32", "2a00:1450::/32", "2001:4860::/32"}
	rng := rand.New(rand.NewSource(20261012))
	policy := fetch.PublicOnly{}
	for _, raw := range forbidden {
		prefix := netip.MustParsePrefix(raw)
		for range 40 {
			addr := randomAddr(rng, prefix)
			port := uint16(1 + rng.Intn(65535))
			assert.False(t, policy.Allow(netip.AddrPortFrom(addr, port)), "%s from %s", addr, raw)
			if addr.Is4() {
				mapped := netip.AddrFrom16(addr.As16())
				assert.False(t, policy.Allow(netip.AddrPortFrom(mapped, port)), "%s from %s in mapped form", mapped, raw)
			}
		}
	}
	for _, raw := range public {
		prefix := netip.MustParsePrefix(raw)
		for range 40 {
			addr := randomAddr(rng, prefix)
			assert.True(t, policy.Allow(netip.AddrPortFrom(addr, 443)), "%s from %s", addr, raw)
		}
	}
}

// EN: For any body and limit L >= 1, Fetch sets Truncated if and only if the body is longer than L and never returns more than L bytes of text.
// RU: Для любого тела и предела L >= 1 Fetch устанавливает Truncated тогда и только тогда, когда тело длиннее L, и никогда не возвращает более L байт текста.
func TestFetch_PropertyTruncatedIffBodyLongerThanLimit(t *testing.T) {
	rng := rand.New(rand.NewSource(20261013))
	const letters = "abcdefghijklmnopqrstuvwxyz"
	bodies := make([]string, 0, 80)
	for range 80 {
		var sb strings.Builder
		for range rng.Intn(300) {
			sb.WriteByte(letters[rng.Intn(len(letters))])
		}
		bodies = append(bodies, sb.String())
	}
	srv := newServer(t, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var index int
		_, _ = fmt.Sscanf(r.URL.Path, "/body/%d", &index)
		w.Header().Set("Content-Type", "text/plain")
		_, _ = fmt.Fprint(w, bodies[index])
	}))
	for index, body := range bodies {
		limit := 1 + rng.Intn(320)
		settings := limits()
		settings.MaxBytes = limit

		page, err := fetcherFor(settings, srv).Fetch(fetchCtx(t), fmt.Sprintf("%s/body/%d", srv.URL, index))

		require.NoError(t, err)
		assert.Equal(t, len(body) > limit, page.Truncated, "body of %d bytes, limit %d", len(body), limit)
		assert.LessOrEqual(t, len(page.Text), limit)
		assert.Equal(t, body[:min(len(body), limit)], page.Text, "body of %d bytes, limit %d", len(body), limit)
	}
}
