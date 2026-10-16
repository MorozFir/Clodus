package config

import (
	"fmt"
	"reflect"
	"strings"

	"gopkg.in/yaml.v3"
)

// EN: credentialType is the reflect type of Credential.
// RU: credentialType - reflect-тип Credential.
var credentialType = reflect.TypeFor[Credential]()

// EN: isNull reports whether the node is an explicit YAML null.
// RU: isNull сообщает, является ли узел явным YAML null.
func isNull(node *yaml.Node) bool {
	return node.Kind == yaml.ScalarNode && node.Tag == "!!null"
}

// EN: checkNode walks the YAML node together with the Go type it decodes into. It reports keys
// EN: that the type does not declare and literal values in credential fields, both with the dotted path.
// RU: checkNode обходит YAML-узел вместе с Go-типом, в который он декодируется. Он сообщает о ключах,
// RU: не объявленных в типе, и о литералах в полях секретов, в обоих случаях с точечным путем.
func checkNode(node *yaml.Node, typ reflect.Type, path string) error {
	for node.Kind == yaml.AliasNode && node.Alias != nil {
		node = node.Alias
	}
	for typ.Kind() == reflect.Pointer {
		typ = typ.Elem()
	}
	if typ == credentialType {
		if isNull(node) {
			return nil
		}
		if _, ok := referenceName(node); !ok {
			return fmt.Errorf("field %s: %w", path, ErrLiteralCredential)
		}
		return nil
	}
	switch typ.Kind() {
	case reflect.Struct:
		return checkStruct(node, typ, path)
	case reflect.Slice, reflect.Array:
		return checkSequence(node, typ.Elem(), path)
	case reflect.Map:
		return checkMap(node, typ.Elem(), path)
	default:
		return nil
	}
}

// EN: checkStruct validates a mapping node against the yaml-tagged fields of a struct type.
// RU: checkStruct проверяет узел-отображение по полям структуры с тегами yaml.
func checkStruct(node *yaml.Node, typ reflect.Type, path string) error {
	if node.Kind != yaml.MappingNode {
		return nil
	}
	fields := map[string]reflect.Type{}
	collectFields(typ, fields)
	for i := 0; i+1 < len(node.Content); i += 2 {
		key, value := node.Content[i], node.Content[i+1]
		if key.Value == "<<" {
			continue
		}
		fieldType, ok := fields[key.Value]
		if !ok {
			return fmt.Errorf("key %s.%s: %w", path, key.Value, ErrUnknownKey)
		}
		if err := checkNode(value, fieldType, path+"."+key.Value); err != nil {
			return err
		}
	}
	return nil
}

// EN: collectFields maps YAML key names to field types, flattening inline structs.
// RU: collectFields сопоставляет имена YAML-ключей типам полей, раскрывая встроенные структуры.
func collectFields(typ reflect.Type, fields map[string]reflect.Type) {
	for i := range typ.NumField() {
		f := typ.Field(i)
		if !f.IsExported() {
			continue
		}
		name, opts, _ := strings.Cut(f.Tag.Get("yaml"), ",")
		if name == "-" {
			continue
		}
		if strings.Contains(","+opts+",", ",inline,") {
			inner := f.Type
			for inner.Kind() == reflect.Pointer {
				inner = inner.Elem()
			}
			if inner.Kind() == reflect.Struct {
				collectFields(inner, fields)
			}
			continue
		}
		if name == "" {
			name = strings.ToLower(f.Name)
		}
		fields[name] = f.Type
	}
}

// EN: checkSequence validates every element of a sequence node.
// RU: checkSequence проверяет каждый элемент узла-последовательности.
func checkSequence(node *yaml.Node, elem reflect.Type, path string) error {
	if node.Kind != yaml.SequenceNode {
		return nil
	}
	for i, item := range node.Content {
		if err := checkNode(item, elem, fmt.Sprintf("%s[%d]", path, i)); err != nil {
			return err
		}
	}
	return nil
}

// EN: checkMap validates every value of a mapping node decoded into a Go map.
// RU: checkMap проверяет каждое значение узла-отображения, декодируемого в Go-map.
func checkMap(node *yaml.Node, elem reflect.Type, path string) error {
	if node.Kind != yaml.MappingNode {
		return nil
	}
	for i := 0; i+1 < len(node.Content); i += 2 {
		if err := checkNode(node.Content[i+1], elem, path+"."+node.Content[i].Value); err != nil {
			return err
		}
	}
	return nil
}
