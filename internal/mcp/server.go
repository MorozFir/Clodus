package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"runtime/debug"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"

	"github.com/google/jsonschema-go/jsonschema"
	"github.com/modelcontextprotocol/go-sdk/jsonrpc"
	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
)

const (
	// EN: serverName is the implementation name announced during the handshake.
	// RU: serverName - имя реализации, объявляемое при рукопожатии.
	serverName = "clodus"
	// EN: internalErrorText is the only text a client sees when a handler fails or panics.
	// RU: internalErrorText - единственный текст, который видит клиент при сбое или панике обработчика.
	internalErrorText = "internal error: the tool failed, details are in the server log"
)

// EN: ErrInvalidTool marks a tool that cannot be registered.
// RU: ErrInvalidTool помечает инструмент, который нельзя зарегистрировать.
var ErrInvalidTool = errors.New("invalid tool definition")

// EN: NewServer builds an MCP server that serves the tools, skipping write tools in read-only mode.
// RU: NewServer строит MCP-сервер с заданными инструментами, пропуская инструменты записи в режиме read-only.
func NewServer(tools []Tool, opts Options) *sdk.Server {
	logger := opts.Logger
	if logger == nil {
		logger = slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	srv := sdk.NewServer(&sdk.Implementation{Name: serverName}, &sdk.ServerOptions{Logger: logger})
	for _, tool := range tools {
		if opts.ReadOnly && tool.Write {
			continue
		}
		bound, err := bind(tool, logger)
		if err != nil {
			logger.Error("skip tool", "tool", tool.Name, "error", err)
			continue
		}
		srv.AddTool(&sdk.Tool{
			Name:         tool.Name,
			Description:  tool.Description,
			InputSchema:  tool.Input,
			OutputSchema: outputSchema(tool),
		}, bound)
	}
	return srv
}

// EN: outputSchema returns the output schema or nil when the tool declares none.
// RU: outputSchema возвращает схему выхода или nil, если инструмент ее не объявляет.
func outputSchema(tool Tool) any {
	if len(tool.Output) == 0 {
		return nil
	}
	return tool.Output
}

// EN: bind validates the tool definition and wraps its handler with input validation, error masking and panic recovery.
// RU: bind проверяет описание инструмента и оборачивает его обработчик проверкой входа, маскированием ошибок и перехватом паник.
func bind(tool Tool, logger *slog.Logger) (sdk.ToolHandler, error) {
	if tool.Handler == nil {
		return nil, fmt.Errorf("tool %q has no handler: %w", tool.Name, ErrInvalidTool)
	}
	var schema jsonschema.Schema
	if err := json.Unmarshal(tool.Input, &schema); err != nil {
		return nil, fmt.Errorf("tool %q input schema: %w: %w", tool.Name, ErrInvalidTool, err)
	}
	if schema.Type != "object" {
		return nil, fmt.Errorf("tool %q input schema must have type object: %w", tool.Name, ErrInvalidTool)
	}
	resolved, err := schema.Resolve(nil)
	if err != nil {
		return nil, fmt.Errorf("tool %q input schema: %w: %w", tool.Name, ErrInvalidTool, err)
	}
	accepted := propertyNames(&schema)

	return func(ctx context.Context, req *sdk.CallToolRequest) (result *sdk.CallToolResult, _ error) {
		args := req.Params.Arguments
		if len(args) == 0 {
			args = json.RawMessage(`{}`)
		}
		var instance any
		if err := json.Unmarshal(args, &instance); err != nil {
			return failure("invalid arguments: not a JSON document"), nil
		}
		if err := checkKeys(args); err != nil {
			return failure("invalid arguments: " + err.Error()), nil
		}
		if err := resolved.Validate(instance); err != nil {
			return failure(validationText(err, accepted)), nil
		}
		// EN: the handler gets the compact form of the document that was validated, with numbers kept exactly.
		// RU: обработчик получает компактную форму проверенного документа, числа сохраняются без изменений.
		var canonical bytes.Buffer
		if err := json.Compact(&canonical, args); err != nil {
			return failure("invalid arguments: not a JSON document"), nil
		}
		defer func() {
			if r := recover(); r != nil {
				logger.Error("tool panicked", "tool", tool.Name, "panic", fmt.Sprint(r), "stack", string(debug.Stack()))
				result = failure(internalErrorText)
			}
		}()
		out, err := tool.Handler(ctx, canonical.Bytes())
		if err != nil {
			var toolErr *ToolError
			if errors.As(err, &toolErr) {
				return failure(toolErr.Text), nil
			}
			logger.Error("tool failed", "tool", tool.Name, "error", err)
			return failure(internalErrorText), nil
		}
		return success(tool.Name, out, logger), nil
	}, nil
}

// EN: ErrAmbiguousKeys marks an arguments document with a repeated key or two keys that differ only in letter case.
// RU: ErrAmbiguousKeys помечает документ аргументов с повторяющимся ключом или двумя ключами, различающимися только регистром.
var ErrAmbiguousKeys = errors.New("ambiguous object keys")

// EN: checkKeys rejects a JSON document in which an object, at any depth, has a duplicate key or two keys that differ
// EN: only in letter case, because validator and handler could read such a document differently.
// RU: checkKeys отклоняет JSON-документ, в котором объект на любой глубине имеет повторяющийся ключ или два ключа,
// RU: различающихся только регистром, так как проверка и обработчик могли бы читать такой документ по-разному.
func checkKeys(raw []byte) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	return walkKeys(dec)
}

