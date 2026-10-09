package cli

import (
	"encoding/json"
	"fmt"
	"runtime"
	"runtime/debug"

	"github.com/spf13/cobra"
)

// EN: Version and Commit are set at link time with -ldflags -X.
// RU: Version и Commit задаются при компоновке через -ldflags -X.
var (
	Version string
	Commit  string
)

const (
	// EN: unknownValue replaces build information that is not available.
	// RU: unknownValue заменяет сведения о сборке, которых нет.
	unknownValue = "unknown"
	// EN: develVersion is reported for builds without a module version.
	// RU: develVersion сообщается для сборок без версии модуля.
	develVersion = "devel"
)

// EN: versionInfo is the JSON form of the build information.
// RU: versionInfo - JSON-форма сведений о сборке.
type versionInfo struct {
	Version   string `json:"version"`
	Commit    string `json:"commit"`
	GoVersion string `json:"go_version"`
}

// EN: buildInfo collects the link-time values and falls back to the module build information.
// RU: buildInfo собирает значения времени компоновки и при их отсутствии берет сведения о модуле.
func buildInfo() versionInfo {
	info := versionInfo{Version: Version, Commit: Commit, GoVersion: runtime.Version()}
	if build, ok := debug.ReadBuildInfo(); ok {
		if info.Version == "" && build.Main.Version != "" && build.Main.Version != "(devel)" {
			info.Version = build.Main.Version
		}
		if info.Commit == "" {
			for _, setting := range build.Settings {
				if setting.Key == "vcs.revision" {
					info.Commit = setting.Value
				}
			}
		}
	}
	if info.Version == "" {
		info.Version = develVersion
	}
	if info.Commit == "" {
		info.Commit = unknownValue
	}
	return info
}

// EN: NewVersionCommand builds `clodus version [--json]`.
// RU: NewVersionCommand строит `clodus version [--json]`.
func NewVersionCommand() Command {
	cmd := &cobra.Command{
		Use:         "version",
		Short:       "Print version information",
		Args:        cobra.NoArgs,
		Annotations: map[string]string{AnnotationNoStorage: "true"},
		RunE: func(cmd *cobra.Command, _ []string) error {
			info := buildInfo()
			asJSON, err := cmd.Flags().GetBool("json")
			if err != nil {
				return fmt.Errorf("read json flag: %w", err)
			}
			if asJSON {
				return writeJSON(cmd, info)
			}
			_, err = fmt.Fprintf(cmd.OutOrStdout(), "clodus %s (commit %s, %s)\n", info.Version, info.Commit, info.GoVersion)
			if err != nil {
				return fmt.Errorf("write version: %w", err)
			}
			return nil
		},
	}
	cmd.Flags().Bool("json", false, "print JSON")
	return Command{Cmd: cmd}
}

// EN: writeJSON prints the value as a single JSON document on the command output.
// RU: writeJSON печатает значение единым JSON-документом в выводе команды.
func writeJSON(cmd *cobra.Command, v any) error {
	if err := json.NewEncoder(cmd.OutOrStdout()).Encode(v); err != nil {
		return fmt.Errorf("write json: %w", err)
	}
	return nil
}
