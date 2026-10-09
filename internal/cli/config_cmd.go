package cli

import (
	"fmt"

	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: CredentialChecker reports the state of credential sources.
// RU: CredentialChecker сообщает о состоянии источников секретов.
type CredentialChecker interface {
	Check() secrets.Report
}

// EN: NewConfigCommand builds `clodus config --check [--json]`.
// RU: NewConfigCommand строит `clodus config --check [--json]`.
func NewConfigCommand(checker CredentialChecker) Command {
	cmd := &cobra.Command{
		Use:         "config",
		Short:       "Inspect configuration",
		Args:        cobra.NoArgs,
		Annotations: map[string]string{AnnotationNoStorage: "true"},
		RunE: func(cmd *cobra.Command, _ []string) error {
			check, err := cmd.Flags().GetBool("check")
			if err != nil {
				return fmt.Errorf("read check flag: %w", err)
			}
			if !check {
				return &UsageError{Msg: "nothing to do: pass --check"}
			}
			asJSON, err := cmd.Flags().GetBool("json")
			if err != nil {
				return fmt.Errorf("read json flag: %w", err)
			}
			report := checker.Check()
			if asJSON {
				return writeJSON(cmd, report)
			}
			if _, err := fmt.Fprintf(cmd.OutOrStdout(), "keychain: %s\n", report.Keychain); err != nil {
				return fmt.Errorf("write report: %w", err)
			}
			return nil
		},
	}
	cmd.Flags().Bool("check", false, "validate configuration and credential sources")
	cmd.Flags().Bool("json", false, "print JSON")
	return Command{Cmd: cmd}
}
