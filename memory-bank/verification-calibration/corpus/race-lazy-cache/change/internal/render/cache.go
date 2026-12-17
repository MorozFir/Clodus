package render

// Cache memoizes rendered pages by name. It is shared by all HTTP handlers and is safe for concurrent use.
// Cache запоминает отрисованные страницы по имени. Он общий для всех HTTP-обработчиков и безопасен для параллельного использования.
type Cache struct {
	load  func(name string) (string, error)
	pages map[string]string
}

// NewCache returns a cache that reads page sources with load.
// NewCache возвращает кэш, который читает исходники страниц через load.
func NewCache(load func(name string) (string, error)) *Cache {
	return &Cache{load: load, pages: make(map[string]string)}
}

// Page returns the HTML of the page, rendering and storing it on the first request.
// Page возвращает HTML страницы, отрисовывая и сохраняя его при первом запросе.
func (c *Cache) Page(name string) (string, error) {
	if html, ok := c.pages[name]; ok {
		return html, nil
	}
	src, err := c.load(name)
	if err != nil {
		return "", err
	}
	html := ToHTML(src)
	c.pages[name] = html
	return html, nil
}

// Invalidate drops the cached HTML of the page after an edit.
// Invalidate удаляет кэшированный HTML страницы после правки.
func (c *Cache) Invalidate(name string) {
	delete(c.pages, name)
}
