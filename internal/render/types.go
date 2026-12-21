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
	TrimEnd   float64 `json:"trimEnd,omitempty"`
	Speed     float64 `json:"speed,omitempty"`
	Volume    float64 `json:"volume,omitempty"`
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

// SceneMetaSummary mirrors SceneMetaSummary from packages/renderer/core/clock.tsx.
type SceneMetaSummary struct {
	ID                 string  `json:"id"`
	Index              int     `json:"index"`
	StartTime          float64 `json:"startTime"`
	EndTime            float64 `json:"endTime"`
	Duration           float64 `json:"duration"`
	Transition         string  `json:"transition"`
	TransitionDuration float64 `json:"transitionDuration"`
	HasCaptions        bool    `json:"hasCaptions"`
	SpecHash           string  `json:"specHash,omitempty"`
}

// StageMeta mirrors KintaxStageMeta from packages/renderer/core/clock.tsx.
type StageMeta struct {
	Duration    float64            `json:"duration"`
	FPS         int                `json:"fps"`
	Width       int                `json:"width"`
	Height      int                `json:"height"`
	AudioCues   []AudioCue         `json:"audioCues"`
	ImageAssets []ImageAssetRef    `json:"imageAssets"`
	VideoClips  []VideoClipRef     `json:"videoClips"`
	BGM         string             `json:"bgm,omitempty"`
	BGMVolume   float64            `json:"bgmVolume"`
	SceneCount  int                `json:"sceneCount"`
	Scenes      []SceneMetaSummary `json:"scenes,omitempty"`
	Unresolved  []string           `json:"unresolved"`
	Valid       bool               `json:"valid"`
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

// InspectStage mirrors KintaxInspectStage from packages/renderer/core/inspect.ts.
type InspectStage struct {
	Width  int    `json:"width"`
	Height int    `json:"height"`
	Aspect string `json:"aspect"`
}

// InspectSubTarget mirrors KintaxInspectSubTarget from packages/renderer/core/inspect.ts.
type InspectSubTarget struct {
	ID     string  `json:"id"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Width  float64 `json:"width"`
	Height float64 `json:"height"`
}

// InspectTiming mirrors KintaxInspectTiming from packages/renderer/core/inspect.ts.
type InspectTiming struct {
	EnterStart float64 `json:"enterStart"`
	EnterEnd   float64 `json:"enterEnd"`
}

// InspectElement mirrors KintaxInspectElement from packages/renderer/core/inspect.ts.
type InspectElement struct {
	ID             string             `json:"id"`
	Component      string             `json:"component"`
	X              float64            `json:"x"`
	Y              float64            `json:"y"`
	Width          float64            `json:"width"`
	Height         float64            `json:"height"`
	ZIndex         int                `json:"zIndex"`
	Opacity        float64            `json:"opacity"`
	FontFamily     string             `json:"fontFamily"`
	FontSize       float64            `json:"fontSize"`
	FontPx         float64            `json:"fontPx"`
	LineHeight     float64            `json:"lineHeight"`
	TextOverflow   bool               `json:"textOverflow"`
	ClippedByStage bool               `json:"clippedByStage"`
	InSafeArea     bool               `json:"inSafeArea"`
	InCaptionZone  bool               `json:"inCaptionZone"`
	SubTargets     []InspectSubTarget `json:"subTargets,omitempty"`
	Timing         *InspectTiming     `json:"timing,omitempty"`
}

// InspectCursor mirrors KintaxInspectCursor from packages/renderer/core/inspect.ts.
type InspectCursor struct {
	X         float64 `json:"x"`
	Y         float64 `json:"y"`
	TargetID  string  `json:"targetId"`
	TargetHit bool    `json:"targetHit"`
	Clicking  bool    `json:"clicking"`
}

// InspectCollision mirrors KintaxInspectCollision from packages/renderer/core/inspect.ts.
type InspectCollision struct {
	A           string  `json:"a"`
	B           string  `json:"b"`
	OverlapPx   float64 `json:"overlapPx"`
	OverlapArea float64 `json:"overlapArea"`
}

// LayoutInspectResult mirrors KintaxInspectResult from packages/renderer/core/inspect.ts.
type LayoutInspectResult struct {
	Time           float64            `json:"time"`
	Frame          int                `json:"frame"`
	SceneID        string             `json:"sceneId"`
	SceneLocalTime float64            `json:"sceneLocalTime"`
	Stage          InspectStage       `json:"stage"`
	Elements       []InspectElement   `json:"elements"`
	Cursor         *InspectCursor     `json:"cursor"`
	Collisions     []InspectCollision `json:"collisions"`
	Issues         []AuditIssue       `json:"issues"`
}
