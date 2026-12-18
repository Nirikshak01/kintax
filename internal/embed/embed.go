package embedassets

import (
	"embed"
	"io/fs"
)

//go:embed all:webdist
var rawWebDist embed.FS

//go:embed assets-manifest.json
var AssetsManifestJSON []byte

//go:embed SKILL.md
var SkillMarkdown []byte

//go:embed webdist/system-prompt.txt
var SystemPromptTXT []byte

//go:embed webdist/schema-catalog.json
var SchemaCatalogJSON []byte

// WebDistFS returns an fs.FS rooted at the embedded Vite dist/ directory.
func WebDistFS() (fs.FS, error) {
	return fs.Sub(rawWebDist, "webdist")
}
