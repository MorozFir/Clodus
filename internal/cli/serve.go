package cli

import (
	"fmt"
	"io"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	sdk "github.com/modelcontextprotocol/go-sdk/mcp"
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
	cmd := &cobra.Command{
		Use:   "serve",
		Short: "Run the MCP server",
		Args:  cobra.NoArgs,
		RunE: func(cmd *cobra.Command, _ []string) error {
			asMCP, err := cmd.Flags().GetBool("mcp")
			if err != nil {
				return fmt.Errorf("read mcp flag: %w", err)
			}
			if !asMCP {
				return &UsageError{Msg: "no transport selected: pass --mcp"}
			}
			readOnly, err := cmd.Flags().GetBool("read-only")
			if err != nil {
				return fmt.Errorf("read read-only flag: %w", err)
			}
			ctx, stop := signal.NotifyContext(cmd.Context(), os.Interrupt, syscall.SIGTERM)
			defer stop()
			srv := mcp.NewServer(p.Tools, mcp.Options{ReadOnly: readOnly, Logger: p.Logger})
			transport := &sdk.IOTransport{
				Reader: io.NopCloser(cmd.InOrStdin()),
				Writer: nopWriteCloser{cmd.OutOrStdout()},
			}
			if err := mcp.Serve(ctx, srv, transport); err != nil {
				return fmt.Errorf("serve: %w", err)
			}
			return nil
		},
	}
	cmd.Flags().Bool("mcp", false, "serve MCP on stdio")
	cmd.Flags().Bool("read-only", false, "do not register write tools")
	return Command{Cmd: cmd}
}

// EN: nopWriteCloser leaves the underlying writer open when the transport closes.
// RU: nopWriteCloser оставляет нижележащий writer открытым при закрытии транспорта.
type nopWriteCloser struct{ io.Writer }

// EN: Close does nothing.
// RU: Close ничего не делает.
func (nopWriteCloser) Close() error { return nil }
