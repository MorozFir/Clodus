package ratelimit

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: ErrNotReady reports a usage command run before the reporter was built.
// RU: ErrNotReady сообщает о запуске команды usage до построения Reporter.
var ErrNotReady = errors.New("usage reporter is not ready")

// EN: Source hands the reporter to the usage command, which is built before the storage exists.
// RU: Source передает Reporter команде usage, которая строится до появления хранилища.
type Source struct {
	mu       sync.Mutex
	reporter *Reporter
}

// EN: NewSource builds an empty source.
// RU: NewSource строит пустой источник.
func NewSource() *Source { return &Source{} }

// EN: Bind stores the reporter.
// RU: Bind сохраняет Reporter.
func (s *Source) Bind(r *Reporter) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.reporter = r
}

// EN: Reporter returns the bound reporter or ErrNotReady.
// RU: Reporter возвращает привязанный Reporter или ErrNotReady.
func (s *Source) Reporter() (*Reporter, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.reporter == nil {
		return nil, ErrNotReady
	}
	return s.reporter, nil
}

// EN: NewUsageCommand builds `usage [--session ID] [--json]`.
// RU: NewUsageCommand строит `usage [--session ID] [--json]`.
func NewUsageCommand(src *Source) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "usage",
		Short: "Show the usage of the research providers",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			defer resetFlags(cmd)
			session, _ := cmd.Flags().GetString("session")
			if cmd.Flags().Changed("session") && session == "" {
				return &cli.UsageError{Msg: "invalid argument for --session: must not be empty"}
			}
			reporter, err := src.Reporter()
			if err != nil {
				return err
			}
			if session == "" {
				session = reporter.tracker.SessionID()
			}
			report, err := reporter.Report(commandContext(cmd), session)
			if err != nil {
				return err
			}
			if asJSON, _ := cmd.Flags().GetBool("json"); asJSON {
				return printJSON(cmd.OutOrStdout(), report)
			}
			return printTable(cmd.OutOrStdout(), report)
		},
	}
	cmd.Flags().String("session", "", "session id (default: the session of this process)")
	cmd.Flags().Bool("json", false, "print the report as one JSON line")
	return cmd
}

// EN: resetFlags returns the flags of the command to their defaults, so that a repeated run of the same command object
// EN: in one process does not inherit the values of the previous run.
// RU: resetFlags возвращает флаги команды к значениям по умолчанию, чтобы повторный запуск того же объекта команды в
// RU: одном процессе не наследовал значения предыдущего запуска.
func resetFlags(cmd *cobra.Command) {
	for _, name := range []string{"session", "json"} {
		if f := cmd.Flags().Lookup(name); f != nil && f.Changed {
			_ = f.Value.Set(f.DefValue)
			f.Changed = false
		}
	}
}

// EN: commandContext returns the context of the command, or a background context when it has none.
// RU: commandContext возвращает контекст команды или фоновый контекст, если у нее его нет.
func commandContext(cmd *cobra.Command) context.Context {
	if ctx := cmd.Context(); ctx != nil {
		return ctx
	}
	return context.Background()
}

// EN: printJSON writes the report as one JSON line.
// RU: printJSON записывает отчет одной JSON-строкой.
func printJSON(w io.Writer, report Report) error {
	encoded, err := json.Marshal(report)
	if err != nil {
		return fmt.Errorf("encode report: %w", err)
	}
	if _, err := fmt.Fprintf(w, "%s\n", escapeControl(encoded)); err != nil {
		return fmt.Errorf("write report: %w", err)
	}
	return nil
}

// EN: printTable writes a short human-readable table of the report.
// RU: printTable записывает краткую читаемую таблицу отчета.
func printTable(w io.Writer, report Report) error {
	var sb strings.Builder
	fmt.Fprintf(&sb, "day: %s, session: %s\n", safe(report.Day), safe(report.Session))
	sb.WriteString("provider\ttoday\tsession\trate\tquota\tlast failure\n")
	for _, p := range report.Providers {
		rate, quota, failure := "-", "-", "-"
		if p.Rate != nil {
			rate = fmt.Sprintf("%d/%ds", p.Rate.Requests, p.Rate.IntervalSeconds)
		}
		if p.Quota > 0 {
			quota = fmt.Sprint(p.Quota)
		}
		if p.LastFailure != nil {
			failure = safe(p.LastFailure.Reason) + " at " + p.LastFailure.At.UTC().Format("2006-01-02T15:04:05Z")
		}
		fmt.Fprintf(&sb, "%s\t%d\t%d\t%s\t%s\t%s\n", safe(p.Provider), p.RequestsToday, p.RequestsSession, rate, quota, failure)
	}
	if _, err := io.WriteString(w, sb.String()); err != nil {
		return fmt.Errorf("write report: %w", err)
	}
	return nil
}

// EN: safe replaces control characters of a stored string with U+FFFD before it is written to a terminal: C0 controls
// EN: except tab, DEL and C1 controls; newline is replaced as well so that a value cannot forge a table row.
// RU: safe заменяет управляющие символы сохраненной строки на U+FFFD перед записью в терминал: C0, кроме табуляции,
// RU: DEL и C1; перевод строки тоже заменяется, чтобы значение не могло подделать строку таблицы.
func safe(s string) string {
	return strings.Map(func(r rune) rune {
		if (r < 0x20 && r != '\t') || r == 0x7f || (r >= 0x80 && r <= 0x9f) {
			return utf8.RuneError
		}
		return r
	}, s)
}

// EN: escapeControl rewrites DEL and C1 control characters in encoded JSON as \u escapes. Such characters occur only
// EN: inside strings, so the document stays valid and decodes to the same values.
// RU: escapeControl переписывает DEL и управляющие символы C1 в закодированном JSON как \u-последовательности. Такие
// RU: символы встречаются только внутри строк, поэтому документ остается корректным и декодируется в те же значения.
func escapeControl(encoded []byte) []byte {
	var sb strings.Builder
	for _, r := range string(encoded) {
		if r == 0x7f || (r >= 0x80 && r <= 0x9f) {
			fmt.Fprintf(&sb, `\u%04x`, r)
			continue
		}
		sb.WriteRune(r)
	}
	return []byte(sb.String())
}
