package render

import (
	"bytes"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/server"
)

func TestValidateAndResolveExternalAssets(t *testing.T) {
	dir := t.TempDir()
	srcPNG := filepath.Join(dir, "logo.png")
	img := image.NewRGBA(image.Rect(0, 0, 16, 16))
	img.Set(0, 0, color.RGBA{R: 10, G: 20, B: 30, A: 255})
	var buf bytes.Buffer
	if err := png.Encode(&buf, img); err != nil {
		t.Fatalf("encode png: %v", err)
	}
	if err := os.WriteFile(srcPNG, buf.Bytes(), 0o644); err != nil {
		t.Fatalf("write png: %v", err)
	}

	reg := assets.NewRegistry(dir)
	if _, err := reg.Add("brand-logo", srcPNG, assets.AddOptions{}); err != nil {
		t.Fatalf("registry add: %v", err)
	}

	srv, err := server.Start()
	if err != nil {
		t.Fatalf("server start: %v", err)
	}
	defer srv.Close()

	mgr, err := assets.NewManager(t.TempDir(), srv)
	if err != nil {
		t.Fatalf("assets manager: %v", err)
	}
	mgr.SetAssetDir(dir)

	eng := &Engine{
		srv:    srv,
		assets: mgr,
	}

	// Missing asset:// must produce MISSING_ASSET error
	resMissing := &LoadResult{
		StageMeta: StageMeta{
			ImageAssets: []ImageAssetRef{
				{ID: "img_1", Src: "asset://missing-logo"},
			},
			VideoClips: []VideoClipRef{
				{ID: "vid_1", Src: "asset://missing-clip"},
			},
			BGM: "asset://missing-bgm",
			AudioCues: []AudioCue{
				{Time: 0.5, SFX: "asset://missing-sfx"},
			},
		},
	}
	diags := eng.validateExternalAssets(resMissing)
	if len(diags) != 4 {
		t.Fatalf("expected 4 MISSING_ASSET diagnostics, got %d: %+v", len(diags), diags)
	}
	for _, d := range diags {
		if d.Code != "MISSING_ASSET" {
			t.Fatalf("expected MISSING_ASSET code, got %q", d.Code)
		}
	}

	// Present asset:// must validate cleanly and resolve to local HTTP server URL
	resOK := &LoadResult{
		StageMeta: StageMeta{
			ImageAssets: []ImageAssetRef{
				{ID: "img_1", Src: "asset://brand-logo"},
			},
		},
	}
	if diags := eng.validateExternalAssets(resOK); len(diags) != 0 {
		t.Fatalf("expected 0 diagnostics for locked asset, got %+v", diags)
	}

	assetMap := eng.resolveAssetMap(resOK.ImageAssets, nil, nil)
	if !strings.HasPrefix(assetMap["asset://brand-logo"], srv.BaseURL()+"/__kintax_media__/") {
		t.Fatalf("expected local HTTP URL for asset://brand-logo, got %q", assetMap["asset://brand-logo"])
	}
	if assetMap["img_1"] != assetMap["asset://brand-logo"] {
		t.Fatalf("expected img_1 and asset://brand-logo to match, got %+v", assetMap)
	}
}
