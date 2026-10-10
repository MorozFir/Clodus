package fetch_test

import (
	"net/netip"
	"testing"

	"github.com/stretchr/testify/assert"

	"github.com/MorozFir/clodus/internal/research/fetch"
)

func TestPublicOnly_Table(t *testing.T) {
	denied := []string{
		// EN: loopback. RU: loopback.
		"127.0.0.1:80", "127.255.255.254:8080", "[::1]:80",
		// EN: private ranges. RU: частные диапазоны.
		"10.0.0.1:80", "10.255.255.255:80", "172.16.0.1:80", "172.31.255.255:80", "192.168.0.1:80", "192.168.255.255:443",
		"[fc00::1]:80", "[fd12:3456:789a::1]:443",
		// EN: link-local and cloud metadata. RU: link-local и метаданные облака.
		"169.254.0.1:80", "169.254.169.254:80", "[fe80::1]:80", "[fd00:ec2::254]:80",
		// EN: unspecified and multicast. RU: неопределенные и multicast.
		"0.0.0.0:80", "[::]:80", "224.0.0.1:80", "239.255.255.250:1900", "[ff02::1]:80",
		// EN: CGNAT, benchmark, documentation. RU: CGNAT, тестовые, документационные.
		"100.64.0.1:80", "100.127.255.255:80", "198.18.0.1:80", "198.19.255.255:80",
		"192.0.2.1:80", "198.51.100.7:80", "203.0.113.9:80", "[2001:db8::1]:80",
		// EN: IPv4-mapped forms. RU: IPv4-mapped формы.
		"[::ffff:127.0.0.1]:80", "[::ffff:10.0.0.1]:80", "[::ffff:169.254.169.254]:80", "[::ffff:192.168.1.1]:80", "[::ffff:100.64.0.1]:80",
		// EN: zone-scoped addresses. RU: адреса с зоной.
		"[fe80::1%eth0]:80", "[2001:4860:4860::8888%eth0]:443",
	}
	allowed := []string{
		"8.8.8.8:443", "1.1.1.1:80", "93.184.216.34:80", "151.101.1.69:443",
		"[2001:4860:4860::8888]:443", "[2606:4700:4700::1111]:443",
		"172.15.255.255:80", "172.32.0.1:80", "100.63.255.255:80", "100.128.0.1:80",
		"198.17.255.255:80", "198.20.0.1:80", "169.253.1.1:80", "11.0.0.1:80",
		"[::ffff:8.8.8.8]:443",
	}
	policy := fetch.PublicOnly{}
	// EN: Plain loops with per-case messages keep test ids stable.
	// RU: Простые циклы с сообщениями по случаям сохраняют стабильные идентификаторы тестов.
	for _, raw := range denied {
		assert.False(t, policy.Allow(netip.MustParseAddrPort(raw)), "denies %s", raw)
	}
	for _, raw := range allowed {
		assert.True(t, policy.Allow(netip.MustParseAddrPort(raw)), "allows %s", raw)
	}
}

func TestPublicOnly_ImplementsPolicy(t *testing.T) {
	var policy fetch.Policy = fetch.PublicOnly{}

	assert.True(t, policy.Allow(netip.MustParseAddrPort("8.8.4.4:53")))
	assert.False(t, policy.Allow(netip.MustParseAddrPort("127.0.0.1:53")))
}
