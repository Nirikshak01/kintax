package render

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"

	"github.com/chromedp/cdproto/emulation"
	"github.com/chromedp/cdproto/page"
	"github.com/chromedp/chromedp"
)

// Browser wraps a single persistent headless Chromium tab configured for
// low-RAM CPU-only frame capture.
type Browser struct {
	execPath    string
	allocCancel context.CancelFunc
	tabCtx      context.Context
	tabCancel   context.CancelFunc
	lastW       int64
	lastH       int64
}

// FindBrowser locates an installed Chromium / Chrome / Brave binary without
// downloading any external browser bundle.
func FindBrowser() (string, error) {
	if envPath := strings.TrimSpace(os.Getenv("KINTAX_CHROME_PATH")); envPath != "" {
		if info, err := os.Stat(envPath); err == nil && !info.IsDir() {
			return envPath, nil
		}
		return "", fmt.Errorf("KINTAX_CHROME_PATH %q does not exist", envPath)
	}

	candidates := []string{
		"chromium",
		"chromium-browser",
		"google-chrome",
		"google-chrome-stable",
		"brave",
		"brave-browser",
	}
	for _, name := range candidates {
		if p, err := exec.LookPath(name); err == nil && isWorkingBrowser(p) {
			return p, nil
		}
	}

	absFallbacks := []string{
		"/usr/bin/chromium",
		"/usr/bin/chromium-browser",
		"/usr/bin/google-chrome",
		"/usr/bin/brave",
		"/usr/bin/brave-browser",
		"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
		"/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
	}
	for _, p := range absFallbacks {
		if info, err := os.Stat(p); err == nil && !info.IsDir() && isWorkingBrowser(p) {
			return p, nil
		}
	}

	return "", errors.New("no Chromium/Chrome/Brave binary found; install chromium/chrome/brave or set KINTAX_CHROME_PATH")
}

func isWorkingBrowser(binPath string) bool {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	return exec.CommandContext(ctx, binPath, "--version").Run() == nil
}

// LaunchBrowser starts 1 single headless tab and navigates to headlessURL (e.g. http://127.0.0.1:<port>/?headless=1).
func LaunchBrowser(headlessURL string) (*Browser, error) {
	execPath, err := FindBrowser()
	if err != nil {
		return nil, err
	}

	opts := append(chromedp.DefaultExecAllocatorOptions[:],
		chromedp.ExecPath(execPath),
		chromedp.DisableGPU,
		chromedp.NoSandbox,
		chromedp.Flag("headless", "new"),
		chromedp.Flag("disable-setuid-sandbox", true),
		chromedp.Flag("mute-audio", true),
		chromedp.Flag("disable-extensions", true),
		chromedp.Flag("disable-background-networking", true),
		chromedp.Flag("font-render-hinting", "none"),
		chromedp.Flag("disable-dev-shm-usage", true),
		chromedp.Flag("renderer-process-limit", "1"),
	)

	allocCtx, allocCancel := chromedp.NewExecAllocator(context.Background(), opts...)
	tabCtx, tabCancel := chromedp.NewContext(allocCtx)

	b := &Browser{
		execPath:    execPath,
		allocCancel: allocCancel,
		tabCtx:      tabCtx,
		tabCancel:   tabCancel,
	}

	// First Run allocates the browser (do not put timeout on tabCtx itself).
	if err := chromedp.Do(tabCtx, chromedp.Navigate(headlessURL)); err != nil {
		b.Close()
		return nil, fmt.Errorf("navigate headless stage %q: %w", headlessURL, err)
	}

	// Wait for React to mount and register window.__KINTAX_LOAD__.
	readyCtx, readyCancel := context.WithTimeout(tabCtx, 15*time.Second)
	defer readyCancel()
	if err := b.waitForBridgeReady(readyCtx); err != nil {
		b.Close()
		return nil, err
	}

	return b, nil
}

// ExecPath returns the resolved Chromium/Chrome/Brave binary path.
func (b *Browser) ExecPath() string {
	return b.execPath
}

// Close shuts down the browser tab and allocator cleanly.
func (b *Browser) Close() {
	if b.tabCancel != nil {
		b.tabCancel()
	}
	if b.allocCancel != nil {
		b.allocCancel()
	}
}

