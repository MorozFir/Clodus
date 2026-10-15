package ratelimit

import "go.uber.org/fx"

// EN: Module is the fx module of the limiter; the implementation registers the tracker, limiter, reporter and command here.
// RU: Module - fx-модуль ограничителя; реализация регистрирует здесь трекер, ограничитель, Reporter и команду.
var Module = fx.Module("research-ratelimit")
