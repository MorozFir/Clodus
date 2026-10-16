package setup

import (
	"errors"
	"io"
)

// EN: AnswersVersion is the only supported version of the answers file schema.
// RU: AnswersVersion - единственная поддерживаемая версия схемы файла ответов.
const AnswersVersion = 1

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

// EN: LoadAnswers decodes an answers file (at most 64 KiB) strictly: unknown keys, a wrong version, ids outside the catalog and values
// EN: outside the allowed sets are rejected with an error that wraps ErrInvalidAnswers and names the key.
// RU: LoadAnswers строго декодирует файл ответов (не более 64 КиБ): неизвестные ключи, неверная версия, id вне каталога и значения вне
// RU: допустимых наборов отклоняются ошибкой, которая оборачивает ErrInvalidAnswers и называет ключ.
func LoadAnswers(r io.Reader) (Answers, error) { return Answers{}, ErrNotImplemented }

// EN: Validate checks the answers against the catalog and the allowed values.
// RU: Validate проверяет ответы по каталогу и допустимым значениям.
func (a Answers) Validate() error { return ErrNotImplemented }

// EN: Normalize returns the answers with providers and clients deduplicated in catalog order and the SearXNG mode defaulted;
// EN: Credentials and Keys are kept.
// RU: Normalize возвращает ответы, где провайдеры и клиенты без повторов в порядке каталога, а режим SearXNG задан по умолчанию;
// RU: Credentials и Keys сохраняются.
func (a Answers) Normalize() Answers { return Answers{} }
