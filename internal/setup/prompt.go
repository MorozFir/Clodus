package setup

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"slices"
	"strings"
)

// EN: prompter reads the answers line by line and writes the questions.
// RU: prompter читает ответы построчно и пишет вопросы.
type prompter struct {
	in  *bufio.Reader
	out io.Writer
	env Env
}

// EN: ask prints a question and returns the trimmed answer line; the end of input before a line is io.ErrUnexpectedEOF.
// RU: ask печатает вопрос и возвращает обрезанную строку ответа; конец ввода до строки - io.ErrUnexpectedEOF.
func (p *prompter) ask(question, topic string) (string, error) {
	if _, err := fmt.Fprint(p.out, question); err != nil {
		return "", fmt.Errorf("write question about %s: %w", topic, err)
	}
	line, err := p.in.ReadString('\n')
	if err != nil {
		if !errors.Is(err, io.EOF) {
			return "", fmt.Errorf("read answer about %s: %w", topic, err)
		}
		if line == "" {
			return "", fmt.Errorf("read answer about %s: %w", topic, io.ErrUnexpectedEOF)
		}
	}
	return strings.TrimSpace(line), nil
}

// EN: splitList splits a comma-separated answer into lower-case ids; an empty answer is an empty list.
// RU: splitList делит ответ через запятую на id в нижнем регистре; пустой ответ дает пустой список.
func splitList(answer string) []string {
	var out []string
	for _, part := range strings.Split(answer, ",") {
		if id := strings.ToLower(strings.TrimSpace(part)); id != "" {
			out = append(out, id)
		}
	}
	return out
}

// EN: Prompt asks the setup questions on env.In and env.Out and returns the answers. Each answer is one line:
// EN: SearXNG (none, managed or a URL; a public host adds a yes/no question), providers (comma-separated ids), one line per
// EN: selected provider with a key (env, prompt, gh, skip; prompt reads the key through env.ReadSecret), clients
// EN: (comma-separated). End of input before the last question is an error that wraps io.ErrUnexpectedEOF.
// RU: Prompt задает вопросы setup через env.In и env.Out и возвращает ответы. Каждый ответ - одна строка:
// RU: SearXNG (none, managed или URL; публичный хост добавляет вопрос да/нет), провайдеры (id через запятую), по строке
// RU: на каждого выбранного провайдера с ключом (env, prompt, gh, skip; prompt читает ключ через env.ReadSecret), клиенты
// RU: (через запятую). Конец ввода до последнего вопроса - ошибка, оборачивающая io.ErrUnexpectedEOF.
func Prompt(env Env) (Answers, error) {
	var in io.Reader = strings.NewReader("")
	if env.In != nil {
		in = env.In
	}
	out := io.Discard
	if env.Out != nil {
		out = env.Out
	}
	p := &prompter{in: bufio.NewReader(in), out: out, env: env}
	a := Answers{Version: AnswersVersion}
	var err error
	if a.SearXNG, err = p.askSearXNG(); err != nil {
		return Answers{}, err
	}
	if a.Providers, err = p.askProviders(); err != nil {
		return Answers{}, err
	}
	if err := p.askCredentials(&a); err != nil {
		return Answers{}, err
	}
	line, err := p.ask("Clients to register (claude, codex; comma-separated, empty for none): ", "clients")
	if err != nil {
		return Answers{}, err
	}
	a.Clients = splitList(line)
	a = a.Normalize()
	if err := a.Validate(); err != nil {
		return Answers{}, err
	}
	return a, nil
}

