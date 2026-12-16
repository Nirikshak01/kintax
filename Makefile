.PHONY: all build test prepare-embed frontend-build clean

BINARY := kintax

all: build

frontend-build:
	@if [ ! -d dist ]; then npm run build; fi

prepare-embed: frontend-build
	@rm -rf internal/embed/webdist
	@mkdir -p internal/embed/webdist
	@cp -r dist/* internal/embed/webdist/
	@cp assets-manifest.json internal/embed/assets-manifest.json
	@cp SKILL.md internal/embed/SKILL.md

build: prepare-embed
	CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o $(BINARY) ./cmd/kintax

test: prepare-embed
	go test -v ./...

clean:
	rm -rf $(BINARY) internal/embed/webdist internal/embed/assets-manifest.json internal/embed/SKILL.md
