package setup

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"regexp"
	"slices"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"
)

// EN: AnswersVersion is the only supported version of the answers file schema.
// RU: AnswersVersion - единственная поддерживаемая версия схемы файла ответов.
const AnswersVersion = 1

// EN: maxAnswersBytes caps the size of an answers file.
// RU: maxAnswersBytes ограничивает размер файла ответов.
const maxAnswersBytes = 64 * 1024

// EN: Values of SearXNGChoice.Mode, credential modes and client names.
// RU: Значения SearXNGChoice.Mode, способы получения секрета и имена клиентов.
const (
	ModeNone     = "none"
	ModeManaged  = "managed"
	ModeExternal = "external"
	CredEnv      = "env"
	CredPrompt   = "prompt"
	CredGH       = "gh"
	CredSkip     = "skip"
	clientClaude = "claude"
	clientCodex  = "codex"
)

// EN: ErrInvalidAnswers is wrapped by every error that rejects an answers file or an Answers value.
// RU: ErrInvalidAnswers оборачивается каждой ошибкой, отклоняющей файл ответов или значение Answers.
var ErrInvalidAnswers = errors.New("invalid answers")

// EN: SearXNGChoice is the choice for the self-hosted SearXNG: Mode is none, managed or external; URL and AllowPublic
// EN: apply to external only.
// RU: SearXNGChoice - выбор для self-hosted SearXNG: Mode равен none, managed или external; URL и AllowPublic
// RU: относятся только к external.
type SearXNGChoice struct {
	Mode        string `yaml:"mode"`
	URL         string `yaml:"url"`
	AllowPublic bool   `yaml:"allow_public"`
}

// EN: Answers are the choices of one setup run. Credentials maps a free-key provider id to how its key is obtained
// EN: (env, prompt, gh, skip). Keys holds keys typed in the prompt, by provider id; it is never read from or written to a file.
// RU: Answers - выбор одного запуска setup. Credentials сопоставляет id провайдера со способом получения ключа
// RU: (env, prompt, gh, skip). Keys содержит ключи, введенные в диалоге, по id провайдера; он никогда не читается из файла
// RU: и не записывается в файл.
type Answers struct {
	Version     int               `yaml:"version"`
	SearXNG     SearXNGChoice     `yaml:"searxng"`
	Providers   []string          `yaml:"providers"`
	Credentials map[string]string `yaml:"credentials"`
	Clients     []string          `yaml:"clients"`
	Keys        map[string]string `yaml:"-"`
}

// EN: quotedValue matches a back-quoted value in a decoder message; such values are replaced so that a credential that
// EN: sits in a wrong place never reaches an error text.
// RU: quotedValue находит значение в обратных кавычках в сообщении декодера; такие значения заменяются, чтобы секрет,
// RU: оказавшийся не на своем месте, не попал в текст ошибки.
var quotedValue = regexp.MustCompile("`[^`]*`")

// EN: LoadAnswers decodes an answers file (at most 64 KiB) strictly: unknown keys, a wrong version, ids outside the catalog and values
// EN: outside the allowed sets are rejected with an error that wraps ErrInvalidAnswers and names the key.
// RU: LoadAnswers строго декодирует файл ответов (не более 64 КиБ): неизвестные ключи, неверная версия, id вне каталога и значения вне
// RU: допустимых наборов отклоняются ошибкой, которая оборачивает ErrInvalidAnswers и называет ключ.
func LoadAnswers(r io.Reader) (Answers, error) {
	a, _, err := loadAnswersDocument(r)
	return a, err
}

// EN: loadAnswersDocument decodes and validates an answers file and reports which top-level keys the file holds.
// RU: loadAnswersDocument декодирует и проверяет файл ответов и сообщает, какие ключи верхнего уровня есть в файле.
func loadAnswersDocument(r io.Reader) (Answers, map[string]bool, error) {
	data, err := io.ReadAll(io.LimitReader(r, maxAnswersBytes+1))
	if err != nil {
		return Answers{}, nil, fmt.Errorf("read answers file: %w", err)
	}
	if len(data) > maxAnswersBytes {
		return Answers{}, nil, fmt.Errorf("%w: answers file is larger than %d bytes", ErrInvalidAnswers, maxAnswersBytes)
	}
	dec := yaml.NewDecoder(bytes.NewReader(data))
	dec.KnownFields(true)
	var a Answers
	if err := dec.Decode(&a); err != nil {
		if errors.Is(err, io.EOF) {
			return Answers{}, nil, fmt.Errorf("%w: answers file is empty", ErrInvalidAnswers)
		}
		return Answers{}, nil, fmt.Errorf("%w: answers file: %s", ErrInvalidAnswers, quotedValue.ReplaceAllString(decodeMessage(err), "`...`"))
	}
	var keys map[string]yaml.Node
	if err := yaml.Unmarshal(data, &keys); err != nil {
		return Answers{}, nil, fmt.Errorf("%w: answers file is not a mapping", ErrInvalidAnswers)
	}
	present := make(map[string]bool, len(keys))
	for k := range keys {
		present[k] = true
	}
	if err := a.Validate(); err != nil {
		return Answers{}, nil, err
	}
	return a, present, nil
}