// EN: walkKeys consumes one JSON value from the decoder and checks the keys of every object inside it.
// RU: walkKeys читает одно JSON-значение из декодера и проверяет ключи каждого объекта внутри него.
func walkKeys(dec *json.Decoder) error {
	tok, err := dec.Token()
	if err != nil {
		return fmt.Errorf("read arguments: %w", err)
	}
	delim, ok := tok.(json.Delim)
	if !ok {
		return nil
	}
	if delim == '[' {
		for dec.More() {
			if err := walkKeys(dec); err != nil {
				return err
			}
		}
		_, err := dec.Token()
		return wrapRead(err)
	}
	seen := map[string]string{}
	for dec.More() {
		keyTok, err := dec.Token()
		if err != nil {
			return fmt.Errorf("read arguments: %w", err)
		}
		key, _ := keyTok.(string)
		folded := foldKey(key)
		if previous, exists := seen[folded]; exists {
			if previous == key {
				return fmt.Errorf("duplicate key %q: %w", key, ErrAmbiguousKeys)
			}
			return fmt.Errorf("keys %q and %q differ only in letter case: %w", previous, key, ErrAmbiguousKeys)
		}
		seen[folded] = key
		if err := walkKeys(dec); err != nil {
			return err
		}
	}
	_, err = dec.Token()
	return wrapRead(err)
}

// EN: foldKey maps a key to a canonical form under Unicode simple case folding, the rule encoding/json uses to match
// EN: object keys to struct fields: every rune is replaced by the smallest rune of its folding orbit.
// RU: foldKey приводит ключ к каноническому виду при простом сворачивании регистра Unicode, по которому encoding/json
// RU: сопоставляет ключи объекта с полями структуры: каждая руна заменяется наименьшей руной своей орбиты сворачивания.
func foldKey(key string) string {
	var b strings.Builder
	b.Grow(len(key))
	for _, r := range key {
		least := r
		for f := unicode.SimpleFold(r); f != r; f = unicode.SimpleFold(f) {
			least = min(least, f)
		}
		b.WriteRune(least)
	}
	return b.String()
}

// EN: wrapRead adds context to a decoder error and keeps nil as nil.
// RU: wrapRead добавляет контекст к ошибке декодера и сохраняет nil как nil.
func wrapRead(err error) error {
	if err != nil {
		return fmt.Errorf("read arguments: %w", err)
	}
	return nil
}

// EN: propertyNames lists the top-level property names of a schema in alphabetical order.
// RU: propertyNames перечисляет имена свойств верхнего уровня схемы по алфавиту.
func propertyNames(schema *jsonschema.Schema) []string {
	names := make([]string, 0, len(schema.Properties))
	for name := range schema.Properties {
		names = append(names, name)
	}
	sort.Strings(names)
	return names
}

// EN: validationText builds the client-facing validation message; it holds the schema violation and the accepted properties only.
// RU: validationText строит сообщение о нарушении схемы для клиента; оно содержит только нарушение и допустимые свойства.
func validationText(err error, accepted []string) string {
	msg := "invalid arguments: " + err.Error()
	if len(accepted) > 0 {
		msg += " (accepted properties: " + strings.Join(accepted, ", ") + ")"
	}
	return msg
}

