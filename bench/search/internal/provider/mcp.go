package provider

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
)

const mcpProtocolVersion = "2025-06-18"

// mcpClient is a minimal MCP client over the Streamable HTTP transport.
// RU: Минимальный MCP-клиент поверх транспорта Streamable HTTP.
type mcpClient struct {
	url     string
	caller  *Caller
	headers map[string]string
	session string
	nextID  int
	raw     [][]byte
}

type rpcRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      *int   `json:"id,omitempty"`
	Method  string `json:"method"`
	Params  any    `json:"params,omitempty"`
}

type rpcResponse struct {
	ID     *int            `json:"id"`
	Result json.RawMessage `json:"result"`
	Error  *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func newMCPClient(url string, caller *Caller, headers map[string]string) *mcpClient {
	return &mcpClient{url: url, caller: caller, headers: headers}
}

// init performs the handshake; servers that no longer have one are tolerated.
// RU: Выполняет рукопожатие; серверы без рукопожатия допускаются.
func (c *mcpClient) init(ctx context.Context) {
	_, err := c.call(ctx, "initialize", map[string]any{
		"protocolVersion": mcpProtocolVersion,
		"capabilities":    map[string]any{},
		"clientInfo":      map[string]string{"name": "search-bench", "version": "0"},
	})
	if err != nil {
		return
	}
	_, _ = c.notify(ctx, "notifications/initialized")
}

func (c *mcpClient) notify(ctx context.Context, method string) ([]byte, error) {
	body, err := json.Marshal(rpcRequest{JSONRPC: "2.0", Method: method})
	if err != nil {
		return nil, fmt.Errorf("marshal notification: %w", err)
	}
	return c.post(ctx, body)
}

func (c *mcpClient) call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	c.nextID++
	id := c.nextID
	body, err := json.Marshal(rpcRequest{JSONRPC: "2.0", ID: &id, Method: method, Params: params})
	if err != nil {
		return nil, fmt.Errorf("marshal request: %w", err)
	}
	reply, err := c.post(ctx, body)
	if err != nil {
		return nil, err
	}
	msg, err := findResponse(reply, id)
	if err != nil {
		return nil, err
	}
	if msg.Error != nil {
		return nil, fmt.Errorf("mcp %s: error %d: %s", method, msg.Error.Code, msg.Error.Message)
	}
	if method == "tools/call" {
		c.raw = append(c.raw, msg.Result)
	}
	return msg.Result, nil
}

func (c *mcpClient) post(ctx context.Context, body []byte) ([]byte, error) {
	req, err := jsonRequest(ctx, http.MethodPost, c.url, body, c.headers)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json, text/event-stream")
	req.Header.Set("MCP-Protocol-Version", mcpProtocolVersion)
	if c.session != "" {
		req.Header.Set("Mcp-Session-Id", c.session)
	}
	reply, err := c.caller.Do(ctx, req)
	if err != nil {
		return nil, err
	}
	if s := reply.Header.Get("Mcp-Session-Id"); s != "" {
		c.session = s
	}
	return reply.Body, nil
}

// findResponse extracts the JSON-RPC response with the given id from a JSON or SSE body.
// RU: Извлекает JSON-RPC ответ с заданным id из тела JSON или SSE.
func findResponse(body []byte, id int) (rpcResponse, error) {
	trimmed := bytes.TrimSpace(body)
	if bytes.HasPrefix(trimmed, []byte("{")) {
		var r rpcResponse
		if err := json.Unmarshal(trimmed, &r); err != nil {
			return rpcResponse{}, fmt.Errorf("decode mcp response: %w", err)
		}
		return r, nil
	}
	sc := bufio.NewScanner(bytes.NewReader(body))
	sc.Buffer(make([]byte, 0, 64*1024), 16*1024*1024)
	for sc.Scan() {
		line := sc.Text()
		data, ok := strings.CutPrefix(line, "data:")
		if !ok {
			continue
		}
		var r rpcResponse
		if err := json.Unmarshal([]byte(strings.TrimSpace(data)), &r); err != nil {
			continue
		}
		if r.ID != nil && *r.ID == id {
			return r, nil
		}
	}
	return rpcResponse{}, errors.New("mcp response with matching id not found")
}

type toolResult struct {
	Content []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"content"`
	IsError bool `json:"isError"`
}

// callTool invokes a tool and returns the concatenated text content.
// RU: Вызывает инструмент и возвращает объединённое текстовое содержимое.
func (c *mcpClient) callTool(ctx context.Context, name string, args map[string]any) (string, error) {
	raw, err := c.call(ctx, "tools/call", map[string]any{"name": name, "arguments": args})
	if err != nil {
		return "", err
	}
	var tr toolResult
	if err := json.Unmarshal(raw, &tr); err != nil {
		return "", fmt.Errorf("decode tool result: %w", err)
	}
	var sb strings.Builder
	for _, p := range tr.Content {
		if p.Type == "text" {
			sb.WriteString(p.Text)
			sb.WriteString("\n")
		}
	}
	if tr.IsError {
		return "", fmt.Errorf("mcp tool %s failed: %s", name, clip(sb.String(), 200))
	}
	return strings.TrimSpace(sb.String()), nil
}

func (c *mcpClient) rawBytes() []byte { return bytes.Join(c.raw, []byte("\n")) }
