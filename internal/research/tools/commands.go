package tools

import (
	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: NewCommand builds the `research` command group (web-search, docs-search, code-search, paper-search, fetch).
// RU: NewCommand строит группу команд `research` (web-search, docs-search, code-search, paper-search, fetch).
func NewCommand(_ *Service) cli.Command {
	return cli.Command{Group: "research", Cmd: &cobra.Command{Use: "research", Short: "Research gateway"}}
}
