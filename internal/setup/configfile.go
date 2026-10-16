package setup

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"slices"

	"gopkg.in/yaml.v3"

	rconfig "github.com/MorozFir/clodus/internal/research/config"
	"github.com/MorozFir/clodus/internal/research/ratelimit"
)

// EN: maxMergedFileBytes caps the size of a user file that setup reads for merging.
// RU: maxMergedFileBytes ограничивает размер пользовательского файла, который setup читает для слияния.
const maxMergedFileBytes = 1 << 20

// EN: ConfigChange is the research section content that setup owns: the enabled providers, the order per class, the limits
// EN: and the SearXNG settings (nil when SearXNG is not selected).
// RU: ConfigChange - содержимое секции research, которым владеет setup: включенные провайдеры, порядок по классам,
// RU: ограничения и настройки SearXNG (nil, если SearXNG не выбран).
type ConfigChange struct {
	Providers []string
	SearXNG   *rconfig.SearXNGSettings
	Limits    map[string]rconfig.LimitSettings
	Order     map[string][]string
}

// EN: Selection is what the configuration file currently enables.
// RU: Selection - то, что файл конфигурации включает сейчас.
type Selection struct {
	Providers []string
	SearXNG   rconfig.SearXNGSettings
}

// EN: NewConfigChange builds the change for the selected catalog providers and the optional SearXNG settings: providers in
// EN: catalog order plus searxng, the default order per class filtered to them (all four classes present), the default limits.
// RU: NewConfigChange строит изменение для выбранных провайдеров каталога и необязательных настроек SearXNG: провайдеры в
// RU: порядке каталога плюс searxng, порядок по умолчанию для классов, отфильтрованный по ним (все четыре класса), и
// RU: ограничения по умолчанию.
func NewConfigChange(providers []string, searxng *rconfig.SearXNGSettings) ConfigChange {
	selected := []string{}
	for _, e := range Catalog() {
		if e.Kind == KindProvider && slices.Contains(providers, e.ID) {
			selected = append(selected, e.ID)
		}
	}
	if searxng != nil {
		selected = append(selected, SearXNGID)
	}
	change := ConfigChange{
		Providers: selected,
		Order:     make(map[string][]string, len(classOrder)),
		Limits:    map[string]rconfig.LimitSettings{},
	}
	if searxng != nil {
		copied := *searxng
		change.SearXNG = &copied
	}
	for _, class := range classOrder {
		ids := []string{}
		for _, id := range defaultOrder[class] {
			if slices.Contains(selected, id) {
				ids = append(ids, id)
			}
		}
		change.Order[string(class)] = ids
	}
	defaults := ratelimit.DefaultSettings()
	for _, id := range selected {
		if l, ok := defaults[id]; ok {
			change.Limits[id] = l
		}
	}
	return change
}

// EN: configDocument is the part of the configuration file that ReadSelection decodes.
// RU: configDocument - часть файла конфигурации, которую декодирует ReadSelection.
type configDocument struct {
	Research struct {
		Providers []string                `yaml:"providers"`
		SearXNG   rconfig.SearXNGSettings `yaml:"searxng"`
	} `yaml:"research"`
}

// EN: ReadSelection reads the enabled providers and the SearXNG settings from the configuration file; a missing file gives
// EN: an empty selection.
// RU: ReadSelection читает включенные провайдеры и настройки SearXNG из файла конфигурации; отсутствующий файл дает пустой выбор.
func ReadSelection(path string) (Selection, error) {
	data, err := readBounded(path)
	if errors.Is(err, fs.ErrNotExist) {
		return Selection{}, nil
	}
	if err != nil {
		return Selection{}, err
	}
	var doc configDocument
	if err := yaml.Unmarshal(data, &doc); err != nil {
		return Selection{}, fmt.Errorf("decode %s: %w", path, err)
	}
	return Selection{Providers: doc.Research.Providers, SearXNG: doc.Research.SearXNG}, nil
}

// EN: readBounded reads a user file of at most maxMergedFileBytes.
// RU: readBounded читает пользовательский файл размером не более maxMergedFileBytes.
func readBounded(path string) ([]byte, error) {
	f, err := os.Open(path) //nolint:gosec // G304: the path is a project file chosen by the operator.
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", path, err)
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, maxMergedFileBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", path, err)
	}
	if len(data) > maxMergedFileBytes {
		return nil, fmt.Errorf("read %s: file is larger than %d bytes", path, maxMergedFileBytes)
	}
	return data, nil
}

