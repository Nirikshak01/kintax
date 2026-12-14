package render

import (
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"

	"github.com/Nirikshak01/kintax/internal/assets"
	"github.com/Nirikshak01/kintax/internal/audio"
	"github.com/Nirikshak01/kintax/internal/config"
	"github.com/Nirikshak01/kintax/internal/openui"
)

// PrepareAudioAndCredits synthesizes TTS/SFX/BGM into a 48kHz stereo WAV file (when any audio exists)
// and collects asset credits for CREDITS.txt. It returns (wavPath, credits, cleanupFunc, error).
func PrepareAudioAndCredits(plan *VideoPlan, cfg *config.Config, cacheDir string) (string, []assets.AssetCredit, func(), error) {
	if plan == nil {
		return "", nil, func() {}, nil
	}
	if cacheDir == "" {
		cacheDir = DefaultCacheDir()
	}

	var credits []assets.AssetCredit
	var voiceClips []audio.VoiceClip
	var videoAudioClips []audio.VoiceClip
	var sfxEvents []audio.SFXEvent

	var bgmSamples [][2]float64
	if plan.Music != nil {
		if path, meta, cr, err := assets.ResolveManifestBGM(plan.Music.Track, cacheDir, plan.Offline); err == nil && path != "" {
			if pcm, dErr := audio.DecodeAudioToPCM(path); dErr == nil && len(pcm) > 0 {
				bgmSamples = pcm
				if meta != nil && meta.BPM != nil && *meta.BPM > 0 {
					plan.Music.BPM = float64(*meta.BPM)
				}
				if cr != nil {
					credits = append(credits, *cr)
				}
			}
		}
		if len(bgmSamples) == 0 {
			if plan.Music.BPM <= 0 {
				plan.Music.BPM = defaultSynthBPM(plan.Music.Track)
			}
			credits = append(credits, assets.AssetCredit{
				Kind:        "bgm",
				Name:        plan.Music.Track,
				License:     "MIT (KINTAX procedural synth audio)",
				Attribution: "Synthesized offline by KINTAX",
			})
		}
	}

	effectiveCfg := cfg
	if plan.Offline && effectiveCfg != nil {
		cp := *effectiveCfg
		if cp.TTSProvider == "edge-tts" || cp.TTSProvider == "edge" || cp.TTSProvider == "elevenlabs" || cp.TTSProvider == "openai" || cp.TTSProvider == "openai-compat" {
			cp.TTSProvider = "none"
		}
		effectiveCfg = &cp
	}

	// Process voices & recalculate auto scene durations if TTS produced actual audio.
	cursor := 0.0
	for sIdx := range plan.Scenes {
		sc := &plan.Scenes[sIdx]
		sc.StartSec = cursor

		voiceCursor := 0.15
		maxVoiceEnd := 0.0
		var actualCues []CaptionWord

		for _, vp := range sc.Voices {
			ttsRes, err := audio.SynthesizeTTS(vp.Text, vp.Voice, vp.Speed, effectiveCfg, cacheDir)
			if err != nil && effectiveCfg != nil && effectiveCfg.StrictTTS {
				return "", credits, func() {}, fmt.Errorf("scene %s voice: %w", sc.ID, err)
			}
			if err == nil && ttsRes != nil && len(ttsRes.Samples) > 0 {
				startAbs := sc.StartSec + voiceCursor
				endAbs := startAbs + ttsRes.DurationSec
				voiceClips = append(voiceClips, audio.VoiceClip{
					StartSec: startAbs,
					EndSec:   endAbs,
					Volume:   vp.Volume,
					Samples:  ttsRes.Samples,
				})
				credits = append(credits, assets.AssetCredit{
					Kind:        "voice",
					Name:        fmt.Sprintf("TTS (%s): %.32s", ttsRes.Provider, vp.Text),
					License:     "Generated via " + ttsRes.Provider,
					Attribution: ttsRes.Provider,
				})
				if len(ttsRes.Words) > 0 {
					for _, w := range ttsRes.Words {
						actualCues = append(actualCues, CaptionWord{
							Word:     w.Word,
							StartSec: voiceCursor + w.StartSec,
							EndSec:   voiceCursor + w.EndSec,
						})
					}
				} else {
					// Optionally transcribe if provider != estimated
					if cfg != nil && cfg.TranscribeProvider != "" && cfg.TranscribeProvider != "estimated" {
						// Use temporary WAV for transcription if requested
						tmpVoice := filepath.Join(os.TempDir(), fmt.Sprintf("kintax-voice-%s-%d.wav", plan.ProgramHash, sIdx))
						if wErr := audio.WriteWAV(tmpVoice, ttsRes.Samples); wErr == nil {
							if words, tErr := audio.TranscribeWords(tmpVoice, cfg); tErr == nil && len(words) > 0 {
								for _, w := range words {
									actualCues = append(actualCues, CaptionWord{
										Word:     w.Word,
										StartSec: voiceCursor + w.StartSec,
										EndSec:   voiceCursor + w.EndSec,
									})
								}
							}
							_ = os.Remove(tmpVoice)
						}
					}
				}
				pause := vp.Pause
				if pause < 0 {
					pause = 0.25
				}
				voiceCursor += ttsRes.DurationSec + pause
				if voiceCursor > maxVoiceEnd {
					maxVoiceEnd = voiceCursor
				}
			}
		}

		if len(actualCues) > 0 {
			sc.CaptionCues = actualCues
		}
		if maxVoiceEnd > sc.DurationSec {
			sc.DurationSec = maxVoiceEnd + 0.35
		}

		// Explicit Sfx components (try manifest CC0 packs/direct first, fall back to offline DSP/synth)
		for _, sx := range sc.Sfx {
			ev, cr := resolveSFXEvent(sx.Sound, sc.StartSec+math.Max(0, sx.At), sx.Volume, cacheDir, plan.Offline, false)
			sfxEvents = append(sfxEvents, ev)
			credits = append(credits, cr)
		}

		// Auto-triggered SFX from Cursor clicks & typing components
		autoSFX := collectAutoComponentSFX(sc)
		for _, rawEv := range autoSFX {
			ev, cr := resolveSFXEvent(rawEv.Sound, rawEv.StartSec, rawEv.Volume, cacheDir, plan.Offline, true)
			sfxEvents = append(sfxEvents, ev)
			credits = append(credits, cr)
		}

		// Collect visual asset credits (Icon, Emoji, Image, VideoClip) + VideoClip audio streams
		credits = append(credits, collectVisualCredits(sc.Visuals)...)
		videoAudioClips = append(videoAudioClips, collectVideoClipAudio(sc)...)

		cursor += sc.DurationSec
	}

	plan.TotalDuration = cursor
	plan.TotalFrames = int(math.Ceil(plan.TotalDuration * float64(plan.FPS)))
	if plan.TotalFrames < 1 {
		plan.TotalFrames = 1
	}

	hasAnyAudio := plan.Music != nil || len(voiceClips) > 0 || len(sfxEvents) > 0 || len(videoAudioClips) > 0
	if !hasAnyAudio {
		return "", credits, func() {}, nil
	}

	req := audio.MixRequest{
		TotalDurationSec: plan.TotalDuration,
		Voices:           voiceClips,
		VideoAudio:       videoAudioClips,
		SFX:              sfxEvents,
	}
	if plan.Music != nil {
		req.HasBgm = true
		req.BgmTrack = plan.Music.Track
		req.BgmSamples = bgmSamples
		req.BgmVolume = plan.Music.Volume
		req.BgmFadeIn = plan.Music.FadeIn
		req.BgmFadeOut = plan.Music.FadeOut
	}

	mixed := audio.MixToBuffer(req)
	tmpFile, err := os.CreateTemp("", "kintax-mix-*.wav")
	if err != nil {
		return "", credits, func() {}, err
	}
	wavPath := tmpFile.Name()
	_ = tmpFile.Close()

	if err := audio.WriteWAV(wavPath, mixed); err != nil {
		_ = os.Remove(wavPath)
		return "", credits, func() {}, err
	}

	cleanup := func() {
		_ = os.Remove(wavPath)
	}
	return wavPath, credits, cleanup, nil
}

