package render

// AudioCue mirrors AudioCue from packages/lang/types.ts.
type AudioCue struct {
	Time      float64 `json:"time"`
	SFX       string  `json:"sfx"`
	Volume    float64 `json:"volume,omitempty"`
	DuckGroup string  `json:"duckGroup,omitempty"`
	SceneID   string  `json:"sceneId,omitempty"`
	Source    string  `json:"source,omitempty"`
}

// ImageAssetRef mirrors ImageAssetRef from packages/lang/types.ts.
type ImageAssetRef struct {
	ID      string `json:"id"`
	Query   string `json:"query,omitempty"`
	Src     string `json:"src,omitempty"`
	SceneID string `json:"sceneId,omitempty"`
}

// CompilerDiagnostic mirrors CompilerDiagnostic from packages/lang/types.ts.
type CompilerDiagnostic struct {
	Severity string `json:"severity,omitempty"`
	Code     string `json:"code"`
	Message  string `json:"message"`
	Line     int    `json:"line,omitempty"`
	Column   int    `json:"column,omitempty"`
	NodeID   string `json:"nodeId,omitempty"`
}

// VideoClipRef mirrors VideoClipRef from packages/lang/types.ts.
type VideoClipRef struct {
	ID        string  `json:"id"`
	Src       string  `json:"src"`
	TrimStart float64 `json:"trimStart"`
	Muted     bool    `json:"muted"`
	Fit       string  `json:"fit"`
	Blur      float64 `json:"blur"`
	Dim       float64 `json:"dim"`
	Rounded   bool    `json:"rounded"`
	SceneID   string  `json:"sceneId"`
	StartTime float64 `json:"startTime"`
	Duration  float64 `json:"duration"`
}

// LoadOverrides mirrors KintaxLoadOverrides from packages/renderer/core/clock.tsx.
type LoadOverrides struct {
	Aspect string `json:"aspect,omitempty"`
	FPS    int    `json:"fps,omitempty"`
}

// StageMeta mirrors KintaxStageMeta from packages/renderer/core/clock.tsx.
type StageMeta struct {
	Duration    float64         `json:"duration"`
	FPS         int             `json:"fps"`
	Width       int             `json:"width"`
	Height      int             `json:"height"`
	AudioCues   []AudioCue      `json:"audioCues"`
	ImageAssets []ImageAssetRef `json:"imageAssets"`
	VideoClips  []VideoClipRef  `json:"videoClips"`
	BGM         string          `json:"bgm,omitempty"`
	BGMVolume   float64         `json:"bgmVolume"`
	SceneCount  int             `json:"sceneCount"`
	Unresolved  []string        `json:"unresolved"`
	Valid       bool            `json:"valid"`
}

// LoadResult mirrors KintaxLoadResult from packages/renderer/core/clock.tsx.
type LoadResult struct {
	StageMeta
	Aspect   string               `json:"aspect"`
	Theme    string               `json:"theme"`
	Warnings []CompilerDiagnostic `json:"warnings"`
	Errors   []CompilerDiagnostic `json:"errors"`
}

// AuditIssue mirrors AuditIssue from packages/renderer/core/audit.ts.
type AuditIssue struct {
	Type   string   `json:"type"`
	IDs    []string `json:"ids"`
	Detail string   `json:"detail"`
}

// AuditResult mirrors KintaxAuditResult from packages/renderer/core/audit.ts.
type AuditResult struct {
	SceneID string       `json:"sceneId"`
	Issues  []AuditIssue `json:"issues"`
}
