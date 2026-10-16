package tools

import "go.uber.org/fx"

// EN: SubcommandsGroup is the fx value-group name that collects the extra subcommands of the `research` command.
// RU: SubcommandsGroup - имя группы значений fx, которая собирает дополнительные подкоманды команды `research`.
const SubcommandsGroup = "clodus.research.subcommands"

// EN: AsSubcommand registers a constructor returning a *cobra.Command into SubcommandsGroup.
// RU: AsSubcommand регистрирует конструктор, возвращающий *cobra.Command, в SubcommandsGroup.
func AsSubcommand(ctor any) fx.Option {
	return fx.Provide(fx.Annotate(ctor, fx.ResultTags(`group:"`+SubcommandsGroup+`"`)))
}
