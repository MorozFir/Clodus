package provider

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"
)

// DefaultMaxBytes is the response size limit; larger bodies are truncated.
// RU: Предел размера ответа; более крупные тела усекаются.
const DefaultMaxBytes int64 = 2 << 20

const maxRetryAfter = 10 * time.Second

// StatusError is returned for a non-2xx reply.
// RU: Возвращается для ответа с кодом не 2xx.
type StatusError struct {
	Code int
	Body string
}

// Error implements error.
// RU: Реализует error.
func (e *StatusError) Error() string {
	return fmt.Sprintf("http status %d: %s", e.Code, e.Body)
}

// Caller performs HTTP calls with one retry on 429 and a body size limit.
// RU: Выполняет HTTP-вызовы с одним повтором при 429 и ограничением размера тела.
type Caller struct {
	HTTP     *http.Client
	MaxBytes int64
	Backoff  time.Duration
}

// Reply is a successful HTTP reply.
// RU: Успешный HTTP-ответ.
type Reply struct {
	Body      []byte
	Header    http.Header
	Truncated bool
	Attempts  int
}

// Do sends req; on 429 it waits and retries once, other non-2xx replies become StatusError.
// RU: Отправляет req; при 429 ждёт и повторяет один раз, прочие не-2xx становятся StatusError.
func (c *Caller) Do(ctx context.Context, req *http.Request) (Reply, error) {
	limit := c.MaxBytes
	if limit <= 0 {
		limit = DefaultMaxBytes
	}
	for attempt := 1; ; attempt++ {
		r := req.Clone(ctx)
		if req.GetBody != nil {
			body, err := req.GetBody()
			if err != nil {
				return Reply{}, fmt.Errorf("rewind request body: %w", err)
			}
			r.Body = body
		}
		resp, err := c.HTTP.Do(r) //nolint:gosec // URL is built by the candidate client from fixed provider endpoints
		if err != nil {
			return Reply{Attempts: attempt}, fmt.Errorf("send request: %w", err)
		}
		body, truncated, err := readLimited(resp.Body, limit)
		_ = resp.Body.Close()
		if err != nil {
			return Reply{Attempts: attempt}, err
		}
		if resp.StatusCode == http.StatusTooManyRequests && attempt == 1 {
			if err := c.sleep(ctx, resp.Header.Get("Retry-After")); err != nil {
				return Reply{Attempts: attempt}, err
			}
			continue
		}
		if resp.StatusCode < 200 || resp.StatusCode > 299 {
			return Reply{Attempts: attempt}, &StatusError{Code: resp.StatusCode, Body: clip(string(body), 200)}
		}
		return Reply{Body: body, Header: resp.Header, Truncated: truncated, Attempts: attempt}, nil
	}
}

func (c *Caller) sleep(ctx context.Context, retryAfter string) error {
	d := c.Backoff
	if d == 0 {
		d = time.Second
	}
	if s, err := strconv.Atoi(retryAfter); err == nil && s > 0 {
		d = min(time.Duration(s)*time.Second, maxRetryAfter)
	}
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-ctx.Done():
		return fmt.Errorf("wait before retry: %w", ctx.Err())
	case <-t.C:
		return nil
	}
}

func readLimited(r io.Reader, limit int64) ([]byte, bool, error) {
	b, err := io.ReadAll(io.LimitReader(r, limit+1))
	if err != nil {
		return nil, false, fmt.Errorf("read response body: %w", err)
	}
	if int64(len(b)) > limit {
		return b[:limit], true, nil
	}
	return b, false, nil
}

// IsStatus reports whether err is a StatusError with the given code.
// RU: Сообщает, является ли err ошибкой StatusError с данным кодом.
func IsStatus(err error, code int) bool {
	var se *StatusError
	return errors.As(err, &se) && se.Code == code
}

func jsonRequest(ctx context.Context, method, url string, body []byte, headers map[string]string) (*http.Request, error) {
	var r io.Reader
	if body != nil {
		r = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, url, r)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	req.Header.Set("Accept", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	return req, nil
}
