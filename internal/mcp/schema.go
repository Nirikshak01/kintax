package mcp

import (
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	embedassets "github.com/Nirikshak01/kintax/internal/embed"
)

// BuildSchemaPrompt serves the embedded system-prompt.txt generated from kintaxLibrary.prompt().
func BuildSchemaPrompt(_ *assets.Manifest) string {
	return strings.TrimSpace(string(embedassets.SystemPromptTXT))
}
