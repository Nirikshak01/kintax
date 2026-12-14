package render

import (
	"compress/flate"
	"encoding/binary"
	"fmt"
	"io"
	"os"
	"path/filepath"
)

// DefaultCacheDir returns ~/.kintax/cache (or $KINTAX_CACHE_DIR).
func DefaultCacheDir() string {
	if env := os.Getenv("KINTAX_CACHE_DIR"); env != "" {
		return env
	}
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return filepath.Join(os.TempDir(), ".kintax", "cache")
	}
	return filepath.Join(home, ".kintax", "cache")
}

type sceneCacheWriter struct {
	tmpPath   string
	finalPath string
	file      *os.File
	zw        *flate.Writer
}

func openSceneCacheWriter(cacheDir, hash string, w, h, frameCount int) (*sceneCacheWriter, error) {
	dir := filepath.Join(cacheDir, "scenes")
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, err
	}
	finalPath := filepath.Join(dir, hash+".ugk")
	tmpFile, err := os.CreateTemp(dir, hash+".*.tmp")
	if err != nil {
		return nil, err
	}
	var hdr [16]byte
	copy(hdr[0:4], "KTX1")
	binary.LittleEndian.PutUint32(hdr[4:8], uint32(w))
	binary.LittleEndian.PutUint32(hdr[8:12], uint32(h))
	binary.LittleEndian.PutUint32(hdr[12:16], uint32(frameCount))
	if _, err := tmpFile.Write(hdr[:]); err != nil {
		tmpFile.Close()
		_ = os.Remove(tmpFile.Name())
		return nil, err
	}
	zw, err := flate.NewWriter(tmpFile, flate.BestSpeed)
	if err != nil {
		tmpFile.Close()
		_ = os.Remove(tmpFile.Name())
		return nil, err
	}
	return &sceneCacheWriter{
		tmpPath:   tmpFile.Name(),
		finalPath: finalPath,
		file:      tmpFile,
		zw:        zw,
	}, nil
}

func (w *sceneCacheWriter) WriteFrame(pix []byte) error {
	_, err := w.zw.Write(pix)
	return err
}

func (w *sceneCacheWriter) Commit() error {
	if err := w.zw.Close(); err != nil {
		_ = w.file.Close()
		_ = os.Remove(w.tmpPath)
		return err
	}
	if err := w.file.Close(); err != nil {
		_ = os.Remove(w.tmpPath)
		return err
	}
	return os.Rename(w.tmpPath, w.finalPath)
}

func (w *sceneCacheWriter) Abort() {
	if w.zw != nil {
		_ = w.zw.Close()
	}
	if w.file != nil {
		_ = w.file.Close()
	}
	_ = os.Remove(w.tmpPath)
}

type sceneCacheReader struct {
	file       *os.File
	zr         io.ReadCloser
	frameBytes int
	frameCount int
}

func openSceneCacheReader(cacheDir, hash string, expectW, expectH, expectFrames int) (*sceneCacheReader, error) {
	path := filepath.Join(cacheDir, "scenes", hash+".ugk")
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	var hdr [16]byte
	if _, err := io.ReadFull(f, hdr[:]); err != nil {
		f.Close()
		return nil, err
	}
	if string(hdr[0:4]) != "KTX1" {
		f.Close()
		return nil, fmt.Errorf("invalid cache magic")
	}
	w := int(binary.LittleEndian.Uint32(hdr[4:8]))
	h := int(binary.LittleEndian.Uint32(hdr[8:12]))
	fc := int(binary.LittleEndian.Uint32(hdr[12:16]))
	if w != expectW || h != expectH || fc != expectFrames {
		f.Close()
		return nil, fmt.Errorf("cache dimension/frame mismatch")
	}
	zr := flate.NewReader(f)
	return &sceneCacheReader{
		file:       f,
		zr:         zr,
		frameBytes: w * h * 4,
		frameCount: fc,
	}, nil
}

func (r *sceneCacheReader) ReadFrame(buf []byte) error {
	if len(buf) != r.frameBytes {
		return fmt.Errorf("buffer size mismatch")
	}
	_, err := io.ReadFull(r.zr, buf)
	return err
}

func (r *sceneCacheReader) Close() {
	if r.zr != nil {
		_ = r.zr.Close()
	}
	if r.file != nil {
		_ = r.file.Close()
	}
}
