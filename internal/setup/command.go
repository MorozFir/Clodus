package setup

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: NewCommand builds `clodus setup` over the real environment.
// RU: NewCommand строит `clodus setup` над реальным окружением.
func NewCommand() cli.Command { return NewCommandWithEnv(DefaultEnv) }

// EN: setupFlags are the values of the flags of `clodus setup`.
// RU: setupFlags - значения флагов `clodus setup`.
type setupFlags struct {
	answers, source, root, codexConfig, binary   string
	searxng, providers, clients                  string
	yes, check, asJSON, purge, allowPublicSearXN bool
}

// EN: NewCommandWithEnv builds `clodus setup` over the environment that newEnv returns for the streams of one run.
// RU: NewCommandWithEnv строит `clodus setup` над окружением, которое newEnv возвращает для потоков одного запуска.
func NewCommandWithEnv(newEnv func(Streams) Env) cli.Command {
	var f setupFlags
	cmd := &cobra.Command{
		Use:         "setup",
		Short:       "Choose services and providers, store keys and register the clients",
		Args:        cobra.NoArgs,
		Annotations: map[string]string{cli.AnnotationNoStorage: "true"},
		RunE: func(cmd *cobra.Command, _ []string) error {
			ctx := cmd.Context()
			if ctx == nil {
				ctx = context.Background()
			}
			env := newEnv(Streams{In: cmd.InOrStdin(), Out: cmd.OutOrStdout(), Err: cmd.ErrOrStderr()})
			return runSetup(ctx, cmd, env, f)
		},
	}
	flags := cmd.Flags()
	flags.StringVar(&f.answers, "answers", "", "answers file")
	flags.BoolVar(&f.yes, "yes", false, "do not ask questions")
	flags.BoolVar(&f.check, "check", false, "report the status of every component")
	flags.BoolVar(&f.asJSON, "json", false, "print the check report as JSON")
	flags.BoolVar(&f.purge, "purge-credentials", false, "delete the keychain entries of removed providers")
	flags.StringVar(&f.source, "source", "", "directory with agents/ and deploy/")
	flags.StringVar(&f.root, "root", ".", "project root")
	flags.StringVar(&f.codexConfig, "codex-config", "", "path of the Codex config.toml")
	flags.StringVar(&f.binary, "binary", "", "clodus binary name or path")
	flags.StringVar(&f.searxng, "searxng", "", "none, managed or the URL of an existing instance")
	flags.BoolVar(&f.allowPublicSearXN, "allow-public-searxng", false, "allow a public SearXNG host")
	flags.StringVar(&f.providers, "providers", "", "comma-separated provider ids")
	flags.StringVar(&f.clients, "clients", "", "comma-separated clients")
	return cli.Command{Cmd: cmd}
}

// EN: runSetup resolves the paths, then checks, applies non-interactive answers or asks the questions and applies them.
// RU: runSetup определяет пути, затем проверяет, применяет неинтерактивные ответы либо задает вопросы и применяет их.
func runSetup(ctx context.Context, cmd *cobra.Command, env Env, f setupFlags) error {
	root, err := filepath.Abs(f.root)
	if err != nil {
		return fmt.Errorf("resolve project root: %w", err)
	}
	env.Root = root
	if f.source != "" {
		env.Source = f.source
	}
	if f.codexConfig != "" {
		env.CodexConfig = f.codexConfig
	}
	if env.Source == "" {
		env.Source = defaultSource(env)
	}
	if f.check {
		return runCheck(ctx, cmd, env, f)
	}
	answers, err := collectAnswers(cmd, env, f)
	if err != nil {
		return err
	}
	res, err := Apply(ctx, env, answers, ApplyOptions{PurgeCredentials: f.purge, Binary: f.binary})
	if err != nil {
		return err
	}
	return printSummary(env, res)
}

// EN: runCheck prints the check report and fails when a component is not ok.
// RU: runCheck печатает отчет проверки и завершается ошибкой, если компонент не в порядке.
func runCheck(ctx context.Context, cmd *cobra.Command, env Env, f setupFlags) error {
	report := Check(ctx, env, CheckOptions{Clients: splitList(f.clients), Binary: f.binary})
	if f.asJSON {
		enc := json.NewEncoder(env.Out)
		enc.SetIndent("", "  ")
		if err := enc.Encode(report); err != nil {
			return fmt.Errorf("write check report: %w", err)
		}
	} else if _, err := fmt.Fprint(env.Out, report.String()); err != nil {
		return fmt.Errorf("write check report: %w", err)
	}
	if !report.OK {
		cmd.SilenceUsage = true
		return errors.New("setup check: some components are not ok")
	}
	return nil
}

