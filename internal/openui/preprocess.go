package openui

import (
	"regexp"
	"strings"
)

const openuiMarkerPrefix = "]]>openui:"
const openuiContentMarker = "]]>openui:content"

var stmtLineStartRe = regexp.MustCompile(`^\s*\$?[a-zA-Z_][a-zA-Z0-9_]*\s*=`)

// ExtractProtocolContent extracts the content body from a host-wrapped message
// using OpenUI 1.0 message protocol rules (prompt.md section 7).
// When streaming is true, trailing partial marker prefixes are held back.
func ExtractProtocolContent(raw string, streaming bool) string {
	// Normalize \r\n to \n for consistent line processing.
	text := strings.ReplaceAll(raw, "\r\n", "\n")

	if streaming {
		text = holdBackPartialMarker(text)
	}

	// Check if there are any markers at all (either at line start or mid-line content marker).
	lines := splitLinesPreserve(text)
	var normalizedLines []string
	for _, line := range lines {
		// Split mid-line ]]>openui:content(?|\n|EOF)
		for {
			idx := strings.Index(line, openuiContentMarker)
			if idx > 0 {
				after := line[idx+len(openuiContentMarker):]
				if after == "" || strings.HasPrefix(after, "?") || strings.HasPrefix(after, "\n") {
					normalizedLines = append(normalizedLines, line[:idx])
					line = line[idx:]
					continue
				}
			}
			break
		}
		normalizedLines = append(normalizedLines, line)
	}

	hasContentMarker := false
	hasAnyMarker := false
	for _, line := range normalizedLines {
		trimmed := strings.TrimSuffix(line, "\n")
		if isMarkerLine(trimmed) {
			hasAnyMarker = true
			kind := parseMarkerKind(trimmed)
			if kind == "content" {
				hasContentMarker = true
			}
		}
	}

	if !hasAnyMarker {
		return text
	}

	if !hasContentMarker {
		// Text before the first marker is the content when there is no content marker.
		var before strings.Builder
		for _, line := range normalizedLines {
			trimmed := strings.TrimSuffix(line, "\n")
			if isMarkerLine(trimmed) {
				break
			}
			before.WriteString(line)
		}
		return strings.TrimSuffix(before.String(), "\n")
	}

	// Last content section wins; text after `end` stays with the section it interrupted.
	lastContentIdx := -1
	for i, line := range normalizedLines {
		trimmed := strings.TrimSuffix(line, "\n")
		if isMarkerLine(trimmed) && parseMarkerKind(trimmed) == "content" {
			lastContentIdx = i
		}
	}

	var out strings.Builder
	for i := lastContentIdx + 1; i < len(normalizedLines); i++ {
		trimmed := strings.TrimSuffix(normalizedLines[i], "\n")
		if isMarkerLine(trimmed) {
			kind := parseMarkerKind(trimmed)
			if kind == "end" {
				continue
			}
			// Another section (like context or unknown) ends content section.
			break
		}
		out.WriteString(normalizedLines[i])
	}
	return strings.TrimSuffix(out.String(), "\n")
}

func holdBackPartialMarker(text string) string {
	lastNL := strings.LastIndexByte(text, '\n')
	tail := text
	prefix := ""
	if lastNL >= 0 {
		prefix = text[:lastNL+1]
		tail = text[lastNL+1:]
	}
	// Hold back if tail is a prefix of ]]>openui: or starts with ]]>openui:
	if len(tail) > 0 && len(tail) < len(openuiMarkerPrefix) && strings.HasPrefix(openuiMarkerPrefix, tail) {
		return prefix
	}
	if strings.HasPrefix(tail, openuiMarkerPrefix) {
		return prefix
	}
	// Also check partial ]]>openui:content at end of a line.
	if idx := strings.LastIndex(tail, "]]>"); idx >= 0 {
		frag := tail[idx:]
		if strings.HasPrefix(openuiContentMarker, frag) || strings.HasPrefix(frag, openuiContentMarker) {
			return prefix + tail[:idx]
		}
	}
	return text
}

func splitLinesPreserve(s string) []string {
	if s == "" {
		return nil
	}
	var lines []string
	start := 0
	for i := 0; i < len(s); i++ {
		if s[i] == '\n' {
			lines = append(lines, s[start:i+1])
			start = i + 1
		}
	}
	if start < len(s) {
		lines = append(lines, s[start:])
	}
	return lines
}

func isMarkerLine(line string) bool {
	if !strings.HasPrefix(line, openuiMarkerPrefix) {
		return false
	}
	rest := line[len(openuiMarkerPrefix):]
	if rest == "" {
		return false
	}
	i := 0
	for i < len(rest) && rest[i] >= 'a' && rest[i] <= 'z' {
		i++
	}
	if i == 0 {
		return false
	}
	return i == len(rest) || rest[i] == '?'
}

func parseMarkerKind(line string) string {
	rest := line[len(openuiMarkerPrefix):]
	if q := strings.IndexByte(rest, '?'); q >= 0 {
		return rest[:q]
	}
	return rest
}

// PreprocessText runs protocol extraction, fence extraction, comment stripping, and trimming.
func PreprocessText(raw string, streaming bool) string {
	content := ExtractProtocolContent(raw, streaming)
	extracted := ExtractFences(content)
	stripped := StripComments(extracted)
	if streaming {
		return strings.TrimLeft(stripped, " \t\r\n")
	}
	return strings.TrimSpace(stripped)
}

