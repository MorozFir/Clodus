// EN: Package provider declares the search provider port, its value types and the registry of adapters.
// RU: Пакет provider объявляет порт поискового провайдера, его типы значений и реестр адаптеров.
package provider

import (
	"context"
	"time"
)

// EN: Class is a source class served by providers.
// RU: Class - класс источников, обслуживаемый провайдерами.
type Class string

// EN: Source classes.
// RU: Классы источников.
const (
	ClassWeb   Class = "web"
	ClassDocs  Class = "docs"
	ClassCode  Class = "code"
	ClassPaper Class = "paper"
)

// EN: Valid reports whether the class is one of the known source classes.
// RU: Valid сообщает, относится ли класс к известным классам источников.
func (c Class) Valid() bool {
	switch c {
	case ClassWeb, ClassDocs, ClassCode, ClassPaper:
		return true
	default:
		return false
	}
}

// EN: Cost model kinds.
// RU: Виды модели стоимости.
const (
	CostFree    = "free"
	CostPerCall = "per-call"
)

// EN: CostModel describes how a provider charges for a call.
// RU: CostModel описывает, как провайдер тарифицирует вызов.
type CostModel struct {
	Kind       string
	PerCallUSD float64
}

// EN: Descriptor is the static description of a provider; Credential is the secret reference name.
// RU: Descriptor - статическое описание провайдера; Credential - имя ссылки на секрет.
type Descriptor struct {
	ID                 string
	Classes            []Class
	RequiresCredential bool
	Credential         string
	Cost               CostModel
	SupportsVersions   bool
	// EN: MinAttemptTimeout raises the attempt timeout of a provider that answers slower than the configured one allows.
	// RU: MinAttemptTimeout поднимает таймаут попытки провайдера, который отвечает дольше, чем позволяет настроенный.
	MinAttemptTimeout time.Duration
}

// EN: Query is one search request.
// RU: Query - один поисковый запрос.
type Query struct {
	Class   Class
	Text    string
	Limit   int
	Library string
	Version string
}

// EN: Item is one search result.
// RU: Item - один результат поиска.
type Item struct {
	URL         string
	Title       string
	Snippet     string
	Provider    string
	RetrievedAt time.Time
}

// EN: Response is the answer of a provider.
// RU: Response - ответ провайдера.
type Response struct {
	Items []Item
	Notes []string
}

// EN: Provider is the search provider port.
// RU: Provider - порт поискового провайдера.
type Provider interface {
	Descriptor() Descriptor
	Search(ctx context.Context, q Query) (Response, error)
}