func collectAutoComponentSFX(sc *ScenePlan) []audio.SFXEvent {
	var events []audio.SFXEvent
	var walk func([]*openui.ComponentValue)
	walk = func(comps []*openui.ComponentValue) {
		for _, c := range comps {
			if c == nil {
				continue
			}
			switch c.Type {
			case "Cursor":
				clicks := parseClickTimes(c.Props["clickAt"])
				for _, ct := range clicks {
					if ct >= 0 && ct < sc.DurationSec {
						events = append(events, audio.SFXEvent{
							Sound:    "click",
							StartSec: sc.StartSec + ct,
							Volume:   0.65,
						})
					}
				}
			case "TypewriterText":
				text := strProp(c.Props, "text", "")
				cps := numProp(c.Props, "cps", 24)
				if cps <= 0 {
					cps = 24
				}
				delay := numProp(c.Props, "delay", 0.0)
				n := len([]rune(text))
				typeDur := math.Min(sc.DurationSec-delay, float64(n)/cps)
				// Trigger rhythmic keystroke clicks every ~90ms during active typing
				for kt := 0.0; kt < typeDur; kt += 0.095 {
					events = append(events, audio.SFXEvent{
						Sound:    "key-soft",
						StartSec: sc.StartSec + delay + kt,
						Volume:   0.28,
					})
				}
			case "TerminalWindow":
				rawCmds, _ := c.Props["commands"].([]any)
				delay := numProp(c.Props, "delay", 0.0)
				tCur := delay + 0.25
				for _, raw := range rawCmds {
					line := openui.ToString(raw)
					if strings.HasPrefix(line, "> ") || strings.HasPrefix(line, "  ") {
						tCur += 0.22
						continue
					}
					typeDur := math.Max(0.35, float64(len([]rune(line)))/28.0)
					for kt := 0.0; kt < typeDur && tCur+kt < sc.DurationSec; kt += 0.09 {
						events = append(events, audio.SFXEvent{
							Sound:    "key-mech",
							StartSec: sc.StartSec + tCur + kt,
							Volume:   0.32,
						})
					}
					tCur += typeDur + 0.18
				}
			}
			if rawCh, ok := c.Props["children"].([]any); ok {
				var sub []*openui.ComponentValue
				for _, rc := range rawCh {
					if ch, ok := rc.(*openui.ComponentValue); ok {
						sub = append(sub, ch)
					}
				}
				walk(sub)
			}
		}
	}
	walk(sc.Visuals)
	return events
}

