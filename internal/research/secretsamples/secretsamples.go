// EN: Package secretsamples holds sample secret values, one or more per built-in secret rule of the outbound guard. The
// EN: configuration layer uses them to reject allow-list patterns that would switch the secret scan off.
// RU: Пакет secretsamples содержит образцы значений секретов, по одному или несколько на каждое встроенное правило
// RU: исходящего охранника. Слой конфигурации использует их, чтобы отклонять шаблоны списка разрешенных, отключающие
// RU: поиск секретов.
package secretsamples

// EN: Values returns the sample secret values. Each is the part of a secret that the allow-list is matched against. They
// EN: are assembled from pieces so that no complete secret-like literal sits in the source text.
// RU: Values возвращает образцы значений секретов. Каждый - та часть секрета, с которой сопоставляется список
// RU: разрешенных. Они собираются из частей, чтобы в тексте исходников не было готового литерала, похожего на секрет.
func Values() []string {
	return []string{
		"AKIA" + "J4ZQ7XB2MN5PW3RT",
		"aws_secret_access_key = \"" + "wJalrXUtnFEMI/K7MDENG/bPxRfiCYzq3nB8vLpA",
		"ghp_" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8",
		"glpat-" + "4kZ9mQ2xT7vB1nR8cD5w",
		"xoxb-" + "123456789012-123456789012-AbCdEfGhIjKlMnOpQrStUvWx",
		"AIza" + "SyA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q",
		"sk_" + "live_" + "4eC39HqLyjWDarjtT1zdp7dc",
		"eyJhbGciOiJIUzI1NiJ9" + "." + "eyJzdWIiOiIxMjM0NTY3ODkwIn0" + "." + "dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk",
		"-----BEGIN RSA " + "PRIVATE KEY-----",
		"Bearer " + "9d4f7a1c3e5b8d2f6a0c4e8b1d3f5a79",
		"Pa55w0rd" + "Z9q",
		"Zx9Qw3Er5Ty7" + "Ui1Op2As4Df6Gh8",
	}
}
