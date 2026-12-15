# EN: Build and verification targets for the clodus Go module.
# RU: Цели сборки и проверки Go-модуля clodus.

GOLANGCI_LINT_VERSION := v2.14.0
GOFUMPT_VERSION := v0.9.2
GOIMPORTS_VERSION := v0.50.0
GOVULNCHECK_VERSION := v1.11.0

MODULE := github.com/MorozFir/clodus
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo devel)
COMMIT ?= $(shell git rev-parse --short=12 HEAD 2>/dev/null || echo unknown)
LDFLAGS := -X $(MODULE)/internal/cli.Version=$(VERSION) -X $(MODULE)/internal/cli.Commit=$(COMMIT)
BIN := bin/clodus
# EN: Separate Go module that the root `go test ./...` does not reach.
# RU: Отдельный Go-модуль, до которого не доходит корневой `go test ./...`.
BENCH_SEARCH := bench/search

.PHONY: build fmt tools lint lint-version test vet check audit

# EN: build compiles the binary with version information injected through ldflags.
# RU: build собирает бинарный файл, передавая сведения о версии через ldflags.
build:
	go build -ldflags "$(LDFLAGS)" -o $(BIN) ./cmd/clodus

# EN: fmt formats the Go sources with gofumpt and goimports (local prefix is the module path).
# RU: fmt форматирует исходники Go через gofumpt и goimports (локальный префикс - путь модуля).
fmt:
	go run mvdan.cc/gofumpt@$(GOFUMPT_VERSION) -l -w cmd internal
	go run golang.org/x/tools/cmd/goimports@$(GOIMPORTS_VERSION) -local $(MODULE) -l -w cmd internal

# EN: tools installs the pinned golangci-lint into the Go binary directory.
# RU: tools устанавливает закрепленную версию golangci-lint в каталог бинарных файлов Go.
tools:
	go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@$(GOLANGCI_LINT_VERSION)

# EN: lint-version fails when the golangci-lint on PATH is not the pinned version.
# RU: lint-version завершается ошибкой, если golangci-lint из PATH не совпадает с закрепленной версией.
lint-version:
	@out=$$(golangci-lint version 2>&1); \
	printf '%s\n' "$$out" | grep -q -F "version $(GOLANGCI_LINT_VERSION:v%=%) " || \
	printf '%s\n' "$$out" | grep -q -F "version $(GOLANGCI_LINT_VERSION) " || \
	{ echo "golangci-lint $(GOLANGCI_LINT_VERSION) is required"; exit 1; }

# EN: lint runs golangci-lint after checking that it is the pinned version.
# RU: lint запускает golangci-lint, предварительно проверив, что это закрепленная версия.
lint: lint-version
	golangci-lint run

# EN: test runs the tests with the race detector.
# RU: test запускает тесты с детектором гонок.
test:
	go test -race ./...

# EN: vet runs go vet.
# RU: vet запускает go vet.
vet:
	go vet ./...

# EN: check runs every verification step, including the tests of the separate module bench/search.
# RU: check запускает все шаги проверки, включая тесты отдельного модуля bench/search.
check: lint-version
	go vet ./...
	golangci-lint run
	go test -race ./...
	cd $(BENCH_SEARCH) && go test -race ./...

# EN: audit reports known vulnerabilities of both Go modules (pinned govulncheck) and of the npm workspace. Every step
# EN: runs; any finding or error makes the target fail. It needs network access, so it is not a part of check.
# RU: audit сообщает об известных уязвимостях обоих модулей Go (закрепленный govulncheck) и npm workspace. Выполняются
# RU: все шаги; любая находка или ошибка завершает цель с ошибкой. Нужен доступ к сети, поэтому цель не входит в check.
audit:
	@status=0; \
	for dir in . $(BENCH_SEARCH); do \
		echo "govulncheck $$dir"; \
		(cd $$dir && go run golang.org/x/vuln/cmd/govulncheck@$(GOVULNCHECK_VERSION) ./...) || status=1; \
	done; \
	echo "npm audit"; \
	npm audit || status=1; \
	exit $$status
