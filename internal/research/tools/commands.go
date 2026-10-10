package tools

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"strings"

	"github.com/spf13/cobra"

	"github.com/MorozFir/clodus/internal/cli"
	"github.com/MorozFir/clodus/internal/research/provider"
)

const (
	// EN: groupTitle is the help group and the name of the command group.
	// RU: groupTitle - группа справки и имя группы команд.
	groupTitle = "research"
	// EN: Bounds of the --limit flag, the same as in the tool schemas.
	// RU: Границы флага --limit, те же, что в схемах инструментов.
	minLimit = 1
	maxLimit = 50
)

// EN: NewCommand builds the `research` command group (web-search, docs-search, code-search, paper-search, fetch).
// RU: NewCommand строит группу команд `research` (web-search, docs-search, code-search, paper-search, fetch).
func NewCommand(svc *Service) cli.Command { return newCommand(fixedService(svc)) }

// EN: NewCommandFromSource builds the `research` command group over a source that is bound later, so that building the
// EN: command needs neither the storage nor the configuration.
// RU: NewCommandFromSource строит группу команд `research` поверх источника, привязываемого позже, поэтому построение
// RU: команды не требует ни хранилища, ни конфигурации.
func NewCommandFromSource(src *Source) cli.Command { return newCommand(src.Service) }

// EN: newCommand builds the command group over a service getter.
// RU: newCommand строит группу команд поверх получателя сервиса.
func newCommand(get serviceGetter) cli.Command {
	group := &cobra.Command{Use: groupTitle, Short: "Research gateway: search and page fetch"}
	for i := range searchClasses {
		group.AddCommand(searchCommand(get, i))
	}
	group.AddCommand(fetchCommand(get))
	return cli.Command{Group: groupTitle, Cmd: group}
}

// EN: searchCommand builds `<class>-search <query>`; --library and --version exist on docs-search only.
// RU: searchCommand строит `<class>-search <query>`; --library и --version есть только у docs-search.
func searchCommand(get serviceGetter, i int) *cobra.Command {
	class := searchClasses[i].class
	cmd := &cobra.Command{
		Use:   string(class) + "-search <query>",
		Short: searchClasses[i].description,
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			in := SearchInput{Query: args[0]}
			in.Limit, _ = cmd.Flags().GetInt("limit")
			if cmd.Flags().Changed("limit") && (in.Limit < minLimit || in.Limit > maxLimit) {
				return &cli.UsageError{Msg: fmt.Sprintf("invalid argument %d for --limit: must be between %d and %d", in.Limit, minLimit, maxLimit)}
			}
			if class == provider.ClassDocs {
				in.Library, _ = cmd.Flags().GetString("library")
				in.Version, _ = cmd.Flags().GetString("version")
			}
			if err := validateSearchInput(in); err != nil {
				return err
			}
			svc, err := get()
			if err != nil {
				return err
			}
			out, err := svc.Search(commandContext(cmd), class, in)
			if err != nil {
				return fmt.Errorf("%s search: %w", class, err)
			}
			if asJSON, _ := cmd.Flags().GetBool("json"); asJSON {
				return printJSON(cmd.OutOrStdout(), out)
			}
			return printSearch(cmd.OutOrStdout(), out)
		},
	}
	cmd.Flags().Int("limit", 0, "maximum number of results (1-50)")
	cmd.Flags().Bool("json", false, "print the tool result as one JSON line")
	if class == provider.ClassDocs {
		cmd.Flags().String("library", "", "library whose documentation is searched")
		cmd.Flags().String("version", "", "library version")
	}
	return cmd
}

// EN: fetchCommand builds `fetch <url> [--session S]`.
// RU: fetchCommand строит `fetch <url> [--session S]`.
func fetchCommand(get serviceGetter) *cobra.Command {
	cmd := &cobra.Command{
		Use:   "fetch <url>",
		Short: "Fetch an http or https page and print its main text",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			in := FetchInput{URL: args[0]}
			in.SessionID, _ = cmd.Flags().GetString("session")
			if err := validateFetchInput(in, cmd.Flags().Changed("session")); err != nil {
				return err
			}
			svc, err := get()
			if err != nil {
				return err
			}
			out, err := svc.Fetch(commandContext(cmd), in)
			if err != nil {
				return fmt.Errorf("fetch: %w", err)
			}
			if asJSON, _ := cmd.Flags().GetBool("json"); asJSON {
				return printJSON(cmd.OutOrStdout(), out)
			}
			return printFetch(cmd.OutOrStdout(), out)
		},
	}
	cmd.Flags().String("session", "", "fetch log session id")
	cmd.Flags().Bool("json", false, "print the tool result as one JSON line")
	return cmd
}

// EN: commandContext returns the context of the command, or a background context when it has none.
// RU: commandContext возвращает контекст команды или фоновый контекст, если у нее его нет.
func commandContext(cmd *cobra.Command) context.Context {
	if ctx := cmd.Context(); ctx != nil {
		return ctx
	}
	return context.Background()
}

// EN: printJSON writes the value as one JSON line, the same encoding as the MCP structured result.
// RU: printJSON записывает значение одной JSON-строкой в той же кодировке, что и структурированный результат MCP.
func printJSON(w io.Writer, value any) error {
	encoded, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("encode result: %w", err)
	}
	if _, err := fmt.Fprintf(w, "%s\n", encoded); err != nil {
		return fmt.Errorf("write result: %w", err)
	}
	return nil
}

// EN: printSearch writes a short human-readable listing of a search result.
// RU: printSearch записывает краткий читаемый список результатов поиска.
func printSearch(w io.Writer, out SearchOutput) error {
	var sb strings.Builder
	fmt.Fprintf(&sb, "served by %s", out.ServedBy)
	if out.EstimatedCost.Amount > 0 {
		fmt.Fprintf(&sb, " (estimated cost %g %s)", out.EstimatedCost.Amount, out.EstimatedCost.Currency)
	}
	sb.WriteString("\n")
	for _, f := range out.Failures {
		fmt.Fprintf(&sb, "skipped %s: %s\n", f.Provider, f.Reason)
	}
	for _, note := range out.Notes {
		fmt.Fprintf(&sb, "note: %s\n", note)
	}
	for i, item := range out.Items {
		fmt.Fprintf(&sb, "%d. %s\n   %s\n", i+1, item.Title, item.URL)
		if item.Snippet != "" {
			fmt.Fprintf(&sb, "   %s\n", item.Snippet)
		}
	}
	if _, err := io.WriteString(w, sb.String()); err != nil {
		return fmt.Errorf("write result: %w", err)
	}
	return nil
}

// EN: printFetch writes the page header and its text.
// RU: printFetch записывает заголовок страницы и ее текст.
func printFetch(w io.Writer, out FetchOutput) error {
	var sb strings.Builder
	if out.Title != "" {
		fmt.Fprintf(&sb, "%s\n", out.Title)
	}
	fmt.Fprintf(&sb, "%s\n", out.FinalURL)
	fmt.Fprintf(&sb, "status: %s, content type: %s, session: %s", out.Status, out.ContentType, out.SessionID)
	if out.Truncated {
		sb.WriteString(", truncated")
	}
	sb.WriteString("\n")
	if out.Text != "" {
		fmt.Fprintf(&sb, "\n%s\n", out.Text)
	}
	if _, err := io.WriteString(w, sb.String()); err != nil {
		return fmt.Errorf("write result: %w", err)
	}
	return nil
}
