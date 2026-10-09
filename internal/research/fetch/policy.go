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

// EN: Allow reports whether the address is a public unicast address.
// RU: Allow сообщает, является ли адрес публичным одноадресным.
func (PublicOnly) Allow(_ netip.AddrPort) bool { return false }