// EN: askSearXNG asks for the SearXNG choice and, for a public host, for the confirmation.
// RU: askSearXNG спрашивает выбор SearXNG и, для публичного хоста, подтверждение.
func (p *prompter) askSearXNG() (SearXNGChoice, error) {
	line, err := p.ask("SearXNG (none, managed, or the URL of an existing instance) [none]: ", "searxng")
	if err != nil {
		return SearXNGChoice{}, err
	}
	switch strings.ToLower(line) {
	case "", ModeNone:
		return SearXNGChoice{Mode: ModeNone}, nil
	case ModeManaged:
		return SearXNGChoice{Mode: ModeManaged}, nil
	}
	choice := SearXNGChoice{Mode: ModeExternal, URL: line}
	_, err = ValidateInstance(line, false)
	switch {
	case err == nil:
	case errors.Is(err, errPublicHost):
		answer, aerr := p.ask("The host is neither loopback nor private. Allow a public host? (yes/no) [no]: ", "searxng.allow_public")
		if aerr != nil {
			return SearXNGChoice{}, aerr
		}
		choice.AllowPublic = strings.EqualFold(answer, "yes") || strings.EqualFold(answer, "y")
	default:
		return SearXNGChoice{}, err
	}
	return choice, nil
}

// EN: askProviders shows the catalog and asks for the provider ids.
// RU: askProviders показывает каталог и спрашивает id провайдеров.
func (p *prompter) askProviders() ([]string, error) {
	if _, err := fmt.Fprintln(p.out, "\nAvailable providers and services:"); err != nil {
		return nil, fmt.Errorf("write catalog: %w", err)
	}
	if err := RenderCatalog(p.out); err != nil {
		return nil, err
	}
	line, err := p.ask("Providers to enable (comma-separated ids, empty for none): ", "providers")
	if err != nil {
		return nil, err
	}
	providers := splitList(line)
	if err := (Answers{Version: AnswersVersion, Providers: providers}).Validate(); err != nil {
		return nil, err
	}
	return providers, nil
}

// EN: askCredentials asks, for every selected provider with a key in catalog order, how the key is obtained and reads a typed key.
// RU: askCredentials спрашивает для каждого выбранного провайдера с ключом в порядке каталога, как получить ключ, и читает введенный ключ.
func (p *prompter) askCredentials(a *Answers) error {
	for _, e := range Catalog() {
		if e.Kind != KindProvider || e.Credential == CredentialKeyless || !slices.Contains(a.Providers, e.ID) {
			continue
		}
		modes := CredEnv + ", " + CredSkip
		if e.Credential == CredentialFreeKey {
			modes += ", " + CredPrompt
		} else {
			modes += ", " + CredGH
		}
		line, err := p.ask(fmt.Sprintf("Key of %s (%s) [env]: ", e.ID, modes), "credentials."+e.ID)
		if err != nil {
			return err
		}
		mode := strings.ToLower(line)
		if mode == "" {
			mode = CredEnv
		}
		if a.Credentials == nil {
			a.Credentials = map[string]string{}
		}
		a.Credentials[e.ID] = mode
		if err := a.validateCredentials(providerEntries()); err != nil {
			return err
		}
		if mode != CredPrompt {
			continue
		}
		key, err := p.readKey(e.ID)
		if err != nil {
			return err
		}
		if a.Keys == nil {
			a.Keys = map[string]string{}
		}
		a.Keys[e.ID] = key
	}
	return nil
}

// EN: readKey reads one key without echo through env.ReadSecret, or from the next input line when it is not set.
// RU: readKey читает один ключ без эха через env.ReadSecret или из следующей строки ввода, если он не задан.
func (p *prompter) readKey(id string) (string, error) {
	question := fmt.Sprintf("Enter the key of %s (the input is not shown): ", id)
	var key string
	if p.env.ReadSecret != nil {
		if _, err := fmt.Fprint(p.out, question); err != nil {
			return "", fmt.Errorf("write question about key of %s: %w", id, err)
		}
		secret, err := p.env.ReadSecret()
		_, _ = fmt.Fprintln(p.out)
		if err != nil {
			return "", fmt.Errorf("read key of %s: %w", id, err)
		}
		key = strings.TrimSpace(secret)
	} else {
		line, err := p.ask(question, "key of "+id)
		if err != nil {
			return "", err
		}
		key = line
	}
	if key == "" {
		return "", fmt.Errorf("%w: the key of %s is empty", ErrInvalidAnswers, id)
	}
	return key, nil
}
