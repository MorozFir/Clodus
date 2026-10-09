// EN: Package cli holds the cobra root command and the command registration contract.
// RU: Пакет cli содержит корневую команду cobra и контракт регистрации команд.
package cli

import (
	"fmt"
	"sort"

	"github.com/spf13/cobra"
	"go.uber.org/fx"

	"github.com/MorozFir/clodus/internal/secrets"
)

// EN: CommandsGroup is the fx value-group name that collects Command values.
// RU: CommandsGroup - имя группы значений fx, которая собирает значения Command.
const CommandsGroup = "clodus.commands"

// EN: AnnotationNoStorage marks a command (and its subcommands) that works without the state store and the audit log.
// RU: AnnotationNoStorage помечает команду (и ее подкоманды), которая работает без хранилища состояния и журнала аудита.
const AnnotationNoStorage = "clodus.no-storage"

// EN: NeedsStorage reports whether the command selected by args requires the state store and the audit log.
// RU: NeedsStorage сообщает, нужны ли выбранной по args команде хранилище состояния и журнал аудита.
func NeedsStorage(root *cobra.Command, args []string) bool {
	for _, a := range args {
		if a == "--" {
			break
		}
		if a == "-h" || a == "--help" {
			return false
		}
	}
	root.InitDefaultHelpCmd()
	root.InitDefaultCompletionCmd()
	for _, name := range []string{"help", "completion"} {
		if c, _, err := root.Find([]string{name}); err == nil && c != root {
			if c.Annotations == nil {
				c.Annotations = map[string]string{}
			}
			c.Annotations[AnnotationNoStorage] = "true"
		}
	}
	found, _, err := root.Find(args)
	if err != nil {
		return false
	}
	for c := found; c != nil && c.HasParent(); c = c.Parent() {
		if c.Annotations[AnnotationNoStorage] == "true" {
			return false
		}
	}
	return found != root
}

// EN: Command is a cobra command with the help group it is listed under; an empty Group lists it ungrouped.
// RU: Command - команда cobra с группой справки, в которой она показывается; пустая Group оставляет ее без группы.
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

// EN: Module is the fx module of the cli package; it provides the root command and the core commands.
// RU: Module - fx-модуль пакета cli; он поставляет корневую команду и базовые команды.
var Module = fx.Module("cli",
	fx.Provide(
		NewRoot,
		func(r *secrets.Resolver) CredentialChecker { return r },
	),
	AsCommand(NewVersionCommand),
	AsCommand(NewConfigCommand),
	AsCommand(NewServeCommand),
)

// EN: AsCommand registers a constructor returning a Command into CommandsGroup.
// RU: AsCommand регистрирует конструктор, возвращающий Command, в CommandsGroup.
func AsCommand(ctor any) fx.Option {
	return fx.Provide(fx.Annotate(ctor, fx.ResultTags(`group:"`+CommandsGroup+`"`)))
}

// EN: NewRoot builds the root command, one help group per distinct Command.Group.
// RU: NewRoot строит корневую команду, по одной группе справки на каждое различное Command.Group.
func NewRoot(p RootParams) *cobra.Command {
	root := &cobra.Command{
		Use:           "clodus",
		Short:         "Toolkit for enterprise development",
		SilenceUsage:  true,
		SilenceErrors: true,
		RunE: func(cmd *cobra.Command, _ []string) error {
			if err := cmd.Help(); err != nil {
				return fmt.Errorf("print help: %w", err)
			}
			return nil
		},
		Args: func(cmd *cobra.Command, args []string) error {
			if len(args) == 0 {
				return nil
			}
			return &UsageError{Msg: fmt.Sprintf("unknown command %q for %q", args[0], cmd.CommandPath())}
		},
	}
	root.SetFlagErrorFunc(func(_ *cobra.Command, err error) error {
		return &UsageError{Msg: err.Error()}
	})

	groups := map[string]bool{}
	for _, c := range p.Commands {
		if c.Group != "" {
			groups[c.Group] = true
		}
	}
	titles := make([]string, 0, len(groups))
	for title := range groups {
		titles = append(titles, title)
	}
	sort.Strings(titles)
	for _, title := range titles {
		root.AddGroup(&cobra.Group{ID: title, Title: title})
	}
	for _, c := range p.Commands {
		c.Cmd.GroupID = c.Group
		c.Cmd.SilenceUsage = true
		c.Cmd.SilenceErrors = true
		root.AddCommand(c.Cmd)
	}
	return root
}
