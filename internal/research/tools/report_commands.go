package tools

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"

	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/research/report"
)

// EN: maxReportBytes bounds the size of a report read from a file or from standard input.
// RU: maxReportBytes ограничивает размер отчета, читаемого из файла или стандартного ввода.
const maxReportBytes = 8 << 20

// EN: ErrReportInvalid marks a validate run in which the report is invalid or citations failed verification.
// RU: ErrReportInvalid помечает запуск validate, в котором отчет недопустим или цитаты не прошли проверку.
var ErrReportInvalid = errors.New("report is not valid")

// EN: validateReportCommand builds `validate <file|-> [--verify] [--fix] [--session S] [--json]`; it exits with code 1
// EN: when the report is invalid or citations fail and are not fixed.
// RU: validateReportCommand строит `validate <file|-> [--verify] [--fix] [--session S] [--json]`; завершается с кодом 1,
// RU: если отчет недопустим или цитаты не прошли проверку и не исправлены.
func validateReportCommand(get serviceGetter) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "validate <file|->",
		Short: "Validate a research report JSON file (or stdin with -) and optionally verify its citations",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			in := ValidateReportInput{}
			in.Verify, _ = cmd.Flags().GetBool("verify")
			in.Fix, _ = cmd.Flags().GetBool("fix")
			in.SessionID, _ = cmd.Flags().GetString("session")
			if cmd.Flags().Changed("session") && in.SessionID == "" {
				return &cli.UsageError{Msg: "invalid value for --session: must not be empty"}
			}
			data, err := readReportInput(cmd, args[0])
			if err != nil {
				return err
			}
			in.Report = data
			svc, err := get()
			if err != nil {
				return err
			}
			out, err := svc.ValidateReport(commandContext(cmd), in)
			if err != nil {
				return fmt.Errorf("research validate: %w", err)
			}
			if asJSON, _ := cmd.Flags().GetBool("json"); asJSON {
				err = printJSON(cmd.OutOrStdout(), out)
			} else {
				err = printValidate(cmd.OutOrStdout(), out)
			}
			if err != nil {
				return err
			}
			if !out.Valid {
				return fmt.Errorf("research validate: %w", ErrReportInvalid)
			}
			return nil
		},
	}
	cmd.Flags().Bool("verify", false, "check citations against the session fetch log and the working directory")
	cmd.Flags().Bool("fix", false, "remove failed citations and mark findings left without citations as unverified")
	cmd.Flags().String("session", "", "fetch log session id")
	cmd.Flags().Bool("json", false, "print the tool result as one JSON line")
	return cmd
}

// EN: saveReportCommand builds `save <file|-> [--slug S] [--overwrite] [--json]`.
// RU: saveReportCommand строит `save <file|-> [--slug S] [--overwrite] [--json]`.
func saveReportCommand(get serviceGetter) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "save <file|->",
		Short: "Validate a research report JSON file (or stdin with -) and save it under memory-bank/research",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			in := SaveReportInput{}
			in.Slug, _ = cmd.Flags().GetString("slug")
			in.Overwrite, _ = cmd.Flags().GetBool("overwrite")
			if cmd.Flags().Changed("slug") {
				if err := report.CheckSlug(in.Slug); err != nil {
					return &cli.UsageError{Msg: "invalid value for --slug: " + err.Error()}
				}
			}
			data, err := readReportInput(cmd, args[0])
			if err != nil {
				return err
			}
			in.Report = data
			svc, err := get()
			if err != nil {
				return err
			}
			out, err := svc.SaveReport(commandContext(cmd), in)
			if err != nil {
				return fmt.Errorf("research save: %w", err)
			}
			if asJSON, _ := cmd.Flags().GetBool("json"); asJSON {
				return printJSON(cmd.OutOrStdout(), out)
			}
			if _, err := fmt.Fprintf(cmd.OutOrStdout(), "saved %s\n", safe(out.Path)); err != nil {
				return fmt.Errorf("write result: %w", err)
			}
			return nil
		},
	}
	cmd.Flags().String("slug", "", "file name without extension")
	cmd.Flags().Bool("overwrite", false, "replace an existing file instead of adding a numeric suffix")
	cmd.Flags().Bool("json", false, "print the tool result as one JSON line")
	return cmd
}

// EN: readReportInput reads the report from the named file, or from standard input for "-", up to maxReportBytes.
// RU: readReportInput читает отчет из указанного файла или, для "-", из стандартного ввода, не более maxReportBytes.
func readReportInput(cmd *cobra.Command, source string) (json.RawMessage, error) {
	var reader io.Reader
	if source == "-" {
		reader = cmd.InOrStdin()
	} else {
		// EN: G304: the user names the report file.
		// RU: G304: файл отчета называет пользователь.
		f, err := os.Open(source) //nolint:gosec // G304: see the comment above.
		if err != nil {
			return nil, fmt.Errorf("read report: %w", err)
		}
		defer func() { _ = f.Close() }()
		reader = f
	}
	data, err := io.ReadAll(io.LimitReader(reader, maxReportBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read report %s: %w", source, err)
	}
	if len(data) > maxReportBytes {
		return nil, fmt.Errorf("read report %s: larger than %d bytes", source, maxReportBytes)
	}
	return data, nil
}

// EN: printValidate writes a short human-readable account of a validation result.
// RU: printValidate записывает краткий читаемый отчет о результате проверки.
func printValidate(w io.Writer, out ValidateReportOutput) error {
	var sb strings.Builder
	if out.Valid {
		sb.WriteString("valid\n")
	} else {
		sb.WriteString("invalid\n")
	}
	for _, v := range out.Violations {
		fmt.Fprintf(&sb, "%s: %s\n", safe(v.Path), safe(v.Message))
	}
	for _, f := range out.Failures {
		fmt.Fprintf(&sb, "findings[%d].citations[%d]: %s\n", f.Finding, f.Citation, f.Reason)
	}
	if out.Valid && len(out.Failures) > 0 && out.Report != nil {
		encoded, err := json.MarshalIndent(out.Report, "", "  ")
		if err != nil {
			return fmt.Errorf("encode repaired report: %w", err)
		}
		fmt.Fprintf(&sb, "repaired report:\n%s\n", safe(string(encoded)))
	}
	if _, err := io.WriteString(w, sb.String()); err != nil {
		return fmt.Errorf("write result: %w", err)
	}
	return nil
}
