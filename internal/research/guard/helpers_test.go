package guard_test

import (
	"context"
	"errors"
	"net/netip"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/MorozFir/clodus/internal/research/guard"
	"github.com/MorozFir/clodus/internal/research/provider"
	"github.com/MorozFir/clodus/internal/research/testutil"
)

// EN: Secret fixtures are assembled from pieces so that no complete secret-like literal sits in the source text.
// RU: Образцы секретов собираются из частей, чтобы в тексте исходников не было готового литерала, похожего на секрет.
const (
	fixtureAWSKeyID   = "AKIA" + "J4ZQ7XB2MN5PW3RT"
	fixtureAWSSecret  = "aws_secret_access_key = \"" + "wJalrXUtnFEMI/K7MDENG/bPxRfiCYzq3nB8vLpA" + "\""
	fixtureGitHub     = "ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8"
	fixtureGitLab     = "glpat-" + "4kZ9mQ2xT7vB1nR8cD5w"
	fixtureSlack      = "xoxb-" + "123456789012-123456789012-AbCdEfGhIjKlMnOpQrStUvWx"
	fixtureGoogle     = "AIza" + "SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q"
	fixtureStripe     = "sk_" + "live_" + "4eC39HqLyjWDarjtT1zdp7dc"
	fixtureJWT        = "eyJhbGciOiJIUzI1NiJ9" + "." + "eyJzdWIiOiIxMjM0NTY3ODkwIn0" + "." + "dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk"
	fixturePrivateKey = "-----BEGIN RSA " + "PRIVATE KEY-----"
	fixtureGeneric    = "api_key = \"" + "Zx9Qw3Er5Ty7Ui1Op2As4Df6Gh8" + "\""
	fixtureBearer     = "Authorization: Bearer " + "9d4f7a1c3e5b8d2f6a0c4e8b1d3f5a79"
	fixtureURLCreds   = "https://deploy:" + "Pa55w0rdZ9q" + "@git.example.test/repo.git"
	// EN: fixtureHashAssignment is a hash-like value in an assignment: a false positive of the generic rule.
	// RU: fixtureHashAssignment - значение, похожее на хеш, в присваивании: ложное срабатывание общего правила.
	fixtureHashAssignment = "token = \"" + "da39a3ee5e6b4b0d3255bfef95601890afd80709" + "\""
)

// EN: Ids of the default rules; the plan fixes the rule set, the test author fixes the ids.
// RU: Идентификаторы правил по умолчанию; набор правил задан планом, идентификаторы задает автор тестов.
const (
	ruleAWSKeyID  = "aws-access-key-id"
	ruleAWSSecret = "aws-secret-access-key"
	ruleGitHub    = "github-token"
	ruleGitLab    = "gitlab-token"
	ruleSlack     = "slack-token"
	ruleGoogle    = "google-api-key"
	ruleStripe    = "stripe-key"
	ruleJWT       = "jwt"
	rulePrivate   = "private-key"
	ruleGeneric   = "generic-secret-assignment"
	ruleBearer    = "bearer-token"
	ruleURLCreds  = "url-credentials"
)

// EN: defaultRuleIDs lists the ids of the default rule set.
// RU: defaultRuleIDs перечисляет идентификаторы набора правил по умолчанию.
var defaultRuleIDs = []string{
	ruleAWSKeyID, ruleAWSSecret, ruleGitHub, ruleGitLab, ruleSlack, ruleGoogle,
	ruleStripe, ruleJWT, rulePrivate, ruleGeneric, ruleBearer, ruleURLCreds,
}

// EN: ruleByID returns the default rule with the id.
// RU: ruleByID возвращает правило по умолчанию с заданным id.
func ruleByID(t *testing.T, id string) guard.Rule {
	t.Helper()
	for _, rule := range guard.DefaultRules() {
		if rule.ID == id {
			return rule
		}
	}
	require.FailNow(t, "the default rule set has no rule", id)
	return guard.Rule{}
}

