package guard_test

import (
	"context"
	"errors"
	"fmt"
	"math/rand"
	"net/netip"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/router"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

const (
	alnum      = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	upperAlnum = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
	lowerAlpha = "abcdefghijklmnopqrstuvwxyz"
	digits     = "0123456789"
)

var plainWords = []string{"alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo", "lima"}

func randomString(rng *rand.Rand, alphabet string, n int) string {
	out := make([]byte, n)
	for i := range out {
		out[i] = alphabet[rng.Intn(len(alphabet))]
	}
	return string(out)
}

func randomWords(rng *rand.Rand, words []string, minCount, maxCount int) string {
	n := minCount + rng.Intn(maxCount-minCount+1)
	parts := make([]string, n)
	for i := range parts {
		parts[i] = words[rng.Intn(len(words))]
	}
	return strings.Join(parts, " ")
}

// EN: secretGenerators build a random secret for each default rule that has a distinctive prefix.
// RU: secretGenerators строят случайный секрет для каждого правила по умолчанию с характерным префиксом.
var secretGenerators = []struct {
	id  string
	gen func(rng *rand.Rand) string
}{
	{ruleAWSKeyID, func(rng *rand.Rand) string { return "AKIA" + randomString(rng, upperAlnum, 16) }},
	{ruleGitHub, func(rng *rand.Rand) string { return "ghp_" + randomString(rng, alnum, 36) }},
	{ruleGitLab, func(rng *rand.Rand) string { return "glpat-" + randomString(rng, alnum, 20) }},
	{ruleSlack, func(rng *rand.Rand) string {
		return "xoxb-" + randomString(rng, digits, 12) + "-" + randomString(rng, digits, 12) + "-" + randomString(rng, alnum, 24)
	}},
	{ruleGoogle, func(rng *rand.Rand) string { return "AIza" + randomString(rng, alnum, 35) }},
	{ruleStripe, func(rng *rand.Rand) string { return "sk_" + "live_" + randomString(rng, alnum, 24) }},
	{ruleJWT, func(rng *rand.Rand) string {
		return "eyJ" + randomString(rng, alnum, 20) + ".eyJ" + randomString(rng, alnum, 20) + "." + randomString(rng, alnum, 30)
	}},
	{rulePrivate, func(rng *rand.Rand) string {
		kinds := []string{"RSA ", "EC ", "OPENSSH ", "DSA ", ""}
		return "-----BEGIN " + kinds[rng.Intn(len(kinds))] + "PRIVATE KEY-----"
	}},
	{ruleURLCreds, func(rng *rand.Rand) string {
		return "https://" + randomString(rng, lowerAlpha, 6+rng.Intn(5)) + ":" + randomString(rng, alnum, 8+rng.Intn(5)) + "@git.example.test/repo.git"
	}},
}

// EN: For any query text that contains a string generated from a default rule, CheckQuery rejects it with the id of that
// EN: rule and the error text does not contain the secret; for any query built from plain words, CheckQuery returns nil.
// RU: Для любого текста запроса, содержащего строку, порожденную правилом по умолчанию, CheckQuery отклоняет его с id этого
// RU: правила, а текст ошибки не содержит секрета; для любого запроса из обычных слов CheckQuery возвращает nil.
func TestCheckQuery_PropertySecretsRejectedAndPlainWordsPass(t *testing.T) {
	rng := rand.New(rand.NewSource(20261020))
	g := newGuard(t, newMemSource(), 80, guard.Settings{})
	for iteration := range 120 {
		gen := secretGenerators[rng.Intn(len(secretGenerators))]
		secret := gen.gen(rng)
		text := randomWords(rng, plainWords, 0, 6) + " " + secret + " " + randomWords(rng, plainWords, 0, 6)
		label := fmt.Sprintf("iteration %d rule %s", iteration, gen.id)

		err := g.CheckQuery(t.Context(), webQuery(text))

		var v *guard.Violation
		require.ErrorAs(t, err, &v, label)
		assert.Equal(t, "secret-detected:"+gen.id, v.FailureReason(), label)
		assert.NotContains(t, err.Error(), secret, label)

		clean := randomWords(rng, plainWords, 1, 30)
		assert.NoError(t, g.CheckQuery(t.Context(), webQuery(clean)), "%s: %q", label, clean)
	}
}

var codeWords = []string{
	"func", "return", "ctx", "err", "nil", "if", "for", "range", "store", "entry", "batch", "apply", "ledger", "summary",
	"context.Context", "[]Entry", "(s", "*Store)", "{", "}", ":=", "!=", "opts.DryRun", "reconcile", "pending", "commit",
}

// EN: For any tracked file content and any word-aligned window of it whose normalized length is at least the minimal
// EN: length, a query that holds the window among other words is rejected with the path of the first file containing it;
// EN: for any window shorter than the minimal length the query consisting of that window passes.
// RU: Для любого содержимого отслеживаемого файла и любого выровненного по словам окна нормализованной длины не меньше
// RU: минимальной запрос, содержащий окно среди других слов, отклоняется с путем первого файла, содержащего его; для
// RU: любого окна короче минимальной длины запрос, состоящий из этого окна, проходит.
func TestCheckQuery_PropertyWindowsOfTrackedFiles(t *testing.T) {
	const minLen = 30
	rng := rand.New(rand.NewSource(20261021))
	noise := []string{"zzfirst", "zzsecond", "zzthird", "zzfourth"}
	separators := []string{" ", "  ", "\n", "\t", " \n\t "}
	for iteration := range 60 {
		src := newMemSource()
		var paths []string
		normalized := map[string]string{}
		for f := range 1 + rng.Intn(3) {
			path := fmt.Sprintf("pkg%d/file%d.go", f, iteration)
			var raw strings.Builder
			for range 12 + rng.Intn(20) {
				raw.WriteString(codeWords[rng.Intn(len(codeWords))])
				raw.WriteString(separators[rng.Intn(len(separators))])
			}
			src.put(path, raw.String())
			paths = append(paths, path)
			normalized[path] = norm(raw.String())
		}
		g := guard.New(newDetector(t), guard.NewIndex(src, minLen), guard.NewPolicy(guard.Settings{}, endpointsOf()))
		words := strings.Fields(normalized[paths[rng.Intn(len(paths))]])
		label := fmt.Sprintf("iteration %d", iteration)

		start := rng.Intn(len(words))
		end := start
		for end < len(words) && len(strings.Join(words[start:end+1], " ")) < minLen {
			end++
		}
		if end < len(words) {
			window := strings.Join(words[start:end+1], " ")
			query := randomWords(rng, noise, 0, 3) + " " + window + " " + randomWords(rng, noise, 0, 3)
			want := firstFileWithFragment(paths, normalized, norm(query), minLen)
			require.NotEmpty(t, want, label)

			err := g.CheckQuery(t.Context(), webQuery(query))

			var v *guard.Violation
			require.ErrorAs(t, err, &v, "%s: window %q", label, window)
			assert.Equal(t, "code-fragment:"+want, v.FailureReason(), label)
		}

		short := strings.Join(words[start:min(start+1+rng.Intn(3), len(words))], " ")
		if len(short) < minLen {
			assert.NoError(t, g.CheckQuery(t.Context(), webQuery(short)), "%s: short window %q", label, short)
		}
	}
}

// EN: firstFileWithFragment returns the first path whose normalized content holds a fragment of minLen characters of the query.
// RU: firstFileWithFragment возвращает первый путь, нормализованное содержимое которого содержит фрагмент запроса из minLen символов.
func firstFileWithFragment(paths []string, normalized map[string]string, query string, minLen int) string {
	for _, p := range paths {
		for i := 0; i+minLen <= len(query); i++ {
			if strings.Contains(normalized[p], query[i:i+minLen]) {
				return p
			}
		}
	}
	return ""
}

// EN: attemptKind is how a generated provider answers.
// RU: attemptKind - как отвечает порожденный провайдер.
type attemptKind int

const (
	kindServes attemptKind = iota
	kindFails
	kindEmpty
	kindQuota
	kindRateLimitedForever
	kindRateLimitedThenServes
)

func kindHandler(id string, kind attemptKind) testutil.Handler {
	var mu sync.Mutex
	calls := 0
	return func(ctx context.Context, q provider.Query) (provider.Response, error) {
		mu.Lock()
		calls++
		n := calls
		mu.Unlock()
		switch kind {
		case kindServes:
			return testutil.Succeed(id, 1)(ctx, q)
		case kindFails:
			return provider.Response{}, errors.New("generated failure")
		case kindEmpty:
			return provider.Response{}, nil
		case kindQuota:
			return provider.Response{}, provider.ErrQuotaExhausted
		case kindRateLimitedForever:
			return provider.Response{}, &provider.RateLimitError{RetryAfter: time.Second}
		default:
			if n == 1 {
				return provider.Response{}, &provider.RateLimitError{RetryAfter: time.Second}
			}
			return testutil.Succeed(id, 1)(ctx, q)
		}
	}
}

// EN: attemptsOf returns the number of attempts a provider of the kind receives and whether it serves.
// RU: attemptsOf возвращает число попыток, которые получает провайдер данного вида, и обслуживает ли он запрос.
func attemptsOf(kind attemptKind) (int, bool) {
	switch kind {
	case kindServes:
		return 1, true
	case kindRateLimitedForever:
		return 2, false
	case kindRateLimitedThenServes:
		return 2, true
	default:
		return 1, false
	}
}

// EN: For any sequence of provider outcomes, the guard decorator runs exactly once before each provider attempt, the retry
// EN: after a rate limit included: every attempt of a clean query reaches the provider.
// RU: Для любой последовательности исходов провайдеров декоратор охранника выполняется ровно один раз перед каждой попыткой,
// RU: включая повтор после ограничения частоты: каждая попытка чистого запроса доходит до провайдера.
func TestRouter_PropertyGuardRunsOncePerAttempt(t *testing.T) {
	rng := rand.New(rand.NewSource(20261022))
	for iteration := range 80 {
		count := 1 + rng.Intn(4)
		fakes := make([]provider.Provider, count)
		wantAttempts := 0
		served := false
		for i := range count {
			kind := attemptKind(rng.Intn(6))
			id := fmt.Sprintf("p%d", i)
			fakes[i] = testutil.NewFake(id, provider.ClassWeb).Do(kindHandler(id, kind))
			attempts, serves := attemptsOf(kind)
			if !served {
				wantAttempts += attempts
			}
			served = served || serves
		}
		var mu sync.Mutex
		accepted := 0
		counter := func(context.Context, router.Attempt) error {
			mu.Lock()
			defer mu.Unlock()
			accepted++
			return nil
		}
		r := buildRig(t, guard.Settings{}, newMemSource(), nil, fakes, router.WithDecorators(counter))
		label := fmt.Sprintf("iteration %d", iteration)

		_, _ = r.router.Route(t.Context(), webQuery("clean question"))

		providerCalls := 0
		for _, f := range fakes {
			providerCalls += f.(*testutil.Fake).Calls()
		}
		assert.Equal(t, wantAttempts, accepted, "%s: the guard accepted once per attempt", label)
		assert.Equal(t, wantAttempts, providerCalls, "%s: every accepted attempt reached its provider", label)
	}
}

// EN: For any set of providers whose base URLs resolve to at least one public address or that have no base URL, with
// EN: local_only true and local_providers not set, Route calls no provider.
// RU: Для любого набора провайдеров, чьи базовые URL разрешаются хотя бы в один публичный адрес или у которых нет базового
// RU: URL, при local_only true и незаданном local_providers Route не вызывает ни одного провайдера.
func TestRouter_PropertyLocalOnlyCallsNoExternalProvider(t *testing.T) {
	rng := rand.New(rand.NewSource(20261023))
	for iteration := range 80 {
		count := 1 + rng.Intn(5)
		res := newResolver()
		res.errs["down.example.test"] = errors.New("lookup failed")
		res.answer("pub.example.test", "93.184.216.34").
			answer("mixed.example.test", "10.0.0.7", "2606:4700:4700::1111").
			answer("empty.example.test")
		urls := []string{
			"", "https://pub.example.test", "http://mixed.example.test:8080", "http://8.8.8.8", "http://[2606:4700:4700::1111]/",
			"http://down.example.test", "http://empty.example.test", "http://unknown.example.test",
		}
		providers := make([]provider.Provider, count)
		fakes := make([]*testutil.Fake, count)
		for i := range count {
			f := testutil.NewFake(fmt.Sprintf("p%d", i), provider.ClassWeb)
			fakes[i] = f
			if u := urls[rng.Intn(len(urls))]; u != "" {
				providers[i] = urlProvider{Fake: f, url: u}
			} else {
				providers[i] = f
			}
		}
		r := buildRig(t, guard.Settings{LocalOnly: true}, newMemSource(), res, providers)

		_, err := r.router.Route(t.Context(), webQuery("clean question"))

		failed := reasonsOf(t, err)
		require.Len(t, failed, count, "iteration %d", iteration)
		for i, f := range failed {
			assert.Equal(t, "local-only", f.Reason, "iteration %d provider %d", iteration, i)
			assert.Equal(t, 0, fakes[i].Calls(), "iteration %d provider %d is not called", iteration, i)
		}
	}
}

// EN: For any IP address, a provider with that literal base-URL host is local if and only if the address is loopback,
// EN: private (RFC 1918, unique-local) or link-local.
// RU: Для любого IP-адреса провайдер с этим адресом в качестве узла базового URL является локальным тогда и только тогда,
// RU: когда адрес - loopback, частный (RFC 1918, unique-local) или link-local.
func TestPolicy_PropertyLiteralAddressIsLocalIffLoopbackPrivateOrLinkLocal(t *testing.T) {
	rng := rand.New(rand.NewSource(20261024))
	interesting := []string{
		"127.0.0.0", "10.0.0.0", "172.16.0.0", "192.168.0.0", "169.254.0.0", "fc00::", "fd12:3456::", "fe80::", "::1", "100.64.0.0",
		"172.32.0.0", "8.8.8.0", "2001:db8::", "2606:4700::",
	}
	r := newResolver()
	for iteration := range 1500 {
		var addr netip.Addr
		switch rng.Intn(3) {
		case 0:
			var b [4]byte
			for i := range b {
				b[i] = byte(rng.Intn(256))
			}
			addr = netip.AddrFrom4(b)
		case 1:
			var b [16]byte
			for i := range b {
				b[i] = byte(rng.Intn(256))
			}
			addr = netip.AddrFrom16(b)
		default:
			base := netip.MustParseAddr(interesting[rng.Intn(len(interesting))]).AsSlice()
			for i := len(base) - 1; i >= len(base)-3 && i >= 0; i-- {
				base[i] = byte(rng.Intn(256))
			}
			addr, _ = netip.AddrFromSlice(base)
		}
		if addr.Is4In6() {
			continue
		}
		host := addr.String()
		if addr.Is6() {
			host = "[" + host + "]"
		}
		p := guard.NewPolicy(guard.Settings{LocalOnly: true}, endpointsOf("p", "http://"+host+":8080"), guard.WithResolver(r))
		want := addr.IsLoopback() || addr.IsPrivate() || addr.IsLinkLocalUnicast()

		got := p.IsLocal(t.Context(), desc("p"))

		assert.Equal(t, want, got, "iteration %d address %s", iteration, addr)
		if want {
			assert.NoError(t, p.Allow(t.Context(), desc("p")), "iteration %d address %s", iteration, addr)
		} else {
			assert.Error(t, p.Allow(t.Context(), desc("p")), "iteration %d address %s", iteration, addr)
		}
	}
	assert.Empty(t, r.lookups(), "literal addresses never reach the resolver")
}
