package render

import (
	"bytes"
	"fmt"
	"image"
	"image/color"
	"image/jpeg"
	"math"

	xdraw "golang.org/x/image/draw"
)

// ContactFrame holds one captured frame and its timestamp for the QA contact sheet.
type ContactFrame struct {
	Index int
	Time  float64
	JPEG  []byte
}

// ComposeContactSheet builds a labeled 4x2 (or Nx2) contact sheet JPEG entirely in RAM
// with zero temporary image files on disk.
func ComposeContactSheet(frames []ContactFrame) ([]byte, error) {
	if len(frames) == 0 {
		return nil, fmt.Errorf("no frames provided for contact sheet")
	}

	decoded := make([]image.Image, 0, len(frames))
	for _, f := range frames {
		img, err := jpeg.Decode(bytes.NewReader(f.JPEG))
		if err != nil {
			return nil, fmt.Errorf("decode contact frame %d: %w", f.Index, err)
		}
		decoded = append(decoded, img)
	}

	srcBounds := decoded[0].Bounds()
	srcW := srcBounds.Dx()
	srcH := srcBounds.Dy()
	if srcW <= 0 || srcH <= 0 {
		return nil, fmt.Errorf("invalid source frame dimensions %dx%d", srcW, srcH)
	}

	const maxCellEdge = 460
	var cellW, cellH int
	if srcW >= srcH {
		cellW = maxCellEdge
		cellH = int(math.Round(float64(maxCellEdge) * float64(srcH) / float64(srcW)))
	} else {
		cellH = maxCellEdge
		cellW = int(math.Round(float64(maxCellEdge) * float64(srcW) / float64(srcH)))
	}
	if cellW < 120 {
		cellW = 120
	}
	if cellH < 120 {
		cellH = 120
	}

	cols := 4
	if len(frames) < cols {
		cols = len(frames)
	}
	rows := int(math.Ceil(float64(len(frames)) / float64(cols)))

	const pad = 16
	const labelH = 26

	sheetW := pad + cols*(cellW+pad)
	sheetH := pad + rows*(cellH+labelH+pad)

	canvas := image.NewRGBA(image.Rect(0, 0, sheetW, sheetH))
	bgColor := color.RGBA{R: 15, G: 16, B: 20, A: 255}
	cellBg := color.RGBA{R: 26, G: 28, B: 35, A: 255}
	borderColor := color.RGBA{R: 54, G: 58, B: 70, A: 255}
	textColor := color.RGBA{R: 242, G: 244, B: 248, A: 255}
	accentColor := color.RGBA{R: 217, G: 119, B: 87, A: 255}

	fillRect(canvas, canvas.Bounds(), bgColor)

	for i, img := range decoded {
		col := i % cols
		row := i / cols
		x0 := pad + col*(cellW+pad)
		y0 := pad + row*(cellH+labelH+pad)

		// Cell outer border
		outerRect := image.Rect(x0-1, y0-1, x0+cellW+1, y0+cellH+labelH+1)
		fillRect(canvas, outerRect, borderColor)

		// Image area
		dstRect := image.Rect(x0, y0, x0+cellW, y0+cellH)
		xdraw.BiLinear.Scale(canvas, dstRect, img, img.Bounds(), xdraw.Over, nil)

		// Label bar under image
		labelRect := image.Rect(x0, y0+cellH, x0+cellW, y0+cellH+labelH)
		fillRect(canvas, labelRect, cellBg)

		// Draw "F1" in accent, " t=0.4s" in crisp off-white
		tag := fmt.Sprintf("F%d", frames[i].Index+1)
		timeText := fmt.Sprintf(" t=%.2fs", frames[i].Time)
		tagW := drawBitmapText(canvas, x0+8, y0+cellH+6, 2, tag, accentColor)
		drawBitmapText(canvas, x0+8+tagW, y0+cellH+6, 2, timeText, textColor)
	}

	var out bytes.Buffer
	if err := jpeg.Encode(&out, canvas, &jpeg.Options{Quality: 90}); err != nil {
		return nil, fmt.Errorf("encode contact sheet jpeg: %w", err)
	}
	return out.Bytes(), nil
}

func fillRect(dst *image.RGBA, r image.Rectangle, c color.RGBA) {
	b := r.Intersect(dst.Bounds())
	for y := b.Min.Y; y < b.Max.Y; y++ {
		for x := b.Min.X; x < b.Max.X; x++ {
			dst.SetRGBA(x, y, c)
		}
	}
}

// 5x7 ASCII bitmap glyphs for crisp dependency-free contact sheet labels.
var font5x7 = map[rune][7]uint8{
	' ': {0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00},
	'F': {0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10},
	't': {0x08, 0x08, 0x1E, 0x08, 0x08, 0x09, 0x06},
	's': {0x00, 0x00, 0x0E, 0x10, 0x0C, 0x02, 0x1C},
	'=': {0x00, 0x00, 0x1F, 0x00, 0x1F, 0x00, 0x00},
	'.': {0x00, 0x00, 0x00, 0x00, 0x00, 0x0C, 0x0C},
	'-': {0x00, 0x00, 0x00, 0x1F, 0x00, 0x00, 0x00},
	':': {0x00, 0x0C, 0x0C, 0x00, 0x0C, 0x0C, 0x00},
	'0': {0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E},
	'1': {0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E},
	'2': {0x0E, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1F},
	'3': {0x1F, 0x02, 0x04, 0x06, 0x01, 0x11, 0x0E},
	'4': {0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02},
	'5': {0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E},
	'6': {0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E},
	'7': {0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08},
	'8': {0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E},
	'9': {0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C},
}

func drawBitmapText(dst *image.RGBA, x, y, scale int, text string, c color.RGBA) int {
	cursorX := x
	for _, r := range text {
		glyph, ok := font5x7[r]
		if !ok {
			glyph = font5x7[' ']
		}
		for row := 0; row < 7; row++ {
			bits := glyph[row]
			for col := 0; col < 5; col++ {
				if (bits>>(4-col))&1 == 1 {
					fillRect(dst, image.Rect(
						cursorX+col*scale,
						y+row*scale,
						cursorX+(col+1)*scale,
						y+(row+1)*scale,
					), c)
				}
			}
		}
		cursorX += 6 * scale
	}
	return cursorX - x
}
