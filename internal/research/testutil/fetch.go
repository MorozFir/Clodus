package testutil

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync"

	"github.com/MorozFir/clodus/internal/research/fetch"
)

// EN: AddrPortOf returns the loopback address of a test server.
// RU: AddrPortOf возвращает адрес loopback тестового сервера.
func AddrPortOf(srv *httptest.Server) netip.AddrPort {
	tcp, ok := srv.Listener.Addr().(*net.TCPAddr)
	if !ok {
		panic("test server does not listen on tcp")
	}
	addr := tcp.AddrPort()
	return netip.AddrPortFrom(addr.Addr().Unmap(), addr.Port())
}

// EN: allowSet allows exactly the listed addresses.
// RU: allowSet разрешает ровно перечисленные адреса.
type allowSet map[netip.AddrPort]bool

// EN: Allow implements fetch.Policy.
// RU: Allow реализует fetch.Policy.
func (s allowSet) Allow(addr netip.AddrPort) bool {
	return s[netip.AddrPortFrom(addr.Addr().Unmap(), addr.Port())]
}

// EN: AllowServers returns a policy that allows only the addresses of the given test servers.
// RU: AllowServers возвращает политику, разрешающую только адреса заданных тестовых серверов.
func AllowServers(servers ...*httptest.Server) fetch.Policy {
	set := allowSet{}
	for _, srv := range servers {
		set[AddrPortOf(srv)] = true
	}
	return set
}

// EN: RecordingPolicy denies every address and records the addresses it was asked about.
// RU: RecordingPolicy отклоняет любой адрес и записывает адреса, о которых его спросили.
type RecordingPolicy struct {
	mu   sync.Mutex
	seen []netip.AddrPort
}

// EN: Allow implements fetch.Policy.
// RU: Allow реализует fetch.Policy.
func (p *RecordingPolicy) Allow(addr netip.AddrPort) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.seen = append(p.seen, netip.AddrPortFrom(addr.Addr().Unmap(), addr.Port()))
	return false
}

// EN: Seen returns the addresses the policy was asked about.
// RU: Seen возвращает адреса, о которых спрашивали политику.
func (p *RecordingPolicy) Seen() []netip.AddrPort {
	p.mu.Lock()
	defer p.mu.Unlock()
	return append([]netip.AddrPort(nil), p.seen...)
}

// EN: RoundTripFunc adapts a function to http.RoundTripper.
// RU: RoundTripFunc приводит функцию к http.RoundTripper.
type RoundTripFunc func(*http.Request) (*http.Response, error)

// EN: RoundTrip implements http.RoundTripper.
// RU: RoundTrip реализует http.RoundTripper.
func (f RoundTripFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

// EN: Response builds an in-memory HTTP 200 response for a transport double.
// RU: Response строит HTTP-ответ 200 в памяти для двойника транспорта.
func Response(req *http.Request, contentType string, body io.ReadCloser) *http.Response {
	return &http.Response{
		StatusCode: http.StatusOK,
		Status:     "200 OK",
		Header:     http.Header{"Content-Type": {contentType}},
		Body:       body,
		Request:    req,
	}
}

// EN: eofHookBody serves its text and runs onEOF when the last byte has been read.
// RU: eofHookBody отдает свой текст и вызывает onEOF, когда прочитан последний байт.
type eofHookBody struct {
	r     *strings.Reader
	onEOF func()
}

// EN: NewEOFHookBody returns a body that serves text and calls onEOF right before it reports the end of the data.
// RU: NewEOFHookBody возвращает тело, которое отдает text и вызывает onEOF непосредственно перед сообщением о конце данных.
func NewEOFHookBody(text string, onEOF func()) io.ReadCloser {
	return &eofHookBody{r: strings.NewReader(text), onEOF: onEOF}
}

// EN: Read implements io.Reader.
// RU: Read реализует io.Reader.
func (b *eofHookBody) Read(p []byte) (int, error) {
	n, err := b.r.Read(p)
	if errors.Is(err, io.EOF) {
		b.onEOF()
	}
	return n, err //nolint:wrapcheck // the double passes the reader result through.
}

// EN: Close implements io.Closer.
// RU: Close реализует io.Closer.
func (b *eofHookBody) Close() error { return nil }

// EN: stallingBody returns some bytes, then cancels the request and fails the next read with the context error.
// RU: stallingBody возвращает несколько байт, затем отменяет запрос и завершает следующее чтение ошибкой контекста.
type stallingBody struct {
	ctx    context.Context
	cancel context.CancelFunc
	sent   bool
}

// EN: NewStallingBody returns a body that is cancelled in the middle of the transfer.
// RU: NewStallingBody возвращает тело, которое отменяется в середине передачи.
func NewStallingBody(ctx context.Context, cancel context.CancelFunc) io.ReadCloser {
	return &stallingBody{ctx: ctx, cancel: cancel}
}

// EN: Read implements io.Reader.
// RU: Read реализует io.Reader.
func (b *stallingBody) Read(p []byte) (int, error) {
	if !b.sent {
		b.sent = true
		return copy(p, "partial "), nil
	}
	b.cancel()
	return 0, b.ctx.Err() //nolint:wrapcheck // the double reports the context error as is.
}

// EN: Close implements io.Closer.
// RU: Close реализует io.Closer.
func (b *stallingBody) Close() error { return nil }
