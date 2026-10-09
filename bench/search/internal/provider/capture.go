package provider

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"

	"github.com/MorozFir/clodus/bench/search/internal/question"
	"github.com/MorozFir/clodus/bench/search/internal/record"
)

// capture reads results of a tool that cannot be called over HTTP (the built-in client tools)
// from files recorded in a scripted client session.
// RU: Читает результаты инструмента, недоступного по HTTP (встроенные инструменты клиента),
// из файлов, записанных в скриптованной клиентской сессии.
type capture struct{ base }

func newCapture(cfg Config, id string) Candidate {
	return capture{base{id: id, classes: allClasses, cfg: cfg}}
}

func (capture) ReferenceOnly() bool { return true }

func (c capture) path(q question.Question) string {
	return filepath.Join(c.cfg.CaptureDir, c.id, q.ID+".json")
}

// Applies implements Applicable: a capture file must exist for the question.
// RU: Реализует Applicable: для вопроса должен существовать файл захвата.
func (c capture) Applies(q question.Question) (bool, string) {
	if c.cfg.CaptureDir == "" {
		return false, "no capture directory provided"
	}
	if _, err := os.Stat(c.path(q)); err != nil {
		return false, "no capture recorded for the question"
	}
	return true, ""
}

type captureFile struct {
	Items     []record.Item `json:"items"`
	Answer    string        `json:"answer"`
	LatencyMS *int64        `json:"latency_ms"`
	CostUSD   *float64      `json:"cost_usd"`
}

func (c capture) Search(_ context.Context, q question.Question) (Response, error) {
	raw, err := os.ReadFile(c.path(q))
	if err != nil {
		return Response{}, fmt.Errorf("read capture: %w", err)
	}
	var f captureFile
	if err := json.Unmarshal(raw, &f); err != nil {
		return Response{}, fmt.Errorf("decode capture %s: %w", c.path(q), err)
	}
	return Response{Items: f.Items, Answer: f.Answer, Raw: raw, Attempts: 1, LatencyMS: f.LatencyMS, CostUSD: f.CostUSD}, nil
}
