package ratelimit

import (
	rconfig "github.com/MorozFir/clodus/internal/research/config"
)

// EN: DefaultLimits returns the published free limits by provider id.
// RU: DefaultLimits возвращает опубликованные бесплатные ограничения по id провайдера.
func DefaultLimits() map[string]Limit { return nil }

// EN: DefaultSources returns, by provider id, the address of the page that publishes the limit.
// RU: DefaultSources возвращает по id провайдера адрес страницы, публикующей ограничение.
func DefaultSources() map[string]string { return nil }

// EN: DefaultSettings returns the default limits in the form of the configuration section.
// RU: DefaultSettings возвращает ограничения по умолчанию в форме секции конфигурации.
func DefaultSettings() map[string]rconfig.LimitSettings { return nil }

// EN: DefaultConfigYAML renders the research.limits section of the default configuration with a source comment per provider.
// RU: DefaultConfigYAML формирует секцию research.limits конфигурации по умолчанию с комментарием об источнике для каждого провайдера.
func DefaultConfigYAML() ([]byte, error) { return nil, ErrNotImplemented }
