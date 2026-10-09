// Package score synthesizes answers from tool results, judges them, checks citations,
// builds the human spot-check sheet and aggregates the summary.
// RU: Пакет синтезирует ответы из результатов инструментов, оценивает их, проверяет цитаты,
// строит лист выборочной проверки человеком и агрегирует сводку.
package score

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"
)

// Completion is the reply of a text-generation model.
// RU: Ответ модели генерации текста.
type Completion struct {
	Text             string
	PromptTokens     int
	CompletionTokens int
}

// Completer produces a completion for a system and a user message.
// RU: Формирует ответ на системное и пользовательское сообщения.
type Completer interface {
	Complete(ctx context.Context, system, user string) (Completion, error)
}

// ChatClient talks to an OpenAI-compatible chat completions endpoint.
// RU: Клиент OpenAI-совместимого эндпойнта chat completions.
type ChatClient struct {
	BaseURL string
	APIKey  string
	Model   string
	HTTP    *http.Client
}

// ErrNoModel is returned when the judge model is not configured.
// RU: Возвращается, если модель-судья не настроена.
var ErrNoModel = errors.New("judge model is not configured: set JUDGE_BASE_URL, JUDGE_API_KEY and JUDGE_MODEL")

// NewChatClient builds a client from environment variables JUDGE_BASE_URL, JUDGE_API_KEY, JUDGE_MODEL.
// RU: Строит клиента из переменных окружения JUDGE_BASE_URL, JUDGE_API_KEY, JUDGE_MODEL.
func NewChatClient(getenv func(string) string) (*ChatClient, error) {
	c := &ChatClient{
		BaseURL: strings.TrimRight(getenv("JUDGE_BASE_URL"), "/"),
		APIKey:  getenv("JUDGE_API_KEY"),
		Model:   getenv("JUDGE_MODEL"),
		HTTP:    &http.Client{Timeout: 120 * time.Second},
	}
	if c.BaseURL == "" || c.Model == "" {
		return nil, ErrNoModel
	}
	return c, nil
}

// Complete implements Completer with temperature zero.
// RU: Реализует Completer с нулевой температурой.
func (c *ChatClient) Complete(ctx context.Context, system, user string) (Completion, error) {
	body, err := json.Marshal(map[string]any{
		"model": c.Model, "temperature": 0,
		"messages": []map[string]string{{"role": "system", "content": system}, {"role": "user", "content": user}},
	})
	if err != nil {
		return Completion{}, fmt.Errorf("marshal chat request: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.BaseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return Completion{}, fmt.Errorf("build chat request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if c.APIKey != "" {
		req.Header.Set("Authorization", "Bearer "+c.APIKey)
	}
	resp, err := c.HTTP.Do(req) //nolint:gosec // endpoint is operator-provided configuration
	if err != nil {
		return Completion{}, fmt.Errorf("send chat request: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()
	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
		Usage struct {
			Prompt     int `json:"prompt_tokens"`
			Completion int `json:"completion_tokens"`
		} `json:"usage"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil {
		return Completion{}, fmt.Errorf("decode chat response (status %d): %w", resp.StatusCode, err)
	}
	if resp.StatusCode/100 != 2 || len(out.Choices) == 0 {
		return Completion{}, fmt.Errorf("chat request failed: status %d", resp.StatusCode)
	}
	return Completion{Text: out.Choices[0].Message.Content, PromptTokens: out.Usage.Prompt, CompletionTokens: out.Usage.Completion}, nil
}