func (b *Browser) waitForBridgeReady(ctx context.Context) error {
	deadline := time.Now().Add(15 * time.Second)
	for {
		ready, err := chromedp.Run(ctx, chromedp.Evaluate[bool](
			`typeof window.__KINTAX_LOAD__ === "function" && typeof window.__KINTAX_SEEK__ === "function" && typeof window.__KINTAX_META__ === "function"`,
		))
		if err == nil && ready {
			return nil
		}
		if time.Now().After(deadline) {
			if err != nil {
				return fmt.Errorf("timed out waiting for Kintax bridge: %w", err)
			}
			return errors.New("timed out waiting for window.__KINTAX_LOAD__ bridge")
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(50 * time.Millisecond):
		}
	}
}

// Load compiles and mounts ouiSource + assetMap inside the headless stage via window.__KINTAX_LOAD__,
// optionally passing CLI aspect/fps overrides, and resizes the CDP viewport to match the compiled aspect dimensions.
func (b *Browser) Load(ouiSource string, assetMap map[string]string, overrides ...LoadOverrides) (*LoadResult, error) {
	if assetMap == nil {
		assetMap = map[string]string{}
	}
	srcJSON, err := json.Marshal(ouiSource)
	if err != nil {
		return nil, fmt.Errorf("marshal oui source: %w", err)
	}
	assetsJSON, err := json.Marshal(assetMap)
	if err != nil {
		return nil, fmt.Errorf("marshal asset map: %w", err)
	}

	var expr string
	if len(overrides) > 0 && (overrides[0].Aspect != "" || overrides[0].FPS > 0) {
		ovJSON, err := json.Marshal(overrides[0])
		if err != nil {
			return nil, fmt.Errorf("marshal load overrides: %w", err)
		}
		expr = fmt.Sprintf(`window.__KINTAX_LOAD__(%s, %s, %s)`, string(srcJSON), string(assetsJSON), string(ovJSON))
	} else {
		expr = fmt.Sprintf(`window.__KINTAX_LOAD__(%s, %s)`, string(srcJSON), string(assetsJSON))
	}
	callCtx, cancel := context.WithTimeout(b.tabCtx, 15*time.Second)
	defer cancel()

	res, err := chromedp.Run(callCtx, chromedp.Evaluate[LoadResult](expr))
	if err != nil {
		return nil, fmt.Errorf("__KINTAX_LOAD__ failed: %w", err)
	}

	if res.Width > 0 && res.Height > 0 {
		if err := b.SetViewport(int64(res.Width), int64(res.Height)); err != nil {
			return nil, err
		}
	}
	return &res, nil
}

// SetViewport configures exact CDP device metrics with deviceScaleFactor=1.
func (b *Browser) SetViewport(width, height int64) error {
	if b.lastW == width && b.lastH == height {
		return nil
	}
	ctx, cancel := context.WithTimeout(b.tabCtx, 10*time.Second)
	defer cancel()

	_, err := chromedp.Call(ctx, emulation.SetDeviceMetricsOverride, emulation.SetDeviceMetricsOverrideParams{
		Width:             width,
		Height:            height,
		DeviceScaleFactor: 1,
		Mobile:            false,
	})
	if err != nil {
		return fmt.Errorf("SetDeviceMetricsOverride(%dx%d): %w", width, height, err)
	}
	b.lastW = width
	b.lastH = height
	return nil
}

// Seek seeks the stage timeline to t (seconds) and awaits media/font readiness
// via window.__KINTAX_SEEK__(t).
func (b *Browser) Seek(t float64) (float64, error) {
	ctx, cancel := context.WithTimeout(b.tabCtx, 90*time.Second)
	defer cancel()

	expr := fmt.Sprintf(`window.__KINTAX_SEEK__(%.6f)`, t)
	settledT, err := chromedp.Run(ctx, chromedp.Evaluate[float64](expr, chromedp.EvalAwaitPromise))
	if err != nil {
		return 0, fmt.Errorf("__KINTAX_SEEK__(%.3f) failed: %w", t, err)
	}
	return settledT, nil
}

// CaptureJPEG captures the current frame as JPEG bytes at the given quality (e.g. 92).
func (b *Browser) CaptureJPEG(quality int) ([]byte, error) {
	q := int64(quality)
	return b.captureScreenshot(page.CaptureScreenshotFormatJpeg, &q)
}

// CapturePNG captures the current frame as lossless PNG bytes.
func (b *Browser) CapturePNG() ([]byte, error) {
	return b.captureScreenshot(page.CaptureScreenshotFormatPng, nil)
}

