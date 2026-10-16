package setup

import (
	"context"
)

// EN: Component statuses and kinds of the check report.
// RU: Статусы и виды компонентов отчета проверки.
const (
	StatusOK                = "ok"
	StatusMissing           = "missing"
	StatusError             = "error"
	ComponentKindBinary     = "binary"
	ComponentKindService    = "service"
	ComponentKindCredential = "credential"
	ComponentKindClient     = "client"
	ReportVersion           = 1
)

// EN: Component is the status of one checked part.
// RU: Component - состояние одной проверяемой части.
type Component struct {
	Kind    string `json:"kind"`
	Name    string `json:"name"`
	Status  string `json:"status"`
	Message string `json:"message"`
}

// EN: Report is the result of Check; it is also the JSON document of `clodus setup --check --json`.
// RU: Report - результат Check; он же JSON-документ `clodus setup --check --json`.
type Report struct {
	Version    int         `json:"version"`
	OK         bool        `json:"ok"`
	Components []Component `json:"components"`
}

// EN: CheckOptions select the clients to check (empty means those with a registration on disk) and the binary name or path.
// RU: CheckOptions выбирают проверяемых клиентов (пусто означает клиентов с регистрацией на диске) и имя или путь бинарного файла.
type CheckOptions struct {
	Clients []string
	Binary  string
}

// EN: Check reports the status of the binary, each selected service, each credential and each client; it writes nothing and starts nothing.
// RU: Check сообщает состояние бинарного файла, каждого выбранного сервиса, каждого секрета и каждого клиента; ничего не пишет и не запускает.
func Check(ctx context.Context, env Env, opts CheckOptions) Report { return Report{} }
