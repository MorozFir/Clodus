package setup

// EN: Prompt asks the setup questions on env.In and env.Out and returns the answers. Each answer is one line:
// EN: SearXNG (none, managed or a URL; a public host adds a yes/no question), providers (comma-separated ids), one line per
// EN: selected provider with a key (env, prompt, gh, skip; prompt reads the key through env.ReadSecret), clients
// EN: (comma-separated). End of input before the last question is an error that wraps io.ErrUnexpectedEOF.
// RU: Prompt задает вопросы setup через env.In и env.Out и возвращает ответы. Каждый ответ - одна строка:
// RU: SearXNG (none, managed или URL; публичный хост добавляет вопрос да/нет), провайдеры (id через запятую), по строке
// RU: на каждого выбранного провайдера с ключом (env, prompt, gh, skip; prompt читает ключ через env.ReadSecret), клиенты
// RU: (через запятую). Конец ввода до последнего вопроса - ошибка, оборачивающая io.ErrUnexpectedEOF.
func Prompt(env Env) (Answers, error) { return Answers{}, ErrNotImplemented }
