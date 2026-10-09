// EN: Package research composes the modules of the research gateway: configuration, providers, router, fetch and tools.
// RU: Пакет research собирает модули шлюза исследований: конфигурацию, провайдеров, маршрутизатор, загрузку страниц и инструменты.
package research

import "go.uber.org/fx"

// EN: Module composes the research gateway; the sub-modules are listed here by the implementation.
// RU: Module собирает шлюз исследований; подмодули перечисляются здесь при реализации.
var Module = fx.Module("research")
