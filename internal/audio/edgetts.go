package audio

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
	"github.com/lew2sss/edge-tts-go-gec-v2/edge_tts"
)

const defaultEdgeVoice = "en-US-AndrewMultilingualNeural"

var (
	edgeTTSMu     sync.Mutex
	lastEdgeTTSAt time.Time
)

// synthEdgeTTS synthesizes speech using Microsoft Edge Neural TTS (Sec-MS-GEC v2)
// with serialized pacing and 3-attempt exponential backoff retries, capturing native WordBoundary timestamps.
func synthEdgeTTS(text, voice string, speed float64, wavPath, metaPath string) (*TTSResult, error) {
	return synthEdgeTTSFromURL("", text, voice, speed, wavPath, metaPath)
}

func synthEdgeTTSFromURL(wssURL, text, voice string, speed float64, wavPath, metaPath string) (*TTSResult, error) {
	if strings.TrimSpace(voice) == "" {
		voice = defaultEdgeVoice
	}
	if wssURL == "" {
		edgeTTSMu.Lock()
		defer edgeTTSMu.Unlock()
		if since := time.Since(lastEdgeTTSAt); since < 350*time.Millisecond {
			time.Sleep(350*time.Millisecond - since)
		}
		defer func() {
			lastEdgeTTSAt = time.Now()
		}()
	}

	backoffs := []time.Duration{500 * time.Millisecond, 1500 * time.Millisecond, 3000 * time.Millisecond}
	maxAttempts := 3
	if wssURL != "" {
		maxAttempts = 1
	}

	var lastErr error
	for attempt := 0; attempt < maxAttempts; attempt++ {
		if attempt > 0 {
			time.Sleep(backoffs[attempt-1])
		}
		res, err := synthEdgeTTSAttempt(wssURL, text, voice, speed, wavPath, metaPath)
		if err == nil {
			return res, nil
		}
		lastErr = err
	}
	return nil, lastErr
}

func synthEdgeTTSAttempt(wssURL, text, voice string, speed float64, wavPath, metaPath string) (*TTSResult, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	conn, err := dialEdgeTTS(ctx, wssURL)
	if err != nil {
		return nil, err
	}
	defer conn.Close()

	connID := strings.ReplaceAll(uuid.New().String(), "-", "")
	ts := time.Now().UTC().Format("Mon Jan 02 2006 15:04:05 GMT+0000 (Coordinated Universal Time)")

	cfgMsg := fmt.Sprintf(
		"X-Timestamp:%s\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n"+
			`{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"true"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}`+"\r\n",
		ts,
	)
	if err := conn.WriteMessage(websocket.TextMessage, []byte(cfgMsg)); err != nil {
		return nil, fmt.Errorf("edge-tts write speech.config: %w", err)
	}

	ssml := buildEdgeSSML(text, voice, speed)
	ssmlMsg := fmt.Sprintf(
		"X-RequestId:%s\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:%sZ\r\nPath:ssml\r\n\r\n%s",
		connID, ts, ssml,
	)
	if err := conn.WriteMessage(websocket.TextMessage, []byte(ssmlMsg)); err != nil {
		return nil, fmt.Errorf("edge-tts write ssml: %w", err)
	}

	var audioBuf bytes.Buffer
	var words []WordTimestamp

	for {
		msgType, data, err := conn.ReadMessage()
		if err != nil {
			return nil, fmt.Errorf("edge-tts read: %w", err)
		}
		switch msgType {
		case websocket.TextMessage:
			headers, body, perr := parseEdgePacketHeaders(data)
			if perr != nil {
				continue
			}
			switch headers["Path"] {
			case "audio.metadata":
				words = append(words, parseEdgeWordBoundaries(body)...)
			case "turn.end":
				goto done
			}
		case websocket.BinaryMessage:
			if len(data) < 2 {
				continue
			}
			hdrLen := int(binary.BigEndian.Uint16(data[:2]))
			if 2+hdrLen < len(data) {
				audioBuf.Write(data[2+hdrLen:])
			}
		}
	}

done:
	if audioBuf.Len() == 0 {
		return nil, errors.New("edge-tts returned empty audio")
	}

	samples, err := DecodeBytesToPCM(audioBuf.Bytes(), "mp3")
	if err != nil {
		return nil, fmt.Errorf("edge-tts decode: %w", err)
	}
	if err := WriteWAV(wavPath, samples); err != nil {
		return nil, err
	}
	if len(words) > 0 && metaPath != "" {
		if mb, err := json.Marshal(words); err == nil {
			_ = os.WriteFile(metaPath, mb, 0644)
		}
	}

	return &TTSResult{
		Samples:     samples,
		DurationSec: float64(len(samples)) / SampleRate,
		Words:       words,
		Provider:    "edge-tts",
	}, nil
}

