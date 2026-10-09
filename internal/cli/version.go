package cli

import "github.com/spf13/cobra"

// EN: Version and Commit are set at link time with -ldflags -X.
// RU: Version и Commit задаются при компоновке через -ldflags -X.
var (
	Version string
	Commit  string
)

// EN: NewVersionCommand builds `clodus version [--json]`.
// RU: NewVersionCommand строит `clodus version [--json]`.
func NewVersionCommand() Command {
	cmd := &cobra.Command{
		Use:   "version",
		Short: "Print version information",
		RunE:  func(*cobra.Command, []string) error { return ErrNotImplemented },
	}
	cmd.Flags().Bool("json", false, "print JSON")
	return Command{Cmd: cmd}
}
