package research_test

import (
	"go/parser"
	"go/token"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// EN: The Russian line of the package comment names the outbound guard like the English line does.
// RU: Русская строка комментария пакета называет исходящего охранника так же, как английская строка.
func TestModule_PackageCommentNamesGuardInBothLanguages(t *testing.T) {
	file, err := parser.ParseFile(token.NewFileSet(), "module.go", nil, parser.ParseComments|parser.PackageClauseOnly)
	require.NoError(t, err)
	require.NotNil(t, file.Doc, "module.go has a package comment")

	var english, russian string
	for _, line := range strings.Split(file.Doc.Text(), "\n") {
		switch {
		case strings.HasPrefix(line, "EN: "):
			english += line + " "
		case strings.HasPrefix(line, "RU: "):
			russian += line + " "
		}
	}

	require.NotEmpty(t, english)
	require.NotEmpty(t, russian)
	assert.Contains(t, strings.ToLower(english), "guard", "the English line names the guard")
	lowerRussian := strings.ToLower(russian)
	assert.True(t, strings.Contains(lowerRussian, "охран") || strings.Contains(lowerRussian, "защит") || strings.Contains(lowerRussian, "guard"),
		"the Russian line names the guard too: %q", russian)
}
