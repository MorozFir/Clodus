package agentdef

import (
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: Module registers the agent command.
// RU: Module регистрирует команду agent.
var Module = fx.Module("agentdef", cli.AsCommand(NewAgentCommand))
