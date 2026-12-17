// EN: Separate module that excludes the fixture corpus (Go sources under `*/change/**`) from the root module,
// EN: so `go build ./...`, `go vet ./...` and linters run at the repository root do not compile the fixtures.
// RU: Отдельный модуль, исключающий корпус фикстур (Go-исходники в `*/change/**`) из корневого модуля,
// RU: чтобы `go build ./...`, `go vet ./...` и линтеры в корне репозитория не компилировали фикстуры.
module calibrationcorpus

go 1.27
