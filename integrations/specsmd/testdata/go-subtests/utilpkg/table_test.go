package utilpkg

import (
	"testing"

	"example.com/gosub/utilpkg/testutil"
)

func TestUtil(t *testing.T) {
	testutil.RunCases(t, []string{"x", "y"})
}