func collectVisualCredits(comps []*openui.ComponentValue) []assets.AssetCredit {
	var out []assets.AssetCredit
	for _, c := range comps {
		if c == nil {
			continue
		}
		switch c.Type {
		case "Icon":
			name := strProp(c.Props, "name", "")
			if name != "" {
				out = append(out, assets.IconCredit(name))
			}
		case "Emoji":
			ch := strProp(c.Props, "char", "")
			if ch != "" {
				out = append(out, assets.EmojiCredit(ch))
			}
		case "Image":
			src := strProp(c.Props, "src", "")
			if src != "" {
				lic := "Local asset"
				if strings.HasPrefix(src, "http") {
					lic = "External URL (verify source license)"
				}
				out = append(out, assets.AssetCredit{
					Kind:      "image",
					Name:      src,
					SourceURL: src,
					License:   lic,
				})
			}
		}
		if rawCh, ok := c.Props["children"].([]any); ok {
			var sub []*openui.ComponentValue
			for _, rc := range rawCh {
				if ch, ok := rc.(*openui.ComponentValue); ok {
					sub = append(sub, ch)
				}
			}
			out = append(out, collectVisualCredits(sub)...)
		}
	}
	return out
}

func resolveSFXEvent(sound string, startSec, volume float64, cacheDir string, offline, auto bool) (audio.SFXEvent, assets.AssetCredit) {
	ev := audio.SFXEvent{
		Sound:    sound,
		StartSec: startSec,
		Volume:   volume,
	}
	if path, cr, err := assets.ResolveManifestSFX(sound, cacheDir, offline); err == nil && path != "" {
		if pcm, dErr := audio.DecodeAudioToPCM(path); dErr == nil && len(pcm) > 0 {
			ev.Samples = pcm
			if cr != nil {
				if auto {
					cp := *cr
					cp.Name += " (auto-triggered)"
					return ev, cp
				}
				return ev, *cr
			}
		}
	}
	name := audio.ResolveSFXName(sound)
	if auto {
		name += " (auto-triggered)"
	}
	return ev, assets.AssetCredit{
		Kind:        "sfx",
		Name:        name,
		License:     "MIT (KINTAX procedural synth SFX)",
		Attribution: "Synthesized offline by KINTAX",
	}
}

