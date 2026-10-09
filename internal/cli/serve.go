package cli

import (
	"log/slog"

	"github.com/spf13/cobra"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/mcp"
)

// EN: ServeParams are the inputs of NewServeCommand.
// RU: ServeParams - входные данные NewServeCommand.
type ServeParams struct {
	fx.In

	Tools  []mcp.Tool `group:"clodus.mcp.tools"`
	Logger *slog.Logger
}

// EN: NewServeCommand builds `clodus serve --mcp [--read-only]`.
// RU: NewServeCommand строит `clodus serve --mcp [--read-only]`.
func NewServeCommand(p ServeParams) Command {
	_ = p
	cmd := &cobra.Command{
		Use:   "serve",
		Short: "Run the MCP server",
		RunE:  func(*cobra.Command, []string) error { return ErrNotImplemented },
	}
	cmd.Flags().Bool("mcp", false, "serve MCP on stdio")
	cmd.Flags().Bool("read-only", false, "do not register write tools")
	return Command{Cmd: cmd}
}
