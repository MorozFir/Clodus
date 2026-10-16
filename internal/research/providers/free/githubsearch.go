package free

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/secrets"
)

const (
	githubID         = "github-search"
	githubBase       = "https://api.github.com"
	githubCredential = "github-token" //nolint:gosec // G101: a credential reference name, not a credential.
	githubFallback   = time.Minute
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
	return &GitHubSearch{resolver: r, opts: apply(githubBase, opts)}
}

// EN: Descriptor returns the static description of the adapter.
// RU: Descriptor возвращает статическое описание адаптера.
func (g *GitHubSearch) Descriptor() provider.Descriptor {
	return provider.Descriptor{
		ID:         githubID,
		Classes:    []provider.Class{provider.ClassCode},
		Credential: githubCredential,
		Cost:       provider.CostModel{Kind: provider.CostFree},
	}
}

type githubRepo struct {
	FullName    string `json:"full_name"`
	HTMLURL     string `json:"html_url"`
	Description string `json:"description"`
}

type githubCode struct {
	Path       string     `json:"path"`
	HTMLURL    string     `json:"html_url"`
	Repository githubRepo `json:"repository"`
}

type githubPage[T any] struct {
	Items []T `json:"items"`
}

// EN: Search runs a repository search and, when a token resolves, a code search; the items are merged and capped.
// RU: Search выполняет поиск репозиториев и, если токен найден, поиск кода; элементы объединяются и ограничиваются.
func (g *GitHubSearch) Search(ctx context.Context, q provider.Query) (provider.Response, error) {
	resp, err := g.search(ctx, q)
	if err != nil {
		g.opts.logFailure(ctx, githubID, q.Class, err)
		return provider.Response{}, err
	}
	return resp, nil
}

func (g *GitHubSearch) search(ctx context.Context, q provider.Query) (provider.Response, error) {
	if err := ctx.Err(); err != nil {
		return provider.Response{}, fmt.Errorf("%s: %w", githubID, err)
	}
	headers := map[string]string{
		"Accept":               "application/vnd.github+json",
		"X-GitHub-Api-Version": "2022-11-28",
	}
	token := g.token(ctx)
	if token != "" {
		headers["Authorization"] = "Bearer " + token
	}
	values := url.Values{"q": {q.Text}, "per_page": {strconv.Itoa(effectiveLimit(q.Limit))}}

	var repos githubPage[githubRepo]
	if err := g.fetch(ctx, "/search/repositories", values, headers, &repos); err != nil {
		return provider.Response{}, err
	}
	items := make([]provider.Item, 0, len(repos.Items))
	for _, r := range repos.Items {
		if !isWebURL(r.HTMLURL) {
			continue
		}
		items = append(items, provider.Item{URL: r.HTMLURL, Title: r.FullName, Snippet: truncateRunes(collapse(r.Description), maxSnippetRune), Provider: githubID})
	}
	resp := provider.Response{}
	if token != "" {
		var code githubPage[githubCode]
		switch err := g.fetch(ctx, "/search/code", values, headers, &code); {
		case err == nil:
			for _, c := range code.Items {
				if !isWebURL(c.HTMLURL) {
					continue
				}
				items = append(items, provider.Item{URL: c.HTMLURL, Title: c.Repository.FullName + ": " + c.Path, Snippet: truncateRunes(collapse(c.Repository.Description), maxSnippetRune), Provider: githubID})
			}
		case ctx.Err() != nil:
			return provider.Response{}, err
		default:
			g.opts.logFailure(ctx, githubID, q.Class, err)
			resp.Notes = append(resp.Notes, "github-search: code search unavailable")
		}
	}
	resp.Items = capItems(items, q.Limit)
	return resp, nil
}

// EN: token returns the optional token; a missing or unreadable token means a keyless call.
// RU: token возвращает необязательный токен; отсутствующий или нечитаемый токен означает вызов без ключа.
func (g *GitHubSearch) token(ctx context.Context) string {
	if g.resolver == nil {
		return ""
	}
	value, err := g.resolver.Resolve(ctx, githubCredential)
	if err != nil {
		if !errors.Is(err, secrets.ErrNotFound) && ctx.Err() == nil {
			g.opts.logger.WarnContext(ctx, "provider credential unavailable", "provider", githubID, "kind", "credential")
		}
		return ""
	}
	return strings.TrimSpace(value)
}

// EN: fetch gets one search endpoint with one retry of 502, 503 and 504, and decodes the JSON page into out.
// RU: fetch запрашивает одну конечную точку поиска с одним повтором при 502, 503 и 504 и декодирует страницу JSON в out.
func (g *GitHubSearch) fetch(ctx context.Context, path string, values url.Values, headers map[string]string, out any) error {
	target, err := endpointURL(githubID, g.opts.baseURL, path, values)
	if err != nil {
		return err
	}
	reply, err := g.opts.get(ctx, githubID, target, headers)
	if err == nil && retryable(reply.status) {
		if serr := g.opts.sleep(ctx, retryWait); serr != nil {
			return transportError(ctx, githubID, serr)
		}
		reply, err = g.opts.get(ctx, githubID, target, headers)
	}
	if err != nil {
		return err
	}
	if rl := rateLimit(reply); rl != nil {
		return fmt.Errorf("%s: %w", githubID, rl)
	}
	if reply.status != http.StatusOK {
		return &StatusError{Provider: githubID, Code: reply.status}
	}
	if err := json.Unmarshal(reply.body, out); err != nil {
		return fmt.Errorf("%s: %w", githubID, ErrDecode)
	}
	return nil
}

func retryable(status int) bool {
	return status == http.StatusBadGateway || status == http.StatusServiceUnavailable || status == http.StatusGatewayTimeout
}

// EN: rateLimit maps a primary or secondary GitHub limit to a RateLimitError, or returns nil.
// RU: rateLimit отображает первичное или вторичное ограничение GitHub в RateLimitError либо возвращает nil.
func rateLimit(r httpReply) *provider.RateLimitError {
	limited := r.status == http.StatusTooManyRequests ||
		(r.status == http.StatusForbidden && (r.header.Get("X-RateLimit-Remaining") == "0" || r.header.Get("Retry-After") != ""))
	if !limited {
		return nil
	}
	if secs, err := strconv.Atoi(r.header.Get("Retry-After")); err == nil && secs >= 0 {
		return &provider.RateLimitError{RetryAfter: time.Duration(secs) * time.Second}
	}
	if reset, err := strconv.ParseInt(r.header.Get("X-RateLimit-Reset"), 10, 64); err == nil {
		if d := time.Until(time.Unix(reset, 0)); d > 0 {
			return &provider.RateLimitError{RetryAfter: d}
		}
	}
	return &provider.RateLimitError{RetryAfter: githubFallback}
}
