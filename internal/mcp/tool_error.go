package mcp

// EN: ToolError is a handler error whose text reaches the client as an error result; it carries a client-facing message only.
// RU: ToolError - ошибка обработчика, текст которой доходит до клиента в виде результата-ошибки; содержит только сообщение для клиента.
type ToolError struct {
	Text string
}

// EN: Error returns the client-facing text.
// RU: Error возвращает текст для клиента.
func (e *ToolError) Error() string { return e.Text }

// EN: NewToolError builds a ToolError with the given client-facing text.
// RU: NewToolError строит ToolError с заданным текстом для клиента.
func NewToolError(text string) *ToolError { return &ToolError{Text: text} }
