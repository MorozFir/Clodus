package fetch

import (
	"bytes"
	"strings"
	"unicode"
	"unicode/utf8"

	"golang.org/x/net/html"
	"golang.org/x/net/html/charset"
	"golang.org/x/text/encoding"
	"golang.org/x/text/encoding/charmap"
	"golang.org/x/text/encoding/japanese"
	xunicode "golang.org/x/text/encoding/unicode"
)

const (
	// EN: prescanLimit is the number of leading bytes searched for a meta declaration of the charset.
	// RU: prescanLimit - число начальных байт, в которых ищется объявление кодировки в meta.
	prescanLimit = 1024
	// EN: sniffSample is the number of leading bytes that the candidate charsets are scored on.
	// RU: sniffSample - число начальных байт, по которым оцениваются кандидаты кодировок.
	sniffSample = 32 * 1024
	// EN: Score weights of a decoded non-ASCII rune; a candidate with the highest sum wins.
	// RU: Веса декодированной не-ASCII руны; побеждает кандидат с наибольшей суммой.
	scoreLetter        = 1
	scoreMixedScript   = -3
	scoreAccentRun     = -2
	scoreSymbol        = -1
	scoreHalfwidthKana = -3
	scoreControl       = -10
	scoreMixedCase     = -2
	// EN: Half-width katakana range of Unicode; rare in real text, frequent when a Cyrillic text is read as Shift_JIS.
	// RU: Диапазон полуширинной катаканы Unicode; в живом тексте редок, но часто получается при чтении кириллицы как Shift_JIS.
	halfwidthKanaFirst = 0xFF61
	halfwidthKanaLast  = 0xFF9F
)

// EN: legacyCandidates are the single-byte and multi-byte charsets tried, in order of preference, for a body that
// EN: declares no charset and is not valid UTF-8.
// RU: legacyCandidates - однобайтовые и многобайтовые кодировки, пробуемые в порядке предпочтения для тела без
// RU: объявленной кодировки, не являющегося валидным UTF-8.
var legacyCandidates = []encoding.Encoding{
	charmap.Windows1251,
	japanese.ShiftJIS,
	japanese.EUCJP,
	charmap.KOI8R,
	charmap.Windows1252,
}

// EN: toUTF8 converts the body to UTF-8. The charset is chosen in this order: a declared one (the Content-Type
// EN: parameter, a byte order mark, a meta element of an HTML page) wins and invalid sequences become U+FFFD; without a
// EN: declaration a body that is valid UTF-8 stays as it is; only otherwise a legacy charset is sniffed. When cut is
// EN: set, the body ended at the size limit: an incomplete trailing character is ignored. The byte order mark is dropped.
// RU: toUTF8 преобразует тело в UTF-8. Кодировка выбирается в таком порядке: объявленная (параметр Content-Type, метка
// RU: порядка байт, элемент meta HTML-страницы) побеждает, а невалидные последовательности становятся U+FFFD; без
// RU: объявления валидное UTF-8 остается как есть; только иначе определяется устаревшая кодировка. Если задан cut, тело
// RU: оборвано на лимите размера: неполный завершающий символ игнорируется. Метка порядка байт отбрасывается.
func toUTF8(body []byte, contentType, kind string, cut bool) []byte {
	enc, name, certain := charset.DetermineEncoding(body[:min(len(body), prescanLimit)], contentType)
	if !certain {
		enc, name = nil, ""
		if kind == "text/html" || kind == "application/xhtml+xml" {
			enc, name = metaEncoding(body[:min(len(body), prescanLimit)])
		}
	}
	var out []byte
	switch {
	case enc == nil:
		out = decodeUndeclared(body, cut)
	case name == "utf-8":
		out = decodeWith(xunicode.UTF8, cutIf(body, cut), false)
	default:
		out = decodeWith(enc, body, cut)
	}
	return bytes.TrimPrefix(out, []byte("\ufeff"))
}

// EN: cutIf drops an incomplete trailing UTF-8 sequence when the body was cut at the size limit.
// RU: cutIf отбрасывает неполную завершающую последовательность UTF-8, если тело оборвано на лимите размера.
func cutIf(body []byte, cut bool) []byte {
	if cut {
		return cutRune(body)
	}
	return body
}