// EN: failure builds an error result with a text message.
// RU: failure строит результат-ошибку с текстовым сообщением.
func failure(text string) *sdk.CallToolResult {
	return &sdk.CallToolResult{IsError: true, Content: []sdk.Content{&sdk.TextContent{Text: text}}}
}

// EN: success builds a result with the structured value and its JSON text form; an encoding failure is logged with
// EN: the tool name and reaches the client as the generic error text.
// RU: success строит результат со структурированным значением и его JSON-текстом; сбой кодирования журналируется
// RU: с именем инструмента и доходит до клиента как общий текст ошибки.
func success(toolName string, out any, logger *slog.Logger) *sdk.CallToolResult {
	encoded, err := json.Marshal(out)
	if err != nil {
		logger.Error("encode tool result", "tool", toolName, "error", err)
		return failure(internalErrorText)
	}
	return &sdk.CallToolResult{
		Content:           []sdk.Content{&sdk.TextContent{Text: string(encoded)}},
		StructuredContent: json.RawMessage(encoded),
	}
}

// EN: DrainTimeout bounds how long Serve waits for in-flight calls after the transport closes or the context ends.
// RU: DrainTimeout ограничивает, как долго Serve ждет незавершенные вызовы после закрытия транспорта или отмены контекста.
const DrainTimeout = 2 * time.Second

// EN: watchedTransport reports the first read failure of the connection, which means the peer is gone.
// RU: watchedTransport сообщает о первой ошибке чтения соединения, что означает уход собеседника.
type watchedTransport struct {
	sdk.Transport

	closed chan struct{}
	once   sync.Once
}

// EN: Connect connects the wrapped transport and watches its reads.
// RU: Connect подключает обернутый транспорт и следит за его чтением.
func (w *watchedTransport) Connect(ctx context.Context) (sdk.Connection, error) {
	conn, err := w.Transport.Connect(ctx)
	if err != nil {
		return nil, fmt.Errorf("connect transport: %w", err)
	}
	return &watchedConn{Connection: conn, owner: w}, nil
}

// EN: watchedConn signals the owner when Read fails.
// RU: watchedConn сигнализирует владельцу, когда Read завершается ошибкой.
type watchedConn struct {
	sdk.Connection

	owner *watchedTransport
}

// EN: Read reads the next message and signals the owner on failure.
// RU: Read читает следующее сообщение и при ошибке сигнализирует владельцу.
func (c *watchedConn) Read(ctx context.Context) (jsonrpc.Message, error) {
	msg, err := c.Connection.Read(ctx)
	if err != nil {
		c.owner.once.Do(func() { close(c.owner.closed) })
		return nil, err //nolint:wrapcheck // the error is passed through unchanged to the protocol layer.
	}
	return msg, nil
}

// EN: Serve runs the server on the transport and returns nil when the client closes it; in-flight calls get DrainTimeout to finish.
// RU: Serve запускает сервер на транспорте и возвращает nil, когда клиент его закрывает; незавершенным вызовам дается DrainTimeout.
func Serve(ctx context.Context, srv *sdk.Server, transport sdk.Transport) error {
	watched := &watchedTransport{Transport: transport, closed: make(chan struct{})}
	session, err := srv.Connect(ctx, watched, nil)
	if err != nil {
		return classify(ctx, err)
	}
	done := make(chan error, 1)
	go func() { done <- session.Wait() }()

	select {
	case err = <-done:
		return classify(ctx, err)
	case <-ctx.Done():
		go func() { _ = session.Close() }()
	case <-watched.closed:
	}
	timer := time.NewTimer(DrainTimeout)
	defer timer.Stop()
	select {
	case err = <-done:
		return classify(ctx, err)
	case <-timer.C:
		return nil
	}
}

// EN: classify maps the end of a session to the result of Serve.
// RU: classify переводит завершение сессии в результат Serve.
func classify(ctx context.Context, err error) error {
	switch {
	case err == nil, errors.Is(err, io.EOF), errors.Is(err, fs.ErrClosed), errors.Is(err, sdk.ErrConnectionClosed):
		return nil
	case ctx.Err() != nil && errors.Is(err, ctx.Err()):
		return nil
	default:
		return fmt.Errorf("serve mcp: %w", err)
	}
}
