package setup

import (
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: Module registers the `setup` command.
// RU: Module регистрирует команду `setup`.
var Module = fx.Module("setup", cli.AsCommand(NewCommand))
