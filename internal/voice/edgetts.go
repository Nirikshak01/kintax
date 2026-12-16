package voice

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/gorilla/websocket"
)

const (
	edgeTrustedClientToken  = "6A5AA1D4EAFF4E9FB37E23D68491D6F4"
	edgeWSSBase             = "wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1"
	edgeChromiumFullVersion = "143.0.3650.75"
	edgeChromiumMajor       = "143"
	edgeSecMSGECVersion     = "1-" + edgeChromiumFullVersion
	edgeWinEpochSec         = 11644473600.0
	edgeTicksPerSecond      = 10_000_000.0
)

func synthesizeEdgeTTSNative(text, voiceName string) ([]byte, []WordTimestamp, error) {
	if strings.TrimSpace(voiceName) == "" {
		voiceName = DefaultVoice
	}

	audioBytes, words, resp, err := dialAndStreamEdgeTTS(text, voiceName, 0)
	if err != nil && resp != nil && resp.StatusCode == http.StatusForbidden {
		if serverDate := resp.Header.Get("Date"); serverDate != "" {
			if t, parseErr := time.ParseInLocation(time.RFC1123, serverDate, time.UTC); parseErr == nil {
				skew := float64(t.UnixNano())/1e9 - float64(time.Now().UTC().UnixNano())/1e9
				audioBytes, words, _, err = dialAndStreamEdgeTTS(text, voiceName, skew)
			}
		}
	}
	return audioBytes, words, err
}

func dialAndStreamEdgeTTS(text, voiceName string, clockSkewSec float64) ([]byte, []WordTimestamp, *http.Response, error) {
	secMSGEC := generateSecMSGEC(clockSkewSec)
	connID := randomHex16()
	reqURL := fmt.Sprintf(
		"%s?TrustedClientToken=%s&Sec-MS-GEC=%s&Sec-MS-GEC-Version=%s&ConnectionId=%s",
		edgeWSSBase, edgeTrustedClientToken, secMSGEC, edgeSecMSGECVersion, connID,
	)

	headers := http.Header{
		"Pragma":          {"no-cache"},
		"Cache-Control":   {"no-cache"},
		"Origin":          {"chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold"},
		"User-Agent":      {fmt.Sprintf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/%s.0.0.0 Safari/537.36 Edg/%s.0.0.0", edgeChromiumMajor, edgeChromiumMajor)},
		"Accept-Encoding": {"gzip, deflate, br"},
		"Accept-Language": {"en-US,en;q=0.9"},
	}

	dialer := &websocket.Dialer{
		Proxy:             http.ProxyFromEnvironment,
		HandshakeTimeout:  15 * time.Second,
		EnableCompression: true,
	}

	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()

	conn, resp, err := dialer.DialContext(ctx, reqURL, headers)
	if err != nil {
		if resp != nil {
			return nil, nil, resp, fmt.Errorf("%w (http %d)", err, resp.StatusCode)
		}
		return nil, nil, nil, err
	}
	defer conn.Close()

	_ = conn.SetReadDeadline(time.Now().Add(25 * time.Second))

	ts := time.Now().UTC().Format("Mon Jan 02 2006 15:04:05 GMT+0000 (Coordinated Universal Time)")
	configMsg := fmt.Sprintf(
		"X-Timestamp:%s\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n"+
			`{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"false","wordBoundaryEnabled":"true"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}`+"\r\n",
		ts,
	)
	if err := conn.WriteMessage(websocket.TextMessage, []byte(configMsg)); err != nil {
		return nil, nil, nil, err
	}

	escapedText := html.EscapeString(stripControlChars(text))
	ssml := fmt.Sprintf(
		"<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'>"+
			"<voice name='%s'><prosody pitch='+0Hz' rate='+0%%' volume='+0%%'>%s</prosody></voice></speak>",
		html.EscapeString(voiceName), escapedText,
	)
	ssmlMsg := fmt.Sprintf(
		"X-RequestId:%s\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:%sZ\r\nPath:ssml\r\n\r\n%s",
		randomHex16(), ts, ssml,
	)
	if err := conn.WriteMessage(websocket.TextMessage, []byte(ssmlMsg)); err != nil {
		return nil, nil, nil, err
	}

	var audioBuf bytes.Buffer
	var words []WordTimestamp

	for {
		msgType, data, err := conn.ReadMessage()
		if err != nil {
			return nil, nil, nil, err
		}
		switch msgType {
		case websocket.TextMessage:
			headersMap, body := parseEdgeTextFrame(data)
			switch headersMap["Path"] {
			case "audio.metadata":
				words = append(words, parseWordBoundaries(body)...)
			case "turn.end":
				if audioBuf.Len() == 0 {
					return nil, nil, nil, errors.New("edge-tts returned no audio bytes")
				}
				return audioBuf.Bytes(), words, nil, nil
			}
		case websocket.BinaryMessage:
			if len(data) < 2 {
				continue
			}
			hdrLen := int(binary.BigEndian.Uint16(data[:2]))
			if 2+hdrLen <= len(data) {
				audioBuf.Write(data[2+hdrLen:])
			}
		}
	}
}

func generateSecMSGEC(clockSkewSec float64) string {
	ticks := float64(time.Now().UTC().UnixNano())/1e9 + clockSkewSec + edgeWinEpochSec
	ticks -= math.Mod(ticks, 300.0)
	ticks *= edgeTicksPerSecond
	strToHash := fmt.Sprintf("%.0f%s", ticks, edgeTrustedClientToken)
	sum := sha256.Sum256([]byte(strToHash))
	return strings.ToUpper(hex.EncodeToString(sum[:]))
}

func parseEdgeTextFrame(data []byte) (map[string]string, []byte) {
	headers := make(map[string]string)
	idx := bytes.Index(data, []byte("\r\n\r\n"))
	if idx < 0 {
		return headers, nil
	}
	for _, line := range bytes.Split(data[:idx], []byte("\r\n")) {
		if k, v, ok := strings.Cut(string(line), ":"); ok {
			headers[strings.TrimSpace(k)] = strings.TrimSpace(v)
		}
	}
	return headers, data[idx+4:]
}

func parseWordBoundaries(body []byte) []WordTimestamp {
	var payload struct {
		Metadata []struct {
			Type string `json:"Type"`
			Data struct {
				Offset   float64 `json:"Offset"`
				Duration float64 `json:"Duration"`
				Text     struct {
					Text string `json:"Text"`
				} `json:"text"`
			} `json:"Data"`
		} `json:"Metadata"`
	}
	if err := json.Unmarshal(body, &payload); err != nil {
		return nil
	}
	var out []WordTimestamp
	for _, item := range payload.Metadata {
		if item.Type != "WordBoundary" {
			continue
		}
		word := strings.TrimSpace(item.Data.Text.Text)
		if word == "" {
			continue
		}
		start := item.Data.Offset / edgeTicksPerSecond
		end := (item.Data.Offset + item.Data.Duration) / edgeTicksPerSecond
		out = append(out, WordTimestamp{
			Word:  word,
			Start: math.Round(start*1000) / 1000,
			End:   math.Round(end*1000) / 1000,
		})
	}
	return out
}

func randomHex16() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func stripControlChars(s string) string {
	var b strings.Builder
	for _, r := range s {
		if (r >= 0 && r <= 8) || (r >= 11 && r <= 12) || (r >= 14 && r <= 31) {
			b.WriteByte(' ')
		} else {
			b.WriteRune(r)
		}
	}
	return b.String()
}
