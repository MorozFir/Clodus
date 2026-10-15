package free

import (
	"context"

	"github.com/MorozFir/clodus/internal/research/provider"
)

// EN: GitHubSearch is the GitHub repository and code search adapter; the token is optional.
// RU: GitHubSearch - адаптер поиска репозиториев и кода GitHub; токен необязателен.
type GitHubSearch struct {
	resolver provider.CredentialResolver
	opts     options
}

// EN: NewGitHubSearch builds the adapter; the resolver supplies the optional token at call time.
// RU: NewGitHubSearch строит адаптер; резолвер выдает необязательный токен в момент вызова.
func NewGitHubSearch(r provider.CredentialResolver, opts ...Option) *GitHubSearch {
	return &GitHubSearch{resolver: r, opts: apply(opts)}
}

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (g *GitHubSearch) Descriptor() provider.Descriptor {
	return provider.Descriptor{ID: "github-search"}
}

// EN: Search is not implemented yet.
// RU: Search еще не реализован.
func (g *GitHubSearch) Search(_ context.Context, _ provider.Query) (provider.Response, error) {
	return provider.Response{}, ErrNotImplemented
}
