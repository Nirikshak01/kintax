package server

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strings"
	"sync"
	"time"

	embedassets "github.com/Nirikshak01/kintax/internal/embed"
)

const mediaPrefix = "/__kintax_media__/"

// Server is an ephemeral loopback HTTP server that serves the embedded Kintax
// web bundle with SPA fallback and a token-gated local media proxy supporting
// HTTP 206 Partial Content Range requests.
type Server struct {
	baseURL  string
	listener net.Listener
	httpSrv  *http.Server
	webFS    fs.FS

	mu            sync.RWMutex
	tokenToPath   map[string]string
	pathToToken   map[string]string
}

// Start launches the ephemeral HTTP server on 127.0.0.1:0.
func Start() (*Server, error) {
	webFS, err := embedassets.WebDistFS()
	if err != nil {
		return nil, fmt.Errorf("load embedded web dist: %w", err)
	}
	return StartWithFS(webFS)
}

// StartWithFS launches the ephemeral HTTP server using a custom fs.FS (useful for testing).
func StartWithFS(webFS fs.FS) (*Server, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return nil, fmt.Errorf("listen 127.0.0.1:0: %w", err)
	}

	s := &Server{
		baseURL:     "http://" + ln.Addr().String(),
		listener:    ln,
		webFS:       webFS,
		tokenToPath: make(map[string]string),
		pathToToken: make(map[string]string),
	}

	mux := http.NewServeMux()
	mux.HandleFunc(mediaPrefix, s.handleMedia)
	mux.HandleFunc("/", s.handleSPA)

	s.httpSrv = &http.Server{
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		if err := s.httpSrv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			// Server closed unexpectedly; nothing to log to stdout during MCP stdio mode.
		}
	}()

	return s, nil
}

// BaseURL returns the server's loopback base URL (e.g. "http://127.0.0.1:54321").
func (s *Server) BaseURL() string {
	return s.baseURL
}

// HeadlessURL returns the headless stage capture URL ("http://127.0.0.1:<port>/?headless=1").
func (s *Server) HeadlessURL() string {
	return s.baseURL + "/?headless=1"
}

// RegisterMedia registers a local file path and returns a token-gated URL on the
// local server that supports HTTP Range / 206 Partial Content requests.
func (s *Server) RegisterMedia(localPath string) (string, error) {
	absPath, err := filepath.Abs(localPath)
	if err != nil {
		return "", fmt.Errorf("resolve absolute path: %w", err)
	}

	info, err := os.Stat(absPath)
	if err != nil {
		return "", fmt.Errorf("stat media file %q: %w", absPath, err)
	}
	if info.IsDir() {
		return "", fmt.Errorf("media path %q is a directory", absPath)
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if existingToken, ok := s.pathToToken[absPath]; ok {
		return s.baseURL + mediaPrefix + existingToken, nil
	}

	token, err := randomToken(16)
	if err != nil {
		return "", fmt.Errorf("generate media token: %w", err)
	}

	// Preserve file extension so browsers/ffmpeg can infer MIME if needed.
	ext := strings.ToLower(filepath.Ext(absPath))
	if ext != "" && len(ext) <= 10 && !strings.ContainsAny(ext, "/\\") {
		token += ext
	}

	s.tokenToPath[token] = absPath
	s.pathToToken[absPath] = token

	return s.baseURL + mediaPrefix + token, nil
}

// Close gracefully shuts down the HTTP server.
func (s *Server) Close() error {
	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()
	return s.httpSrv.Shutdown(ctx)
}

func (s *Server) handleMedia(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	token := strings.TrimPrefix(r.URL.Path, mediaPrefix)
	if token == "" || strings.Contains(token, "/") || strings.Contains(token, "..") {
		http.NotFound(w, r)
		return
	}

	s.mu.RLock()
	localPath, ok := s.tokenToPath[token]
	s.mu.RUnlock()
	if !ok {
		http.NotFound(w, r)
		return
	}

	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Cache-Control", "no-store")
	http.ServeFile(w, r, localPath)
}

func (s *Server) handleSPA(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	cleanPath := strings.TrimPrefix(path.Clean("/"+r.URL.Path), "/")
	if cleanPath == "" {
		cleanPath = "index.html"
	}

	if info, err := fs.Stat(s.webFS, cleanPath); err == nil && !info.IsDir() {
		http.FileServer(http.FS(s.webFS)).ServeHTTP(w, r)
		return
	}

	// SPA fallback to index.html for /studio, /docs, etc.
	indexBytes, err := fs.ReadFile(s.webFS, "index.html")
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	if r.Method == http.MethodGet {
		_, _ = w.Write(indexBytes)
	}
}

func randomToken(nBytes int) (string, error) {
	b := make([]byte, nBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}
