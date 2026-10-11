package tools

import (
	"fmt"

	"github.com/spf13/cobra"
)

// EN: validateReportCommand builds `validate <file|-> [--verify] [--fix] [--session S] [--json]`.
// RU: validateReportCommand строит `validate <file|-> [--verify] [--fix] [--session S] [--json]`.
func validateReportCommand(_ serviceGetter) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "validate <file|->",
		Short: "Validate a research report JSON file (or stdin with -) and optionally verify its citations",
		Args:  cobra.ArbitraryArgs,
		RunE: func(_ *cobra.Command, _ []string) error {
			return fmt.Errorf("research validate: %w", ErrNotImplemented)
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
func saveReportCommand(_ serviceGetter) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "save <file|->",
		Short: "Validate a research report JSON file (or stdin with -) and save it under memory-bank/research",
		Args:  cobra.ArbitraryArgs,
		RunE: func(_ *cobra.Command, _ []string) error {
			return fmt.Errorf("research save: %w", ErrNotImplemented)
		},
	}
	cmd.Flags().String("slug", "", "file name without extension")
	cmd.Flags().Bool("overwrite", false, "replace an existing file instead of adding a numeric suffix")
	cmd.Flags().Bool("json", false, "print the tool result as one JSON line")
	return cmd
}

// EN: NewReportCommands builds the report subcommands; they are not part of the research group yet, the implementation wires them in.
// RU: NewReportCommands строит подкоманды отчетов; в группу research они пока не входят, их подключит реализация.
func NewReportCommands(svc *Service) []*cobra.Command {
	get := fixedService(svc)
	return []*cobra.Command{validateReportCommand(get), saveReportCommand(get)}
}