// EN: ApplyConfig merges the change into the configuration file at path, preserving every other key and comment; the file is
// EN: replaced through a temporary file and a rename and is not touched when the content is identical.
// RU: ApplyConfig вносит изменение в файл конфигурации по пути path, сохраняя остальные ключи и комментарии; файл заменяется
// RU: через временный файл и переименование и не затрагивается, если содержимое совпадает.
func ApplyConfig(path string, c ConfigChange) (changed bool, err error) {
	data, err := readBounded(path)
	exists := err == nil
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return false, err
	}
	var doc yaml.Node
	if exists {
		if err := yaml.Unmarshal(data, &doc); err != nil {
			return false, fmt.Errorf("decode %s: %w", path, err)
		}
	}
	if doc.Kind == 0 {
		doc = yaml.Node{Kind: yaml.DocumentNode, Content: []*yaml.Node{{Kind: yaml.MappingNode, Tag: "!!map"}}}
	}
	root := doc.Content[0]
	if root.Kind == yaml.ScalarNode && root.Tag == "!!null" {
		*root = yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	}
	if root.Kind != yaml.MappingNode {
		return false, fmt.Errorf("decode %s: the top level is not a mapping", path)
	}
	before, err := encodeNode(&doc)
	if err != nil {
		return false, fmt.Errorf("encode %s: %w", path, err)
	}
	research, err := mappingValue(root, "research", true)
	if err != nil {
		return false, fmt.Errorf("decode %s: %w", path, err)
	}
	if err := fillResearch(research, c); err != nil {
		return false, fmt.Errorf("update %s: %w", path, err)
	}
	after, err := encodeNode(&doc)
	if err != nil {
		return false, fmt.Errorf("encode %s: %w", path, err)
	}
	if exists && bytes.Equal(before, after) {
		return false, nil
	}
	if err := writeConfigAtomic(path, after, 0o644); err != nil {
		return false, err
	}
	return true, nil
}

// EN: encodeNode renders a document with two-space indentation.
// RU: encodeNode отображает документ с отступом в два пробела.
func encodeNode(doc *yaml.Node) ([]byte, error) {
	var buf bytes.Buffer
	enc := yaml.NewEncoder(&buf)
	enc.SetIndent(2)
	if err := enc.Encode(doc); err != nil {
		return nil, fmt.Errorf("encode yaml: %w", err)
	}
	if err := enc.Close(); err != nil {
		return nil, fmt.Errorf("encode yaml: %w", err)
	}
	return buf.Bytes(), nil
}

// EN: mappingValue returns the mapping stored under key, creating it (or replacing an empty value) when create is set.
// RU: mappingValue возвращает словарь по ключу key, создавая его (или заменяя пустое значение) при create.
func mappingValue(m *yaml.Node, key string, create bool) (*yaml.Node, error) {
	for i := 0; i+1 < len(m.Content); i += 2 {
		if m.Content[i].Value != key {
			continue
		}
		v := m.Content[i+1]
		if v.Kind == yaml.ScalarNode && v.Tag == "!!null" {
			*v = yaml.Node{Kind: yaml.MappingNode, Tag: "!!map", HeadComment: v.HeadComment, LineComment: v.LineComment, FootComment: v.FootComment}
		}
		if v.Kind != yaml.MappingNode {
			return nil, fmt.Errorf("%s is not a mapping", key)
		}
		if len(v.Content) == 0 {
			v.Style = 0
		}
		return v, nil
	}
	if !create {
		return nil, nil //nolint:nilnil // an absent optional mapping is not an error.
	}
	v := &yaml.Node{Kind: yaml.MappingNode, Tag: "!!map"}
	m.Content = append(m.Content, &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: key}, v)
	return v, nil
}

// EN: setEntry stores value under key in the mapping, keeping the comments of a replaced value; an entry whose decoded
// EN: content already equals want is left untouched so that formatting and comments survive.
// RU: setEntry сохраняет value по ключу key в словаре, сохраняя комментарии заменяемого значения; запись, чье декодированное
// RU: содержимое уже равно want, не затрагивается, чтобы сохранились форматирование и комментарии.
func setEntry(m *yaml.Node, key string, want any, build func() *yaml.Node) error {
	for i := 0; i+1 < len(m.Content); i += 2 {
		if m.Content[i].Value != key {
			continue
		}
		old := m.Content[i+1]
		if sameContent(old, want) {
			return nil
		}
		n := build()
		n.HeadComment, n.LineComment, n.FootComment = old.HeadComment, old.LineComment, old.FootComment
		m.Content[i+1] = n
		return nil
	}
	m.Content = append(m.Content, &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: key}, build())
	return nil
}

// EN: removeEntry deletes key from the mapping.
// RU: removeEntry удаляет ключ key из словаря.
func removeEntry(m *yaml.Node, key string) {
	for i := 0; i+1 < len(m.Content); i += 2 {
		if m.Content[i].Value == key {
			m.Content = slices.Delete(m.Content, i, i+2)
			return
		}
	}
}

// EN: sameContent reports whether the node decodes to a value equal to want.
// RU: sameContent сообщает, декодируется ли узел в значение, равное want.
func sameContent(n *yaml.Node, want any) bool {
	switch w := want.(type) {
	case []string:
		var got []string
		if n.Kind != yaml.SequenceNode || n.Decode(&got) != nil {
			return false
		}
		return slices.Equal(got, w)
	case rconfig.LimitSettings:
		var got rconfig.LimitSettings
		return n.Kind == yaml.MappingNode && n.Decode(&got) == nil && got == w && mappingKeys(n) == 4
	case rconfig.SearXNGSettings:
		var got rconfig.SearXNGSettings
		return n.Kind == yaml.MappingNode && n.Decode(&got) == nil && got == w
	}
	return false
}

