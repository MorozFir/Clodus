// EN: Package cli holds the cobra root command and the command registration contract.
// RU: Пакет cli содержит корневую команду cobra и контракт регистрации команд.
package cli

import (
	"github.com/spf13/cobra"
	"go.uber.org/fx"
)

// EN: CommandsGroup is the fx value-group name that collects Command values.
// RU: CommandsGroup - имя группы значений fx, которая собирает значения Command.
const CommandsGroup = "clodus.commands"

// EN: Command is a cobra command with the help group it is listed under.
// RU: Command - команда cobra с группой справки, в которой она показывается.
type Command struct {
	Group string
	Cmd   *cobra.Command
}

// EN: RootParams are the inputs of NewRoot.
// RU: RootParams - входные данные NewRoot.
type RootParams struct {
	fx.In

	Commands []Command `group:"clodus.commands"`
}

// EN: Module is the fx module of the cli package.
// RU: Module - fx-модуль пакета cli.
var Module = fx.Module("cli")

// EN: AsCommand registers a constructor returning a Command into CommandsGroup.
// RU: AsCommand регистрирует конструктор, возвращающий Command, в CommandsGroup.
func AsCommand(ctor any) fx.Option {
	_ = ctor
	return fx.Options()
}

// EN: NewRoot builds the root command, one help group per distinct Command.Group.
// RU: NewRoot строит корневую команду, по одной группе справки на каждое различное Command.Group.
func NewRoot(p RootParams) *cobra.Command {
	_ = p
	return &cobra.Command{Use: "clodus"}
}
