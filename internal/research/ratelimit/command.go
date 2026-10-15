package ratelimit

import (
	"errors"

	"github.com/spf13/cobra"
)

// EN: ErrNotReady reports a usage command run before the reporter was built.
// RU: ErrNotReady сообщает о запуске команды usage до построения Reporter.
var ErrNotReady = errors.New("usage reporter is not ready")

// EN: Source hands the reporter to the usage command, which is built before the storage exists.
// RU: Source передает Reporter команде usage, которая строится до появления хранилища.
type Source struct{}

// EN: NewSource builds an empty source.
// RU: NewSource строит пустой источник.
func NewSource() *Source { return &Source{} }

// EN: Bind stores the reporter.
// RU: Bind сохраняет Reporter.
func (s *Source) Bind(_ *Reporter) {}

// EN: Reporter returns the bound reporter or ErrNotReady.
// RU: Reporter возвращает привязанный Reporter или ErrNotReady.
func (s *Source) Reporter() (*Reporter, error) { return nil, ErrNotImplemented }

// EN: NewUsageCommand builds `usage [--session ID] [--json]`.
// RU: NewUsageCommand строит `usage [--session ID] [--json]`.
func NewUsageCommand(_ *Source) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "usage",
		Short: "Show the usage of the research providers",
		RunE:  func(*cobra.Command, []string) error { return ErrNotImplemented },
	}
	cmd.Flags().String("session", "", "session id")
	cmd.Flags().Bool("json", false, "print the report as one JSON line")
	return cmd
}