// EN: decodeMessage flattens a decoder error to one line.
// RU: decodeMessage приводит ошибку декодера к одной строке.
func decodeMessage(err error) string {
	var typeErr *yaml.TypeError
	if errors.As(err, &typeErr) {
		return strings.Join(typeErr.Errors, "; ")
	}
	return strings.TrimPrefix(err.Error(), "yaml: ")
}

// EN: Validate checks the answers against the catalog and the allowed values.
// RU: Validate проверяет ответы по каталогу и допустимым значениям.
func (a Answers) Validate() error {
	if a.Version != AnswersVersion {
		return fmt.Errorf("%w: version must be %d", ErrInvalidAnswers, AnswersVersion)
	}
	switch a.SearXNG.Mode {
	case "", ModeNone, ModeManaged:
	case ModeExternal:
		if strings.TrimSpace(a.SearXNG.URL) == "" {
			return fmt.Errorf("%w: searxng.url is required for the external mode", ErrInvalidAnswers)
		}
	default:
		return fmt.Errorf("%w: searxng.mode must be none, managed or external", ErrInvalidAnswers)
	}
	known := providerEntries()
	for i, id := range a.Providers {
		if _, ok := known[id]; !ok {
			return fmt.Errorf("%w: providers[%d] is not a provider of the catalog", ErrInvalidAnswers, i)
		}
	}
	for i, c := range a.Clients {
		if c != clientClaude && c != clientCodex {
			return fmt.Errorf("%w: clients[%d] must be %s or %s", ErrInvalidAnswers, i, clientClaude, clientCodex)
		}
	}
	return a.validateCredentials(known)
}

// EN: validateCredentials checks the credential modes: only providers with a key have one, and gh only for GitHub.
// RU: validateCredentials проверяет способы получения секретов: он есть только у провайдеров с ключом, gh - только у GitHub.
func (a Answers) validateCredentials(known map[string]Entry) error {
	ids := make([]string, 0, len(a.Credentials))
	for id := range a.Credentials {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	for _, id := range ids {
		entry, ok := known[id]
		if !ok || entry.Credential == CredentialKeyless {
			return fmt.Errorf("%w: credentials holds an entry that is not a provider with a key", ErrInvalidAnswers)
		}
		allowed := []string{CredEnv, CredSkip}
		switch entry.Credential {
		case CredentialFreeKey:
			allowed = append(allowed, CredPrompt)
		case CredentialOptionalToken:
			allowed = append(allowed, CredGH)
		}
		if !slices.Contains(allowed, a.Credentials[id]) {
			return fmt.Errorf("%w: credentials.%s must be one of %s", ErrInvalidAnswers, id, strings.Join(allowed, ", "))
		}
	}
	return nil
}

// EN: Normalize returns the answers with providers and clients deduplicated in catalog order and the SearXNG mode defaulted;
// EN: Credentials and Keys are kept.
// RU: Normalize возвращает ответы, где провайдеры и клиенты без повторов в порядке каталога, а режим SearXNG задан по умолчанию;
// RU: Credentials и Keys сохраняются.
func (a Answers) Normalize() Answers {
	out := a
	var order []string
	for _, e := range Catalog() {
		if e.Kind == KindProvider {
			order = append(order, e.ID)
		}
	}
	out.Providers = dedupeInOrder(a.Providers, order)
	out.Clients = dedupeInOrder(a.Clients, []string{clientClaude, clientCodex})
	if out.SearXNG.Mode == "" {
		out.SearXNG.Mode = ModeNone
	}
	return out
}

// EN: dedupeInOrder removes repeats and sorts known values by order; values outside order follow in input order so that
// EN: validation still sees them.
// RU: dedupeInOrder убирает повторы и сортирует известные значения по order; значения вне order идут следом в порядке
// RU: ввода, чтобы проверка их по-прежнему видела.
func dedupeInOrder(values, order []string) []string {
	if len(values) == 0 {
		return values
	}
	seen := make(map[string]bool, len(values))
	for _, v := range values {
		seen[v] = true
	}
	out := make([]string, 0, len(seen))
	for _, o := range order {
		if seen[o] {
			out = append(out, o)
			delete(seen, o)
		}
	}
	for _, v := range values {
		if seen[v] {
			out = append(out, v)
			delete(seen, v)
		}
	}
	return out
}
