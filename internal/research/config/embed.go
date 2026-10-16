package config

import _ "embed"

// EN: DefaultsYAML is the embedded default `research` section: provider list and per-class order.
// RU: DefaultsYAML - встроенная секция `research` по умолчанию: список провайдеров и порядок по классам.
//
//go:embed defaults.yaml
var DefaultsYAML []byte