func (b *Browser) captureScreenshot(format page.CaptureScreenshotFormat, quality *int64) ([]byte, error) {
	ctx, cancel := context.WithTimeout(b.tabCtx, 90*time.Second)
	defer cancel()

	fromSurface := true
	optimizeForSpeed := true
	res, err := chromedp.Call(ctx, page.CaptureScreenshot, page.CaptureScreenshotParams{
		Format:           format,
		Quality:          quality,
		FromSurface:      &fromSurface,
		OptimizeForSpeed: &optimizeForSpeed,
	})
	if err != nil {
		return nil, fmt.Errorf("Page.captureScreenshot failed: %w", err)
	}
	return res.Data, nil
}

// Audit runs window.__KINTAX_AUDIT__() on the currently seeked frame.
func (b *Browser) Audit() (*AuditResult, error) {
	ctx, cancel := context.WithTimeout(b.tabCtx, 15*time.Second)
	defer cancel()

	expr := `typeof window.__KINTAX_AUDIT__ === "function" ? window.__KINTAX_AUDIT__() : { sceneId: "", issues: [] }`
	res, err := chromedp.Run(ctx, chromedp.Evaluate[AuditResult](expr))
	if err != nil {
		return nil, fmt.Errorf("__KINTAX_AUDIT__ failed: %w", err)
	}
	return &res, nil
}

// InspectLayout runs window.__KINTAX_INSPECT__() on the currently seeked frame.
func (b *Browser) InspectLayout() (*LayoutInspectResult, error) {
	ctx, cancel := context.WithTimeout(b.tabCtx, 15*time.Second)
	defer cancel()

	expr := `typeof window.__KINTAX_INSPECT__ === "function" ? window.__KINTAX_INSPECT__() : null`
	var res *LayoutInspectResult
	resVal, err := chromedp.Run(ctx, chromedp.Evaluate[LayoutInspectResult](expr))
	if err != nil {
		return nil, fmt.Errorf("__KINTAX_INSPECT__ failed: %w", err)
	}
	res = &resVal
	return res, nil
}

// UnanchoredTarget describes a Pin or Callout whose targetId did not resolve in the live DOM.
type UnanchoredTarget struct {
	Component string `json:"component"`
	TargetID  string `json:"targetId"`
}

// QueryUnanchoredTargets checks the currently seeked scene DOM for Pin/Callout nodes
// that failed to resolve their targetId.
func (b *Browser) QueryUnanchoredTargets() ([]UnanchoredTarget, error) {
	ctx, cancel := context.WithTimeout(b.tabCtx, 10*time.Second)
	defer cancel()

	expr := `(() => {
		const out = [];
		const active = document.querySelector('[data-scene-role="sole"]:not([data-audit-ignore="true"])')
			|| document.querySelector('[data-scene-id]');
		if (!active) return out;
		active.querySelectorAll('[data-component="Pin"][data-pinned="false"]').forEach((el) => {
			out.push({ component: "Pin", targetId: el.getAttribute("data-target") || "" });
		});
		active.querySelectorAll('[data-component="Callout"][data-anchored="false"]').forEach((el) => {
			out.push({ component: "Callout", targetId: el.getAttribute("data-target") || "" });
		});
		return out;
	})()`
	res, err := chromedp.Run(ctx, chromedp.Evaluate[[]UnanchoredTarget](expr))
	if err != nil {
		return nil, fmt.Errorf("query unanchored targets: %w", err)
	}
	return res, nil
}

// SetAnnotate toggles the stage bounding-box & id/id:part annotation overlay.
func (b *Browser) SetAnnotate(enabled bool) error {
	ctx, cancel := context.WithTimeout(b.tabCtx, 10*time.Second)
	defer cancel()

	flagStr := "false"
	if enabled {
		flagStr = "true"
	}
	expr := fmt.Sprintf(`(() => { if (typeof window.__KINTAX_SET_ANNOTATE__ === "function") { window.__KINTAX_SET_ANNOTATE__(%s); return true; } return false; })()`, flagStr)
	if _, err := chromedp.Run(ctx, chromedp.Evaluate[bool](expr)); err != nil {
		return fmt.Errorf("__KINTAX_SET_ANNOTATE__ failed: %w", err)
	}
	return nil
}

