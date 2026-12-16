package render

// AudioCue mirrors AudioCue from packages/lang/types.ts.
type AudioCue struct {
	Time    float64 `json:"time"`
	SFX     string  `json:"sfx"`
	Volume  float64 `json:"volume,omitempty"`
	SceneID string  `json:"sceneId,omitempty"`
	Source  string  `json:"source,omitempty"`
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

// StageMeta mirrors KintaxStageMeta from packages/renderer/core/clock.tsx.
type StageMeta struct {
	Duration    float64         `json:"duration"`
	FPS         int             `json:"fps"`
	Width       int             `json:"width"`
	Height      int             `json:"height"`
	AudioCues   []AudioCue      `json:"audioCues"`
	ImageAssets []ImageAssetRef `json:"imageAssets"`
	SceneCount  int             `json:"sceneCount"`
}

// LoadResult mirrors KintaxLoadResult from packages/renderer/core/clock.tsx.
type LoadResult struct {
	StageMeta
	Aspect   string               `json:"aspect"`
	Theme    string               `json:"theme"`
	Warnings []CompilerDiagnostic `json:"warnings"`
	Errors   []CompilerDiagnostic `json:"errors"`
}
