package free

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/modelcontextprotocol/go-sdk/mcp"
)

// EN: gateTransport sends requests through the next transport, adds the Authorization header to requests that go to the
// EN: configured host only, and aborts every request, in flight or new, once the gate context ends. The MCP client sends a
// EN: best-effort cancellation notice with a detached context after the caller's context ends; the gate keeps that notice
// EN: from holding a connection and a goroutine while an unresponsive server does not answer.
// RU: gateTransport отправляет запросы через следующий транспорт, добавляет заголовок Authorization только к запросам на
// RU: настроенный хост и прерывает все запросы, текущие и новые, когда завершается контекст шлюза. Клиент MCP после
// RU: завершения контекста вызывающего отправляет уведомление об отмене с отсоединенным контекстом; шлюз не дает этому
// RU: уведомлению удерживать соединение и горутину, пока неотвечающий сервер молчит.
type gateTransport struct {
	next  http.RoundTripper
	gate  context.Context
	host  string
	token string
}

// EN: RoundTrip clones the request, so the caller's request stays unchanged.
// RU: RoundTrip клонирует запрос, поэтому исходный запрос вызывающего не меняется.
func (g *gateTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	if err := g.gate.Err(); err != nil {
		return nil, fmt.Errorf("round trip: %w", err)
	}
	ctx, cancel := context.WithCancel(req.Context())
	stop := context.AfterFunc(g.gate, cancel)
	req = req.Clone(ctx)
	if g.token != "" && req.URL.Host == g.host {
		req.Header.Set("Authorization", "Bearer "+g.token)
	}
	resp, err := g.next.RoundTrip(req)
	if err != nil {
		stop()
		cancel()
		return nil, fmt.Errorf("round trip: %w", err)
	}
	resp.Body = &gatedBody{ReadCloser: resp.Body, release: func() { stop(); cancel() }}
	return resp, nil
}

// EN: gatedBody releases the request context when the body is closed.
// RU: gatedBody освобождает контекст запроса при закрытии тела.
type gatedBody struct {
	io.ReadCloser
	release func()
}

// EN: Close closes the body and releases the request context.
// RU: Close закрывает тело и освобождает контекст запроса.
func (b *gatedBody) Close() error {
	err := b.ReadCloser.Close()
	b.release()
	if err != nil {
		return fmt.Errorf("close body: %w", err)
	}
	return nil
}

// EN: mcpSession is one connected MCP session of an adapter call.
// RU: mcpSession - одна подключенная сессия MCP в вызове адаптера.
type mcpSession struct {
	id    string
	cs    *mcp.ClientSession
	close func()
}

// EN: connectMCP opens a session over streamable HTTP; the caller closes it. A token turns on the bearer header for the
// EN: endpoint host.
// RU: connectMCP открывает сессию по streamable HTTP; закрывает ее вызывающий. Токен включает заголовок bearer для хоста сервера.
func (o *options) connectMCP(ctx context.Context, id, token string) (*mcpSession, error) {
	gate, cancelGate := context.WithCancel(context.Background())
	stopWatch := context.AfterFunc(ctx, cancelGate)
	release := func() { stopWatch(); cancelGate() }

	next := o.client.Transport
	if next == nil {
		next = http.DefaultTransport
	}
	host := ""
	if u, err := url.Parse(o.baseURL); err == nil {
		host = u.Host
	}
	hc := *o.client
	hc.Transport = &gateTransport{next: next, gate: gate, host: host, token: token}

	client := mcp.NewClient(&mcp.Implementation{Name: "clodus-research", Version: "1"}, nil)
	transport := &mcp.StreamableClientTransport{
		Endpoint:             o.baseURL,
		HTTPClient:           &hc,
		MaxRetries:           -1,
		DisableStandaloneSSE: true,
	}
	cs, err := client.Connect(ctx, transport, nil)
	if err != nil {
		release()
		return nil, mcpError(ctx, id, err)
	}
	return &mcpSession{id: id, cs: cs, close: func() {
		// EN: A close failure carries no information for the caller.
		// RU: Сбой закрытия не несет информации для вызывающего.
		_ = cs.Close()
		release()
	}}, nil
}

// EN: callTool calls a tool and returns the joined text content; a result flagged as an error is ErrTool.
// RU: callTool вызывает инструмент и возвращает объединенное текстовое содержимое; результат с признаком ошибки дает ErrTool.
func (s *mcpSession) callTool(ctx context.Context, name string, args map[string]any) (string, error) {
	res, err := s.cs.CallTool(ctx, &mcp.CallToolParams{Name: name, Arguments: args})
	if err != nil {
		return "", mcpError(ctx, s.id, err)
	}
	if res.IsError {
		return "", fmt.Errorf("%s: %s: %w", s.id, name, ErrTool)
	}
	var sb strings.Builder
	for _, c := range res.Content {
		if t, ok := c.(*mcp.TextContent); ok {
			if sb.Len() > 0 {
				sb.WriteString("\n")
			}
			sb.WriteString(t.Text)
		}
	}
	if sb.Len() > maxBodyBytes {
		return "", fmt.Errorf("%s: %w", s.id, ErrResponseLarge)
	}
	return sb.String(), nil
}

// EN: mcpError maps an SDK failure to the context error when the context ended and to ErrTransport otherwise; the SDK
// EN: text is dropped because it can repeat the server answer.
// RU: mcpError отображает сбой SDK в ошибку контекста, если контекст завершился, и в ErrTransport в остальных случаях;
// RU: текст SDK отбрасывается, так как он может повторять ответ сервера.
func mcpError(ctx context.Context, id string, err error) error {
	switch {
	case ctx.Err() != nil:
		return fmt.Errorf("%s: %w", id, ctx.Err())
	case errors.Is(err, context.Canceled):
		return fmt.Errorf("%s: %w", id, context.Canceled)
	case errors.Is(err, context.DeadlineExceeded):
		return fmt.Errorf("%s: %w", id, context.DeadlineExceeded)
	default:
		return fmt.Errorf("%s: %w", id, ErrTransport)
	}
}