func defaultSynthBPM(track string) float64 {
	switch strings.ToLower(strings.TrimSpace(track)) {
	case "ambient-drift":
		return 80
	case "focus-beat":
		return 110
	case "minimal-arp":
		return 124
	default:
		return 120
	}
}

func collectVideoClipAudio(sc *ScenePlan) []audio.VoiceClip {
	var out []audio.VoiceClip
	var walk func([]*openui.ComponentValue)
	walk = func(comps []*openui.ComponentValue) {
		for _, c := range comps {
			if c == nil {
				continue
			}
			if c.Type == "VideoClip" {
				src := strProp(c.Props, "src", "")
				vol := numProp(c.Props, "volume", 1.0)
				if _, hasVol := c.Props["volume"]; !hasVol {
					vol = 1.0
				}
				if src != "" && vol > 0 {
					trimStart := numProp(c.Props, "trimStart", 0.0)
					trimEnd := numProp(c.Props, "trimEnd", 0.0)
					speed := numProp(c.Props, "speed", 1.0)
					startOffset := numProp(c.Props, "startSec", 0.0)
					if trimEnd <= trimStart {
						trimEnd = trimStart + math.Max(0.5, sc.DurationSec-startOffset)*speed
					}
					if pcm, err := ExtractVideoClipAudioPCM(src, trimStart, trimEnd, speed); err == nil && len(pcm) > 0 {
						maxSamples := int(math.Max(0.5, sc.DurationSec-startOffset) * audio.SampleRate)
						if maxSamples < len(pcm) {
							pcm = pcm[:maxSamples]
						}
						out = append(out, audio.VoiceClip{
							StartSec: sc.StartSec + startOffset,
							EndSec:   sc.StartSec + startOffset + float64(len(pcm))/audio.SampleRate,
							Volume:   vol,
							Samples:  pcm,
						})
					}
				}
			}
			for _, key := range []string{"children", "cards", "target", "left", "right"} {
				switch sub := c.Props[key].(type) {
				case *openui.ComponentValue:
					walk([]*openui.ComponentValue{sub})
				case []any:
					var nested []*openui.ComponentValue
					for _, el := range sub {
						if ch, ok := el.(*openui.ComponentValue); ok {
							nested = append(nested, ch)
						}
					}
					walk(nested)
				}
			}
		}
	}
	walk(sc.Visuals)
	return out
}

// ExportSRT writes timed scene/caption cues to a standard SubRip (.srt) file.
func ExportSRT(plan *VideoPlan, outPath string) error {
	if plan == nil {
		return fmt.Errorf("nil plan")
	}
	var sb strings.Builder
	idx := 1
	for _, sc := range plan.Scenes {
		if len(sc.CaptionCues) == 0 {
			continue
		}
		const groupSize = 6
		for i := 0; i < len(sc.CaptionCues); i += groupSize {
			end := i + groupSize
			if end > len(sc.CaptionCues) {
				end = len(sc.CaptionCues)
			}
			startSec := sc.StartSec + sc.CaptionCues[i].StartSec
			endSec := sc.StartSec + sc.CaptionCues[end-1].EndSec
			if endSec <= startSec {
				endSec = startSec + 0.5
			}
			words := make([]string, 0, end-i)
			for _, c := range sc.CaptionCues[i:end] {
				words = append(words, c.Word)
			}
			sb.WriteString(fmt.Sprintf("%d\n%s --> %s\n%s\n\n", idx, formatSRTTime(startSec), formatSRTTime(endSec), strings.Join(words, " ")))
			idx++
		}
	}
	return os.WriteFile(outPath, []byte(sb.String()), 0644)
}

func formatSRTTime(sec float64) string {
	if sec < 0 {
		sec = 0
	}
	msTotal := int(math.Round(sec * 1000))
	h := msTotal / 3600000
	msTotal %= 3600000
	m := msTotal / 60000
	msTotal %= 60000
	s := msTotal / 1000
	ms := msTotal % 1000
	return fmt.Sprintf("%02d:%02d:%02d,%03d", h, m, s, ms)
}
