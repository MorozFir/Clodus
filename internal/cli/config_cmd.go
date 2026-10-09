package cli

import (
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
	_ = checker
	cmd := &cobra.Command{
		Use:   "config",
		Short: "Inspect configuration",
		RunE:  func(*cobra.Command, []string) error { return ErrNotImplemented },
	}
	cmd.Flags().Bool("check", false, "validate configuration and credential sources")
	cmd.Flags().Bool("json", false, "print JSON")
	return Command{Cmd: cmd}
}
