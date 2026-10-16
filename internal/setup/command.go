package setup

import (
	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: NewCommand builds `clodus setup` over the real environment.
// RU: NewCommand строит `clodus setup` над реальным окружением.
func NewCommand() cli.Command { return NewCommandWithEnv(DefaultEnv) }

// EN: NewCommandWithEnv builds `clodus setup` over the environment that newEnv returns for the streams of one run.
// RU: NewCommandWithEnv строит `clodus setup` над окружением, которое newEnv возвращает для потоков одного запуска.
func NewCommandWithEnv(newEnv func(Streams) Env) cli.Command {
	_ = newEnv
	cmd := &cobra.Command{
		Use:         "setup",
		Short:       "Choose services and providers, store keys and register the clients",
		Args:        cobra.NoArgs,
		Annotations: map[string]string{cli.AnnotationNoStorage: "true"},
		RunE:        func(*cobra.Command, []string) error { return ErrNotImplemented },
	}
	flags := cmd.Flags()
	flags.String("answers", "", "answers file")
	flags.Bool("yes", false, "do not ask questions")
	flags.Bool("check", false, "report the status of every component")
	flags.Bool("json", false, "print the check report as JSON")
	flags.Bool("purge-credentials", false, "delete the keychain entries of removed providers")
	flags.String("source", "", "directory with agents/ and deploy/")
	flags.String("root", ".", "project root")
	flags.String("codex-config", "", "path of the Codex config.toml")
	flags.String("binary", "", "clodus binary name or path")
	flags.String("searxng", "", "none, managed or the URL of an existing instance")
	flags.Bool("allow-public-searxng", false, "allow a public SearXNG host")
	flags.String("providers", "", "comma-separated provider ids")
	flags.String("clients", "", "comma-separated clients")
	return cli.Command{Cmd: cmd}
}
