package setup_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gopkg.in/yaml.v3"
)

// EN: bLoadYAML reads a repository file and decodes it as generic YAML data; a missing file fails the test.
// RU: bLoadYAML читает файл репозитория и декодирует его как обобщенные данные YAML; отсутствие файла роняет тест.
func bLoadYAML(t testing.TB, rel string) map[string]any {
	t.Helper()
	path := filepath.Join(bRepoRoot(t), filepath.FromSlash(rel))
	require.FileExists(t, path, "%s must exist", rel)
	data, err := os.ReadFile(path)
	require.NoError(t, err)
	var doc map[string]any
	require.NoError(t, yaml.Unmarshal(data, &doc), "%s is not valid YAML", rel)
	require.NotNil(t, doc, "%s is empty", rel)
	return doc
}

// EN: bMap returns the nested mapping under the keys, failing when a step is missing or not a mapping.
// RU: bMap возвращает вложенное отображение по ключам и падает, если шаг отсутствует или не является отображением.
func bMap(t testing.TB, doc map[string]any, keys ...string) map[string]any {
	t.Helper()
	cur := doc
	for _, k := range keys {
		next, ok := cur[k].(map[string]any)
		require.True(t, ok, "key %q is missing or not a mapping (path %v)", k, keys)
		cur = next
	}
	return cur
}

// EN: bStrings converts a YAML sequence of scalars to strings.
// RU: bStrings преобразует последовательность скаляров YAML в строки.
func bStrings(t testing.TB, v any) []string {
	t.Helper()
	list, ok := v.([]any)
	require.True(t, ok, "not a sequence: %v", v)
	out := make([]string, 0, len(list))
	for _, e := range list {
		s, ok := e.(string)
		require.True(t, ok, "not a string: %v", e)
		out = append(out, s)
	}
	return out
}

// EN: bService returns the searxng service of the compose file.
// RU: bService возвращает сервис searxng файла compose.
func bService(t testing.TB) map[string]any {
	t.Helper()
	compose := bLoadYAML(t, "deploy/compose.yaml")
	return bMap(t, compose, "services", "searxng")
}

// EN: The compose file defines searxng under its own profile with an image and a healthcheck.
// RU: Файл compose определяет searxng под собственным профилем с образом и проверкой здоровья.
func TestComposeDefinesSearXNGUnderOwnProfile(t *testing.T) {
	svc := bService(t)

	assert.Contains(t, bStrings(t, svc["profiles"]), "searxng", "the service is started only with --profile searxng")
	image, _ := svc["image"].(string)
	assert.NotEmpty(t, image, "the service has an image")
	hc := bMap(t, svc, "healthcheck")
	assert.NotEmpty(t, hc["test"], "the healthcheck has a test command")
}

// EN: Every published port is bound to 127.0.0.1, searxng listens on the loopback interface of the host network, and the
// EN: settings file is mounted read-only.
// RU: Каждый публикуемый порт привязан к 127.0.0.1, searxng слушает интерфейс loopback сети хоста, а файл настроек смонтирован
// RU: только для чтения.
func TestComposePublishesOnLoopbackAndMountsSettingsReadOnly(t *testing.T) {
	compose := bLoadYAML(t, "deploy/compose.yaml")
	services := bMap(t, compose, "services")
	require.Contains(t, services, "searxng")

	for name, raw := range services {
		svc, ok := raw.(map[string]any)
		require.True(t, ok, "service %s is not a mapping", name)
		ports, _ := svc["ports"].([]any)
		if name == "searxng" {
			assert.Equal(t, "host", svc["network_mode"], "searxng uses the host network")
			assert.Empty(t, ports, "the host network publishes no ports")
			env := bStrings(t, svc["environment"])
			assert.Contains(t, env, "GRANIAN_HOST=127.0.0.1", "searxng listens on the loopback interface only")
			assert.Contains(t, env, "GRANIAN_PORT=18080", "searxng listens on the default base_url port")
		}
		for _, p := range ports {
			switch v := p.(type) {
			case string:
				assert.True(t, strings.HasPrefix(v, "127.0.0.1:"), "service %s publishes %q outside loopback", name, v)
			case map[string]any:
				assert.Equal(t, "127.0.0.1", v["host_ip"], "service %s publishes %v outside loopback", name, v)
			default:
				t.Errorf("service %s has a port entry of unexpected type: %v", name, p)
			}
		}
	}

	var mounted bool
	volumes, _ := bService(t)["volumes"].([]any)
	for _, raw := range volumes {
		switch v := raw.(type) {
		case string:
			if strings.Contains(v, "settings.yml") {
				mounted = true
				assert.True(t, strings.HasSuffix(v, ":ro"), "settings.yml is mounted writable: %q", v)
			}
		case map[string]any:
			if src, _ := v["source"].(string); strings.Contains(src, "settings.yml") {
				mounted = true
				assert.Equal(t, true, v["read_only"], "settings.yml is mounted writable: %v", v)
			}
		}
	}
	assert.True(t, mounted, "deploy/searxng/settings.yml is mounted into the service")
}

// EN: The instance settings enable the json format and disable the limiter and the image proxy.
// RU: Настройки экземпляра включают формат json и отключают ограничитель и прокси изображений.
func TestSearXNGSettingsEnableJSONAndDisableLimiter(t *testing.T) {
	settings := bLoadYAML(t, "deploy/searxng/settings.yml")

	assert.Contains(t, bStrings(t, bMap(t, settings, "search")["formats"]), "json")
	server := bMap(t, settings, "server")
	assert.Equal(t, false, server["limiter"], "server.limiter must be explicitly false")
	assert.Equal(t, false, server["image_proxy"], "server.image_proxy must be explicitly false")
}