// EN: mappingKeys returns the number of keys of a mapping node.
// RU: mappingKeys возвращает число ключей узла-словаря.
func mappingKeys(n *yaml.Node) int { return len(n.Content) / 2 }

// EN: stringList builds a flow sequence of strings.
// RU: stringList строит последовательность строк в потоковом стиле.
func stringList(values []string) *yaml.Node {
	n := &yaml.Node{Kind: yaml.SequenceNode, Tag: "!!seq", Style: yaml.FlowStyle}
	for _, v := range values {
		n.Content = append(n.Content, &yaml.Node{Kind: yaml.ScalarNode, Tag: "!!str", Value: v})
	}
	return n
}

// EN: encodeValue converts a Go value to a YAML node.
// RU: encodeValue преобразует значение Go в узел YAML.
func encodeValue(v any) (*yaml.Node, error) {
	var n yaml.Node
	if err := n.Encode(v); err != nil {
		return nil, fmt.Errorf("encode value: %w", err)
	}
	return &n, nil
}

// EN: fillResearch writes the owned keys of the research section: providers, order, limits and, when selected, searxng.
// RU: fillResearch записывает принадлежащие setup ключи секции research: providers, order, limits и, если выбран, searxng.
func fillResearch(research *yaml.Node, c ConfigChange) error {
	providers := c.Providers
	if providers == nil {
		providers = []string{}
	}
	if err := setEntry(research, "providers", providers, func() *yaml.Node { return stringList(providers) }); err != nil {
		return err
	}
	order, err := mappingValue(research, "order", true)
	if err != nil {
		return err
	}
	for _, class := range classOrder {
		ids := c.Order[string(class)]
		if ids == nil {
			ids = []string{}
		}
		if err := setEntry(order, string(class), ids, func() *yaml.Node { return stringList(ids) }); err != nil {
			return err
		}
	}
	if err := fillLimits(research, c.Limits); err != nil {
		return err
	}
	if c.SearXNG == nil {
		removeEntry(research, "searxng")
		return nil
	}
	return setEntry(research, "searxng", *c.SearXNG, func() *yaml.Node {
		n, _ := encodeValue(*c.SearXNG)
		return n
	})
}

// EN: fillLimits makes research.limits hold exactly the given entries for the catalog providers; entries of other ids stay.
// RU: fillLimits делает так, что research.limits содержит ровно заданные записи для провайдеров каталога; записи других id остаются.
func fillLimits(research *yaml.Node, limits map[string]rconfig.LimitSettings) error {
	node, err := mappingValue(research, "limits", true)
	if err != nil {
		return err
	}
	for _, e := range Catalog() {
		if _, ok := limits[e.ID]; !ok {
			removeEntry(node, e.ID)
		}
	}
	ids := make([]string, 0, len(limits))
	for id := range limits {
		ids = append(ids, id)
	}
	slices.Sort(ids)
	for _, id := range ids {
		l := limits[id]
		if err := setEntry(node, id, l, func() *yaml.Node {
			n, _ := encodeValue(l)
			n.Style = yaml.FlowStyle
			return n
		}); err != nil {
			return err
		}
	}
	if len(node.Content) == 0 {
		removeEntry(research, "limits")
	}
	return nil
}

// EN: writeConfigAtomic writes data to a temporary file in the directory of path and renames it over path; the mode of an
// EN: existing file is kept.
// RU: writeConfigAtomic записывает data во временный файл в каталоге path и переименовывает его поверх path; режим
// RU: существующего файла сохраняется.
func writeConfigAtomic(path string, data []byte, perm fs.FileMode) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o755); err != nil { //nolint:gosec // G301: the project directory is not private data.
		return fmt.Errorf("create directory %s: %w", dir, err)
	}
	if info, err := os.Stat(path); err == nil {
		perm = info.Mode().Perm()
	}
	tmp, err := os.CreateTemp(dir, "."+filepath.Base(path)+".tmp-*")
	if err != nil {
		return fmt.Errorf("create temporary file in %s: %w", dir, err)
	}
	name := tmp.Name()
	cleanup := func() { _ = os.Remove(name) }
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		cleanup()
		return fmt.Errorf("write %s: %w", name, err)
	}
	if err := tmp.Chmod(perm); err != nil {
		_ = tmp.Close()
		cleanup()
		return fmt.Errorf("set mode of %s: %w", name, err)
	}
	if err := tmp.Sync(); err != nil {
		_ = tmp.Close()
		cleanup()
		return fmt.Errorf("sync %s: %w", name, err)
	}
	if err := tmp.Close(); err != nil {
		cleanup()
		return fmt.Errorf("close %s: %w", name, err)
	}
	if err := os.Rename(name, path); err != nil {
		cleanup()
		return fmt.Errorf("replace %s: %w", path, err)
	}
	return nil
}