// ExtractFences extracts OpenUI Lang code from markdown fences per language.md section 1.2.
func ExtractFences(text string) string {
	text = strings.ReplaceAll(text, "\r\n", "\n")
	lines := strings.Split(text, "\n")

	type codeBlock struct {
		lang  string
		lines []string
	}
	var blocks []codeBlock
	var outside []string

	inFence := false
	inDQ := false
	curLang := ""
	var curBlock []string

	for _, line := range lines {
		if !inFence {
			if lang, inlineCode, ok := parseFenceOpen(line); ok {
				inFence = true
				inDQ = false
				curLang = lang
				curBlock = nil
				if inlineCode != "" {
					curBlock = append(curBlock, inlineCode)
					inDQ = advanceDoubleQuoteState(inlineCode, false)
				}
				continue
			}
			// Outside blocks: track double-quoted string state only on statement lines.
			if inDQ || isStatementLineStart(line) {
				inDQ = advanceDoubleQuoteState(line, inDQ)
			}
			outside = append(outside, line)
		} else {
			if !inDQ && isFenceClose(line) {
				blocks = append(blocks, codeBlock{lang: curLang, lines: curBlock})
				inFence = false
				inDQ = false
				curLang = ""
				curBlock = nil
				continue
			}
			curBlock = append(curBlock, line)
			inDQ = advanceDoubleQuoteState(line, inDQ)
		}
	}
	if inFence {
		// Unterminated block runs to end of text.
		blocks = append(blocks, codeBlock{lang: curLang, lines: curBlock})
	}

	var programBlocks []string
	for _, b := range blocks {
		if strings.EqualFold(b.lang, "openui-js") {
			continue
		}
		joined := strings.Join(b.lines, "\n")
		if blockStartsWithStatement(joined) {
			programBlocks = append(programBlocks, joined)
		}
	}

	if len(programBlocks) > 0 {
		return strings.Join(programBlocks, "\n")
	}

	outsideText := strings.Join(outside, "\n")
	if textHasStatement(outsideText) {
		return outsideText
	}
	// If there were blocks that didn't look like statements and outside didn't either, return raw text.
	if len(blocks) == 0 {
		return text
	}
	return outsideText
}

func parseFenceOpen(line string) (lang string, inline string, ok bool) {
	trimmed := strings.TrimLeft(line, " \t")
	if !strings.HasPrefix(trimmed, "```") {
		return "", "", false
	}
	rest := trimmed[3:]
	// Inline code: three backticks that close again on the same line.
	if strings.Contains(rest, "```") {
		return "", "", false
	}
	restTrimmed := strings.TrimLeft(rest, " \t")
	if restTrimmed == "" {
		return "", "", true
	}
	// Language tag is the first whitespace-delimited token if it doesn't contain '='.
	spaceIdx := strings.IndexAny(restTrimmed, " \t")
	if spaceIdx < 0 {
		if strings.Contains(restTrimmed, "=") {
			return "", restTrimmed, true
		}
		return restTrimmed, "", true
	}
	first := restTrimmed[:spaceIdx]
	after := strings.TrimSpace(restTrimmed[spaceIdx+1:])
	if strings.Contains(first, "=") {
		return "", restTrimmed, true
	}
	return first, after, true
}

func isFenceClose(line string) bool {
	trimmed := strings.TrimSpace(line)
	if !strings.HasPrefix(trimmed, "```") {
		return false
	}
	for i := 0; i < len(trimmed); i++ {
		if trimmed[i] != '`' {
			return false
		}
	}
	return true
}

func advanceDoubleQuoteState(line string, inDQ bool) bool {
	for i := 0; i < len(line); i++ {
		c := line[i]
		if inDQ {
			if c == '\\' {
				i++
				continue
			}
			if c == '"' {
				inDQ = false
			}
		} else {
			if c == '"' {
				inDQ = true
			} else if c == '\'' {
				// Skip single-quoted string on same line so '"' inside '...' doesn't open DQ.
				i++
				for i < len(line) {
					if line[i] == '\\' {
						i += 2
						continue
					}
					if line[i] == '\'' {
						break
					}
					i++
				}
			}
		}
	}
	return inDQ
}

func isStatementLineStart(line string) bool {
	return stmtLineStartRe.MatchString(line)
}

func blockStartsWithStatement(block string) bool {
	stripped := StripComments(block)
	for _, line := range strings.Split(stripped, "\n") {
		t := strings.TrimSpace(line)
		if t == "" {
			continue
		}
		return isStatementLineStart(t)
	}
	return false
}

func textHasStatement(text string) bool {
	stripped := StripComments(text)
	for _, line := range strings.Split(stripped, "\n") {
		if isStatementLineStart(line) {
			return true
		}
	}
	return false
}

// StripComments strips // and # line comments outside single/double-quoted strings.
func StripComments(text string) string {
	var out strings.Builder
	out.Grow(len(text))
	inQuote := byte(0)
	for i := 0; i < len(text); i++ {
		c := text[i]
		if inQuote != 0 {
			out.WriteByte(c)
			if c == '\\' && i+1 < len(text) {
				i++
				out.WriteByte(text[i])
				continue
			}
			if c == inQuote {
				inQuote = 0
			}
			continue
		}
		if c == '"' || c == '\'' {
			inQuote = c
			out.WriteByte(c)
			continue
		}
		if c == '#' || (c == '/' && i+1 < len(text) && text[i+1] == '/') {
			// Skip until newline.
			for i < len(text) && text[i] != '\n' {
				i++
			}
			if i < len(text) && text[i] == '\n' {
				out.WriteByte('\n')
			}
			continue
		}
		out.WriteByte(c)
	}
	return out.String()
}
