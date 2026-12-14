package assets

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

// WriteCreditsFile writes CREDITS.txt next to the rendered output file.
func WriteCreditsFile(outputMP4Path string, credits []AssetCredit) error {
	outDir := filepath.Dir(outputMP4Path)
	creditsPath := filepath.Join(outDir, "CREDITS.txt")

	seen := make(map[string]bool)
	var unique []AssetCredit

	// Always credit embedded OFL fonts.
	baseCredits := []AssetCredit{
		{
			Kind:        "font",
			Name:        "Inter (Regular, SemiBold, Bold)",
			SourceURL:   "https://github.com/rsms/inter",
			License:     "SIL Open Font License 1.1 (OFL)",
			Attribution: "Rasmus Andersson",
		},
		{
			Kind:        "font",
			Name:        "JetBrains Mono (Regular, Bold)",
			SourceURL:   "https://github.com/JetBrains/JetBrainsMono",
			License:     "SIL Open Font License 1.1 (OFL)",
			Attribution: "JetBrains",
		},
	}

	all := append(baseCredits, credits...)
	for _, c := range all {
		key := c.Kind + "|" + c.Name + "|" + c.SourceURL
		if seen[key] {
			continue
		}
		seen[key] = true
		unique = append(unique, c)
	}

	sort.Slice(unique, func(i, j int) bool {
		if unique[i].Kind != unique[j].Kind {
			return unique[i].Kind < unique[j].Kind
		}
		return unique[i].Name < unique[j].Name
	})

	var sb strings.Builder
	sb.WriteString("UGOKU Render Asset Credits\n")
	sb.WriteString("===========================\n")
	sb.WriteString(fmt.Sprintf("Render: %s\n\n", filepath.Base(outputMP4Path)))

	for _, c := range unique {
		sb.WriteString(fmt.Sprintf("[%s] %s\n", strings.ToUpper(c.Kind), c.Name))
		sb.WriteString(fmt.Sprintf("  License: %s\n", c.License))
		if c.Attribution != "" {
			sb.WriteString(fmt.Sprintf("  Attribution: %s\n", c.Attribution))
		}
		if c.SourceURL != "" {
			sb.WriteString(fmt.Sprintf("  Source: %s\n", c.SourceURL))
		}
		sb.WriteString("\n")
	}

	return os.WriteFile(creditsPath, []byte(sb.String()), 0644)
}

// IconCredit returns the AssetCredit metadata for an Iconify icon name.
func IconCredit(name string) AssetCredit {
	prefix, iconName := splitIconName(name)
	return AssetCredit{
		Kind:        "icon",
		Name:        prefix + ":" + iconName,
		SourceURL:   fmt.Sprintf("https://api.iconify.design/%s/%s.svg", prefix, iconName),
		License:     iconifyKnownLicense(prefix),
		Attribution: fmt.Sprintf("Iconify (%s collection)", prefix),
	}
}

// EmojiCredit returns the CC-BY 4.0 AssetCredit metadata for a Twemoji character.
func EmojiCredit(ch string) AssetCredit {
	cp := emojiCodepoints(ch)
	return AssetCredit{
		Kind:        "emoji",
		Name:        ch + " (" + cp + ")",
		SourceURL:   fmt.Sprintf("https://cdn.jsdelivr.net/gh/jdecked/twemoji@16.0.1/assets/svg/%s.svg", cp),
		License:     "CC-BY 4.0",
		Attribution: "Twemoji 16.0.1 (https://github.com/jdecked/twemoji)",
	}
}