// EN: decodeWith decodes the body with the encoding; invalid input becomes U+FFFD. With trim set, a replacement left at
// EN: the end by a character split at the size limit is removed.
// RU: decodeWith декодирует тело заданной кодировкой; невалидный ввод становится U+FFFD. При trim замена в конце,
// RU: оставшаяся от символа, разрезанного на лимите размера, удаляется.
func decodeWith(enc encoding.Encoding, body []byte, trim bool) []byte {
	decoded, err := enc.NewDecoder().Bytes(body)
	if err != nil {
		return []byte(strings.ToValidUTF8(string(body), "\ufffd"))
	}
	if trim {
		decoded = bytes.TrimSuffix(decoded, []byte("\ufffd"))
	}
	return decoded
}

// EN: decodeUndeclared handles a body without a declared charset: valid UTF-8 (ignoring an incomplete trailing
// EN: sequence of a cut body) is kept, anything else is sniffed.
// RU: decodeUndeclared обрабатывает тело без объявленной кодировки: валидный UTF-8 (без учета неполной завершающей
// RU: последовательности обрезанного тела) сохраняется, остальное определяется по содержимому.
func decodeUndeclared(body []byte, cut bool) []byte {
	whole := cutIf(body, cut)
	if utf8.Valid(whole) {
		return whole
	}
	return decodeWith(sniffLegacy(body, cut), body, cut)
}

// EN: firstNonASCII returns the index of the first byte of the body that is not ASCII, or the body length if none. The
// EN: byte starts a character in every candidate charset, because only ASCII bytes precede it.
// RU: firstNonASCII возвращает индекс первого не-ASCII байта тела или длину тела, если такого нет. Этот байт начинает
// RU: символ в любой кодировке-кандидате, так как перед ним только ASCII-байты.
func firstNonASCII(body []byte) int {
	for i, b := range body {
		if b >= utf8.RuneSelf {
			return i
		}
	}
	return len(body)
}

// EN: sniffLegacy picks the legacy charset under which the sample of the body reads as the most plausible text. The
// EN: sample begins at the first non-ASCII byte, so a long ASCII head does not hide the text that decides the charset.
// RU: sniffLegacy выбирает устаревшую кодировку, в которой образец тела читается как наиболее правдоподобный текст.
// RU: Образец начинается с первого не-ASCII байта, поэтому длинное ASCII-начало не скрывает текст, определяющий кодировку.
func sniffLegacy(body []byte, cut bool) encoding.Encoding {
	start := firstNonASCII(body)
	sample := body[start:min(len(body), start+sniffSample)]
	atEnd := cut || start+len(sample) < len(body)
	best, bestScore := legacyCandidates[len(legacyCandidates)-1], 0
	first := true
	for _, enc := range legacyCandidates {
		decoded, err := enc.NewDecoder().Bytes(sample)
		if err != nil {
			continue
		}
		if atEnd {
			decoded = bytes.TrimSuffix(decoded, []byte("\ufffd"))
		}
		score, ok := scoreText(string(decoded))
		if ok && (first || score > bestScore) {
			best, bestScore, first = enc, score, false
		}
	}
	return best
}

// EN: scoreText rates how plausible decoded text is; it reports false when the text holds a replacement character.
// RU: scoreText оценивает правдоподобность декодированного текста; возвращает false, если в тексте есть символ замены.
func scoreText(text string) (int, bool) {
	var score int
	var prev rune
	for _, r := range text {
		switch {
		case r == utf8.RuneError:
			return 0, false
		case r < utf8.RuneSelf:
			if isASCIILetter(r) && prev >= utf8.RuneSelf && unicode.IsLetter(prev) && !unicode.Is(unicode.Latin, prev) {
				score += scoreMixedScript
			}
		default:
			score += scoreRune(r, prev)
		}
		prev = r
	}
	return score, true
}