func dialEdgeTTS(ctx context.Context, overrideURL string) (*websocket.Conn, error) {
	dialer := &websocket.Dialer{
		Proxy:             http.ProxyFromEnvironment,
		HandshakeTimeout:  20 * time.Second,
		EnableCompression: true,
	}
	baseHeader := http.Header{}
	for k, v := range edge_tts.WSS_HEADERS {
		baseHeader.Set(k, v)
	}

	dial := func() (*websocket.Conn, *http.Response, error) {
		h := baseHeader.Clone()
		u := overrideURL
		if u == "" {
			var b [16]byte
			_, _ = rand.Read(b[:])
			h.Set("Cookie", "muid="+strings.ToUpper(hex.EncodeToString(b[:]))+";")
			cid := strings.ReplaceAll(uuid.New().String(), "-", "")
			u = fmt.Sprintf("%s&Sec-MS-GEC=%s&Sec-MS-GEC-Version=%s&ConnectionId=%s",
				edge_tts.WSS_URL, edge_tts.GenerateSecMSGec(), edge_tts.SEC_MS_GEC_VERSION, cid)
		}
		return dialer.DialContext(ctx, u, h)
	}

	conn, resp, err := dial()
	if err != nil && overrideURL == "" && resp != nil && resp.StatusCode == http.StatusForbidden {
		skewErr := edge_tts.HandleClientResponseError(resp)
		if resp.Body != nil {
			_ = resp.Body.Close()
		}
		if skewErr == nil {
			conn, resp, err = dial()
		}
	}
	if err != nil {
		if resp != nil && resp.Body != nil {
			_ = resp.Body.Close()
		}
		return nil, fmt.Errorf("edge-tts connect: %w", err)
	}
	return conn, nil
}

func buildEdgeSSML(text, voice string, speed float64) string {
	var esc bytes.Buffer
	_ = xml.EscapeText(&esc, []byte(text))
	if speed <= 0 {
		speed = 1.0
	}
	ratePct := int((speed - 1.0) * 100.0)
	if ratePct > 100 {
		ratePct = 100
	}
	if ratePct < -50 {
		ratePct = -50
	}
	rateStr := fmt.Sprintf("%+d%%", ratePct)

	return fmt.Sprintf(
		"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>"+
			"<voice name='%s'><prosody pitch='+0Hz' rate='%s' volume='+0%%'>%s</prosody></voice></speak>",
		voice, rateStr, esc.String(),
	)
}

func parseEdgePacketHeaders(data []byte) (map[string]string, []byte, error) {
	idx := bytes.Index(data, []byte("\r\n\r\n"))
	if idx < 0 {
		return nil, nil, errors.New("missing header delimiter")
	}
	headers := make(map[string]string)
	for _, line := range bytes.Split(data[:idx], []byte("\r\n")) {
		parts := bytes.SplitN(line, []byte(":"), 2)
		if len(parts) == 2 {
			headers[string(bytes.TrimSpace(parts[0]))] = string(bytes.TrimSpace(parts[1]))
		}
	}
	return headers, data[idx+4:], nil
}

func parseEdgeWordBoundaries(body []byte) []WordTimestamp {
	var msg struct {
		Metadata []struct {
			Type string `json:"Type"`
			Data struct {
				Offset   int64 `json:"Offset"`
				Duration int64 `json:"Duration"`
				Text     struct {
					Text         string `json:"Text"`
					BoundaryType string `json:"BoundaryType"`
				} `json:"text"`
			} `json:"Data"`
		} `json:"Metadata"`
	}
	if err := json.Unmarshal(body, &msg); err != nil {
		return nil
	}
	var out []WordTimestamp
	for _, m := range msg.Metadata {
		if m.Type != "WordBoundary" {
			continue
		}
		word := strings.TrimSpace(m.Data.Text.Text)
		if word == "" {
			continue
		}
		startSec := float64(m.Data.Offset) / 1e7
		durSec := float64(m.Data.Duration) / 1e7
		if durSec < 0.04 {
			durSec = 0.04
		}
		out = append(out, WordTimestamp{
			Word:     word,
			StartSec: startSec,
			EndSec:   startSec + durSec,
		})
	}
	return out
}