// EN: norm collapses every whitespace run to one space, as the index does.
// RU: norm заменяет каждую последовательность пробельных символов одним пробелом, как это делает индекс.
func norm(s string) string { return strings.Join(strings.Fields(s), " ") }

// EN: memFile is one file of the in-memory source.
// RU: memFile - один файл источника в памяти.
type memFile struct {
	content string
	mtime   time.Time
}

// EN: memSource is a file source double: it counts the calls, honours the read limit and reports size and time.
// RU: memSource - двойник источника файлов: считает вызовы, учитывает предел чтения и сообщает размер и время.
type memSource struct {
	mu        sync.Mutex
	files     map[string]memFile
	order     []string
	clock     int
	listErr   error
	readErrs  map[string]error
	listCalls int
	reads     map[string]int
	readBytes int
}

func newMemSource(files ...string) *memSource {
	m := &memSource{files: map[string]memFile{}, readErrs: map[string]error{}, reads: map[string]int{}}
	for i := 0; i+1 < len(files); i += 2 {
		m.put(files[i], files[i+1])
	}
	return m
}

// EN: put adds or replaces a file; the modification time moves forward on every call.
// RU: put добавляет или заменяет файл; время изменения сдвигается вперед при каждом вызове.
func (m *memSource) put(path, content string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if _, ok := m.files[path]; !ok {
		m.order = append(m.order, path)
	}
	m.clock++
	m.files[path] = memFile{content: content, mtime: time.Unix(1_700_000_000+int64(m.clock), 0)}
}

func (m *memSource) remove(path string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.files, path)
	for i, p := range m.order {
		if p == path {
			m.order = append(m.order[:i], m.order[i+1:]...)
			break
		}
	}
}

func (m *memSource) List(context.Context) ([]string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.listCalls++
	if m.listErr != nil {
		return nil, m.listErr
	}
	return append([]string(nil), m.order...), nil
}

func (m *memSource) Read(path string, limit int64) ([]byte, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.reads[path]++
	if err, ok := m.readErrs[path]; ok {
		return nil, err
	}
	f, ok := m.files[path]
	if !ok {
		return nil, errors.New("no such file")
	}
	data := []byte(f.content)
	if limit >= 0 && int64(len(data)) > limit {
		data = data[:limit]
	}
	m.readBytes += len(data)
	return data, nil
}

func (m *memSource) Stat(path string) (int64, time.Time, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	f, ok := m.files[path]
	if !ok {
		return 0, time.Time{}, errors.New("no such file")
	}
	return int64(len(f.content)), f.mtime, nil
}

func (m *memSource) readCount(path string) int {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.reads[path]
}

func (m *memSource) totalReads() int {
	m.mu.Lock()
	defer m.mu.Unlock()
	total := 0
	for _, n := range m.reads {
		total += n
	}
	return total
}

// EN: plainSource hides the optional Stat method of a memSource.
// RU: plainSource скрывает необязательный метод Stat у memSource.
type plainSource struct{ inner *memSource }

func (p plainSource) List(ctx context.Context) ([]string, error) { return p.inner.List(ctx) }
func (p plainSource) Read(path string, limit int64) ([]byte, error) {
	return p.inner.Read(path, limit)
}

// EN: endpoints is an endpoint source double; it records the provider ids it was asked about.
// RU: endpoints - двойник источника адресов; записывает id провайдеров, о которых его спросили.
type endpoints struct {
	mu    sync.Mutex
	urls  map[string]string
	asked []string
}

func (e *endpoints) BaseURL(id string) (string, bool) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.asked = append(e.asked, id)
	u, ok := e.urls[id]
	return u, ok
}

func (e *endpoints) askedCount() int {
	e.mu.Lock()
	defer e.mu.Unlock()
	return len(e.asked)
}