// EN: scoreRune rates one non-ASCII rune given the rune before it.
// RU: scoreRune оценивает одну не-ASCII руну с учетом предыдущей.
func scoreRune(r, prev rune) int {
	switch {
	case unicode.IsControl(r):
		return scoreControl
	case r >= halfwidthKanaFirst && r <= halfwidthKanaLast:
		return scoreHalfwidthKana
	case !unicode.IsLetter(r):
		return scoreSymbol
	}
	score := scoreLetter
	switch {
	case isASCIILetter(prev) && !unicode.Is(unicode.Latin, r):
		score += scoreMixedScript - scoreLetter
	case prev >= utf8.RuneSelf && unicode.Is(unicode.Latin, r) && unicode.Is(unicode.Latin, prev) && unicode.IsLetter(prev):
		score += scoreAccentRun - scoreLetter
	case unicode.IsLower(prev) && unicode.IsUpper(r):
		score += scoreMixedCase - scoreLetter
	}
	return score
}

// EN: isASCIILetter reports whether r is a letter of the basic Latin alphabet.
// RU: isASCIILetter сообщает, является ли r буквой базового латинского алфавита.
func isASCIILetter(r rune) bool { return r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' }

// EN: metaEncoding returns the encoding declared by a meta element (charset or http-equiv Content-Type) in the head
// EN: of an HTML document, or nil. A UTF-16 declaration cannot be true for bytes that are readable as markup and is
// EN: read as UTF-8.
// RU: metaEncoding возвращает кодировку, объявленную элементом meta (charset или http-equiv Content-Type) в начале
// RU: HTML-документа, или nil. Объявление UTF-16 не может быть верным для байт, читаемых как разметка, и трактуется
// RU: как UTF-8.
func metaEncoding(head []byte) (encoding.Encoding, string) {
	z := html.NewTokenizer(bytes.NewReader(head))
	for {
		switch z.Next() {
		case html.ErrorToken:
			return nil, ""
		case html.StartTagToken, html.SelfClosingTagToken:
			tag, hasAttr := z.TagName()
			if string(tag) != "meta" || !hasAttr {
				continue
			}
			if enc, name := lookupMeta(z); enc != nil {
				return enc, name
			}
		}
	}
}

// EN: lookupMeta reads the attributes of a meta tag and resolves the charset they declare.
// RU: lookupMeta читает атрибуты тега meta и определяет объявленную ими кодировку.
func lookupMeta(z *html.Tokenizer) (encoding.Encoding, string) {
	var label, content string
	var httpEquiv bool
	for {
		key, val, more := z.TagAttr()
		switch string(key) {
		case "charset":
			label = string(val)
		case "content":
			content = string(val)
		case "http-equiv":
			httpEquiv = strings.EqualFold(string(val), "content-type")
		}
		if !more {
			break
		}
	}
	if label == "" && httpEquiv {
		label = charsetParam(content)
	}
	enc, name := charset.Lookup(label)
	if enc == nil {
		return nil, ""
	}
	if name == "utf-16le" || name == "utf-16be" {
		return charset.Lookup("utf-8")
	}
	return enc, name
}

// EN: charsetParam extracts the value of the charset parameter from a content attribute such as "text/html; charset=x".
// RU: charsetParam извлекает значение параметра charset из атрибута content вида "text/html; charset=x".
func charsetParam(content string) string {
	idx := indexFoldASCII(content, "charset")
	if idx < 0 {
		return ""
	}
	rest := strings.TrimLeft(content[idx+len("charset"):], " \t")
	if !strings.HasPrefix(rest, "=") {
		return ""
	}
	rest = strings.Trim(strings.TrimLeft(rest[1:], " \t"), `"'`)
	if end := strings.IndexAny(rest, `;"' `); end >= 0 {
		rest = rest[:end]
	}
	return rest
}

// EN: indexFoldASCII returns the byte index of the first ASCII case-insensitive occurrence of the lower-case ASCII word
// EN: in s, or -1. The index refers to s itself, whatever bytes s holds.
// RU: indexFoldASCII возвращает байтовый индекс первого вхождения слова word (строчные ASCII) в s без учета регистра
// RU: ASCII, или -1. Индекс относится к самой s при любых ее байтах.
func indexFoldASCII(s, word string) int {
	for i := 0; i+len(word) <= len(s); i++ {
		match := true
		for j := 0; j < len(word); j++ {
			c := s[i+j]
			if c >= 'A' && c <= 'Z' {
				c += 'a' - 'A'
			}
			if c != word[j] {
				match = false
				break
			}
		}
		if match {
			return i
		}
	}
	return -1
}