// EN: collectAnswers builds the answers from the answers file and the flags, or asks the questions when no source is given.
// RU: collectAnswers строит ответы из файла ответов и флагов либо задает вопросы, если источник не указан.
func collectAnswers(cmd *cobra.Command, env Env, f setupFlags) (Answers, error) {
	flags := cmd.Flags()
	fromFlags := flags.Changed("searxng") || flags.Changed("providers") || flags.Changed("clients") || flags.Changed("allow-public-searxng")
	if f.answers == "" && !fromFlags {
		if f.yes {
			return Answers{}, &cli.UsageError{Msg: "--yes needs an answers source: --answers FILE or the flags --searxng, --providers and --clients"}
		}
		return Prompt(env)
	}
	a := Answers{Version: AnswersVersion}
	present := map[string]bool{}
	if f.answers != "" {
		loaded, keys, err := loadAnswersFile(f.answers)
		if err != nil {
			return Answers{}, err
		}
		a, present = loaded, keys
	}
	if flags.Changed("searxng") {
		a.SearXNG = searxngFromFlag(f.searxng, a.SearXNG.AllowPublic)
	}
	if flags.Changed("allow-public-searxng") {
		a.SearXNG.AllowPublic = f.allowPublicSearXN
	}
	if flags.Changed("providers") {
		a.Providers, present["providers"] = splitList(f.providers), true
	}
	if flags.Changed("clients") {
		a.Clients, present["clients"] = splitList(f.clients), true
	}
	for _, key := range []string{"providers", "clients"} {
		if !present[key] {
			return Answers{}, &cli.UsageError{Msg: "missing required answer: " + key}
		}
	}
	a = a.Normalize()
	if err := a.Validate(); err != nil {
		return Answers{}, err
	}
	return a, nil
}

// EN: searxngFromFlag maps the value of --searxng to a choice.
// RU: searxngFromFlag отображает значение --searxng в выбор.
func searxngFromFlag(value string, allowPublic bool) SearXNGChoice {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "", ModeNone:
		return SearXNGChoice{Mode: ModeNone}
	case ModeManaged:
		return SearXNGChoice{Mode: ModeManaged}
	}
	return SearXNGChoice{Mode: ModeExternal, URL: strings.TrimSpace(value), AllowPublic: allowPublic}
}

// EN: loadAnswersFile reads and decodes an answers file.
// RU: loadAnswersFile читает и декодирует файл ответов.
func loadAnswersFile(path string) (Answers, map[string]bool, error) {
	f, err := os.Open(path) //nolint:gosec // G304: the answers file is chosen by the operator.
	if err != nil {
		return Answers{}, nil, fmt.Errorf("open answers file: %w", err)
	}
	defer func() { _ = f.Close() }()
	return loadAnswersDocument(f)
}

// EN: printSummary lists the files that the run changed.
// RU: printSummary перечисляет файлы, измененные запуском.
func printSummary(env Env, res Result) error {
	if len(res.Changed) == 0 {
		if _, err := fmt.Fprintln(env.Out, "setup complete: no file changed"); err != nil {
			return fmt.Errorf("write summary: %w", err)
		}
		return nil
	}
	if _, err := fmt.Fprintf(env.Out, "setup complete: %d file(s) changed\n", len(res.Changed)); err != nil {
		return fmt.Errorf("write summary: %w", err)
	}
	for _, p := range res.Changed {
		if _, err := fmt.Fprintln(env.Out, "  "+p); err != nil {
			return fmt.Errorf("write summary: %w", err)
		}
	}
	return nil
}

// EN: defaultSource picks the directory with agents/ and deploy/ when --source is not given: the project root when it holds
// EN: the agent definition, else the per-user data directory of the release install.
// RU: defaultSource выбирает каталог с agents/ и deploy/, когда --source не задан: корень проекта, если там есть определение
// RU: агента, иначе пользовательский каталог данных установки из релиза.
func defaultSource(env Env) string {
	has := func(dir string) bool {
		info, err := os.Stat(filepath.Join(dir, "agents", agentName, "agent.yaml"))
		return err == nil && info.Mode().IsRegular()
	}
	if has(env.Root) {
		return env.Root
	}
	data, ok := env.LookupEnv("XDG_DATA_HOME")
	if !ok || data == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return env.Root
		}
		data = filepath.Join(home, ".local", "share")
	}
	if dir := filepath.Join(data, "clodus"); has(dir) {
		return dir
	}
	return env.Root
}