func endpointsOf(pairs ...string) *endpoints {
	e := &endpoints{urls: map[string]string{}}
	for i := 0; i+1 < len(pairs); i += 2 {
		e.urls[pairs[i]] = pairs[i+1]
	}
	return e
}

// EN: resolver is a name resolver double: known hosts give their addresses, others give an error.
// RU: resolver - двойник резолвера имен: известные узлы дают свои адреса, остальные дают ошибку.
type resolver struct {
	mu      sync.Mutex
	answers map[string][]netip.Addr
	errs    map[string]error
	looked  []string
}

func (r *resolver) LookupNetIP(_ context.Context, _, host string) ([]netip.Addr, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.looked = append(r.looked, host)
	if err, ok := r.errs[host]; ok {
		return nil, err
	}
	answer, ok := r.answers[host]
	if !ok {
		return nil, errors.New("no such host")
	}
	return answer, nil
}

func (r *resolver) lookups() []string {
	r.mu.Lock()
	defer r.mu.Unlock()
	return append([]string(nil), r.looked...)
}

func newResolver() *resolver {
	return &resolver{answers: map[string][]netip.Addr{}, errs: map[string]error{}}
}

func (r *resolver) answer(host string, addrs ...string) *resolver {
	for _, a := range addrs {
		r.answers[host] = append(r.answers[host], netip.MustParseAddr(a))
	}
	if len(addrs) == 0 {
		r.answers[host] = []netip.Addr{}
	}
	return r
}

// EN: urlProvider is a provider double whose adapter reports a base URL.
// RU: urlProvider - двойник провайдера, адаптер которого сообщает базовый URL.
type urlProvider struct {
	*testutil.Fake
	url string
}

func (u urlProvider) BaseURL() string { return u.url }

// EN: requireViolation checks that err is a *guard.Violation with the reason and the failure reason.
// RU: requireViolation проверяет, что err - это *guard.Violation с заданной причиной и причиной сбоя.
func requireViolation(t *testing.T, err error, reason, failureReason string) *guard.Violation {
	t.Helper()
	require.Error(t, err)
	require.ErrorIs(t, err, guard.ErrViolation)
	var v *guard.Violation
	require.ErrorAs(t, err, &v)
	assert.Equal(t, reason, v.Reason)
	assert.Equal(t, failureReason, v.FailureReason())
	assert.Equal(t, "guard: "+failureReason, err.Error())
	return v
}

// EN: newGuard builds a guard over the files with the minimal fragment length and the settings; no provider has a base URL.
// RU: newGuard строит охранника над файлами с минимальной длиной фрагмента и настройками; ни у одного провайдера нет базового URL.
func newGuard(t *testing.T, src guard.FileSource, minFragment int, s guard.Settings, allow ...string) *guard.Guard {
	t.Helper()
	return guard.New(newDetector(t, allow...), guard.NewIndex(src, minFragment), guard.NewPolicy(s, endpointsOf()))
}

func newDetector(t *testing.T, allow ...string) *guard.Detector {
	t.Helper()
	return guard.NewDetector(guard.DefaultRules(), compileAll(t, allow))
}

func webQuery(text string) provider.Query {
	return provider.Query{Class: provider.ClassWeb, Text: text, Limit: 3}
}

// EN: frag returns n characters of the normalized text that start at a word start (not before offset) and end with a
// EN: non-space character, so that normalizing the fragment does not shorten it.
// RU: frag возвращает n символов нормализованного текста, начинающихся с начала слова (не раньше offset) и оканчивающихся
// RU: непробельным символом, чтобы нормализация фрагмента его не укорачивала.
func frag(text string, offset, n int) string {
	c := []rune(norm(text))
	for s := offset; s+n <= len(c); s++ {
		if (s == 0 || c[s-1] == ' ') && c[s] != ' ' && c[s+n-1] != ' ' {
			return string(c[s : s+n])
		}
	}
	panic("text is too short for the fragment")
}
