package fetch

import "net/netip"

// EN: Policy decides whether the fetcher may connect to an address.
// RU: Policy решает, может ли загрузчик подключаться к адресу.
type Policy interface {
	Allow(addr netip.AddrPort) bool
}

// EN: PublicOnly allows public unicast addresses only; it is the default policy.
// RU: PublicOnly разрешает только публичные одноадресные адреса; это политика по умолчанию.
type PublicOnly struct{}

// EN: blocked lists the ranges that are not public unicast space and that the address methods of netip do not cover.
// RU: blocked перечисляет диапазоны, не являющиеся публичным одноадресным пространством и не покрытые методами netip.
var blocked = []netip.Prefix{
	netip.MustParsePrefix("0.0.0.0/8"),
	netip.MustParsePrefix("100.64.0.0/10"),
	netip.MustParsePrefix("192.0.0.0/24"),
	netip.MustParsePrefix("192.0.2.0/24"),
	netip.MustParsePrefix("198.18.0.0/15"),
	netip.MustParsePrefix("198.51.100.0/24"),
	netip.MustParsePrefix("203.0.113.0/24"),
	netip.MustParsePrefix("240.0.0.0/4"),
	netip.MustParsePrefix("64:ff9b::/96"),
	netip.MustParsePrefix("64:ff9b:1::/48"),
	netip.MustParsePrefix("100::/64"),
	netip.MustParsePrefix("2001::/32"),
	netip.MustParsePrefix("2001:db8::/32"),
	netip.MustParsePrefix("2002::/16"),
	netip.MustParsePrefix("fc00::/7"),
}

// EN: Allow reports whether the address is a public unicast address. IPv4-mapped forms are judged as the IPv4 address,
// EN: zone-scoped addresses and every loopback, private, link-local, unspecified, multicast and reserved range are denied.
// RU: Allow сообщает, является ли адрес публичным одноадресным. IPv4-mapped формы оцениваются как IPv4-адрес,
// RU: адреса с зоной и любые диапазоны loopback, частные, link-local, неопределенные, multicast и зарезервированные отклоняются.
func (PublicOnly) Allow(addr netip.AddrPort) bool {
	ip := addr.Addr()
	if !ip.IsValid() || ip.Zone() != "" {
		return false
	}
	ip = ip.Unmap()
	if ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsLinkLocalMulticast() ||
		ip.IsInterfaceLocalMulticast() || ip.IsMulticast() || ip.IsUnspecified() || !ip.IsGlobalUnicast() {
		return false
	}
	for _, prefix := range blocked {
		if prefix.Contains(ip) {
			return false
		}
	}
	return true
}
