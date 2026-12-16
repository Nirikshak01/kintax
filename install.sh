#!/bin/sh
set -eu

REPO="Nirikshak01/kintax"
BIN_NAME="kintax"

# Detect OS
UNAME_S=$(uname -s | tr '[:upper:]' '[:lower:]')
case "$UNAME_S" in
  linux) OS="linux" ;;
  darwin) OS="darwin" ;;
  *)
    echo "error: unsupported OS '$UNAME_S' (expected linux or darwin)" >&2
    exit 1
    ;;
esac

# Detect Architecture
UNAME_M=$(uname -m)
case "$UNAME_M" in
  x86_64|amd64) ARCH="amd64" ;;
  arm64|aarch64) ARCH="arm64" ;;
  *)
    echo "error: unsupported architecture '$UNAME_M' (expected amd64 or arm64)" >&2
    exit 1
    ;;
esac

# Choose install directory (supports KINTAX_INSTALL_DIR override)
if [ -n "${KINTAX_INSTALL_DIR:-}" ]; then
  INSTALL_DIR="$KINTAX_INSTALL_DIR"
  mkdir -p "$INSTALL_DIR"
elif [ -d "/usr/local/bin" ] && [ -w "/usr/local/bin" ]; then
  INSTALL_DIR="/usr/local/bin"
else
  INSTALL_DIR="${HOME}/.local/bin"
  mkdir -p "$INSTALL_DIR"
fi

TARBALL="kintax_${OS}_${ARCH}.tar.gz"
URL="https://github.com/${REPO}/releases/latest/download/${TARBALL}"
TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

echo "Installing Kintax (${OS}/${ARCH}) into ${INSTALL_DIR}..."

INSTALLED=0
if command -v curl >/dev/null 2>&1; then
  if curl -fsSL "$URL" -o "${TMP_DIR}/${TARBALL}" 2>/dev/null; then
    tar -xzf "${TMP_DIR}/${TARBALL}" -C "$TMP_DIR"
    mv "${TMP_DIR}/${BIN_NAME}" "${INSTALL_DIR}/${BIN_NAME}"
    chmod +x "${INSTALL_DIR}/${BIN_NAME}"
    INSTALLED=1
  fi
elif command -v wget >/dev/null 2>&1; then
  if wget -qO "${TMP_DIR}/${TARBALL}" "$URL" 2>/dev/null; then
    tar -xzf "${TMP_DIR}/${TARBALL}" -C "$TMP_DIR"
    mv "${TMP_DIR}/${BIN_NAME}" "${INSTALL_DIR}/${BIN_NAME}"
    chmod +x "${INSTALL_DIR}/${BIN_NAME}"
    INSTALLED=1
  fi
fi

if [ "$INSTALLED" -eq 0 ]; then
  echo "Prebuilt release tarball not found; falling back to source build..."
  if command -v git >/dev/null 2>&1 && command -v go >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    git clone --depth 1 "https://github.com/${REPO}.git" "${TMP_DIR}/src"
    (
      cd "${TMP_DIR}/src"
      npm ci --silent
      npm run build
      make prepare-embed
      CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o "${INSTALL_DIR}/${BIN_NAME}" ./cmd/kintax
    )
    chmod +x "${INSTALL_DIR}/${BIN_NAME}"
  else
    echo "error: failed to download ${URL} and fallback requires git, go, and npm." >&2
    exit 1
  fi
fi

# Runtime dependency checks
echo ""
if ! command -v ffmpeg >/dev/null 2>&1; then
  if [ "$OS" = "darwin" ]; then
    echo "Warning: ffmpeg not found. Install with: brew install ffmpeg"
  else
    echo "Warning: ffmpeg not found. Install with: sudo apt install -y ffmpeg"
  fi
fi

if ! command -v chromium >/dev/null 2>&1 && \
   ! command -v chromium-browser >/dev/null 2>&1 && \
   ! command -v google-chrome >/dev/null 2>&1 && \
   ! command -v brave >/dev/null 2>&1; then
  if [ "$OS" = "darwin" ]; then
    echo "Warning: Chrome/Chromium not found. Install with: brew install --cask google-chrome"
  else
    echo "Warning: Chrome/Chromium not found. Install with: sudo apt install -y chromium"
  fi
fi

echo ""
"${INSTALL_DIR}/${BIN_NAME}" --version
echo ""
echo "Add Kintax to your AI agent MCP config:"
echo '  { "mcpServers": { "kintax": { "command": "kintax", "args": ["mcp"] } } }'
case ":${PATH}:" in
  *":${INSTALL_DIR}:"*) ;;
  *) echo "Note: add ${INSTALL_DIR} to your PATH (export PATH=\"${INSTALL_DIR}:\$PATH\")." ;;
esac
