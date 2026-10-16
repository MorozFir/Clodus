package agentdef

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"

	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/cli"
)

// EN: NewAgentCommand builds `clodus agent render|check`.
// RU: NewAgentCommand строит `clodus agent render|check`.
func NewAgentCommand() cli.Command {
	agent := &cobra.Command{
		Use:         "agent",
		Short:       "Render and check client forms of agent definitions",
		Annotations: map[string]string{cli.AnnotationNoStorage: "true"},
	}
	agent.AddCommand(newRenderCommand(), newCheckCommand())
	return cli.Command{Cmd: agent}
}

func newRenderCommand() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "render <name>",
		Short: "Write the client forms of agents/<name> under the root",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			root, asJSON, err := commonFlags(cmd)
			if err != nil {
				return err
			}
			def, err := loadNamed(root, args[0])
			if err != nil {
				return err
			}
			files, err := RenderAll(def)
			if err != nil {
				return fmt.Errorf("render %s: %w", def.Name, err)
			}
			if err := Write(root, files); err != nil {
				return fmt.Errorf("render %s: %w", def.Name, err)
			}
			paths := make([]string, 0, len(files))
			for _, f := range files {
				paths = append(paths, f.Path)
			}
			return printPaths(cmd, asJSON, "written", paths)
		},
	}
	addFlags(cmd)
	return cmd
}

func newCheckCommand() *cobra.Command {
	cmd := &cobra.Command{
		Use:   "check [name]",
		Short: "Fail when rendered files differ from the canonical definition",
		Args:  cobra.MaximumNArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			root, asJSON, err := commonFlags(cmd)
			if err != nil {
				return err
			}
			names := args
			if len(args) == 0 {
				if names, err = listAgents(root); err != nil {
					return err
				}
			}
			var drift []string
			for _, name := range names {
				def, err := loadNamed(root, name)
				if err != nil {
					return err
				}
				d, err := Check(root, def)
				if err != nil {
					return err
				}
				drift = append(drift, d...)
			}
			sort.Strings(drift)
			if err := printPaths(cmd, asJSON, "drift", drift); err != nil {
				return err
			}
			if len(drift) > 0 {
				return fmt.Errorf("%w: %v", ErrDrift, drift)
			}
			return nil
		},
	}
	addFlags(cmd)
	return cmd
}

func addFlags(cmd *cobra.Command) {
	cmd.Flags().String("root", ".", "repository root that holds agents/ and receives rendered files")
	cmd.Flags().Bool("json", false, "print JSON")
}

func commonFlags(cmd *cobra.Command) (string, bool, error) {
	root, err := cmd.Flags().GetString("root")
	if err != nil {
		return "", false, fmt.Errorf("read root flag: %w", err)
	}
	asJSON, err := cmd.Flags().GetBool("json")
	if err != nil {
		return "", false, fmt.Errorf("read json flag: %w", err)
	}
	return root, asJSON, nil
}

// EN: loadNamed validates the name, loads agents/<name> under root and lints it.
// RU: loadNamed проверяет имя, загружает agents/<name> под root и проверяет определение.
func loadNamed(root, name string) (*Definition, error) {
	if !ValidName(name) {
		return nil, &cli.UsageError{Msg: fmt.Sprintf("invalid agent name %q: use [a-z0-9-]+", name)}
	}
	def, err := Load(filepath.Join(root, "agents", name))
	if err != nil {
		return nil, err
	}
	if def.Name != name {
		return nil, fmt.Errorf("load %s: agent.yaml names %q", name, def.Name)
	}
	if err := Lint(def, DefaultCatalog()); err != nil {
		return nil, err
	}
	return def, nil
}

// EN: listAgents returns the names of the directories under <root>/agents.
// RU: listAgents возвращает имена каталогов под <root>/agents.
func listAgents(root string) ([]string, error) {
	entries, err := os.ReadDir(filepath.Join(root, "agents"))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("list agents under %s: %w", root, err)
	}
	var names []string
	for _, e := range entries {
		if e.IsDir() {
			names = append(names, e.Name())
		}
	}
	return names, nil
}

// EN: printPaths prints root-relative paths, one per line, or a JSON object keyed by label.
// RU: printPaths печатает пути относительно корня по одному в строке или JSON-объект с ключом label.
func printPaths(cmd *cobra.Command, asJSON bool, label string, paths []string) error {
	out := cmd.OutOrStdout()
	if asJSON {
		if paths == nil {
			paths = []string{}
		}
		if err := json.NewEncoder(out).Encode(map[string][]string{label: paths}); err != nil {
			return fmt.Errorf("write json: %w", err)
		}
		return nil
	}
	for _, p := range paths {
		if _, err := fmt.Fprintf(out, "%s: %s\n", label, p); err != nil {
			return fmt.Errorf("write output: %w", err)
		}
	}
	return nil
}
