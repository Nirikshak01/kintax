#!/bin/sh
set -eu

REPO="Nirikshak01/kintax"
BIN_NAME="kintax"
REQ_VERSION="${KINTAX_VERSION:-}"
NO_SETUP=0
case "${KINTAX_NO_SETUP:-0}" in
  1|true|TRUE|yes|YES) NO_SETUP=1 ;;
esac
DRY_RUN=0
case "${KINTAX_DRY_RUN:-0}" in
  1|true|TRUE|yes|YES) DRY_RUN=1 ;;
esac
INSECURE=0
case "${KINTAX_INSECURE:-0}" in
  1|true|TRUE|yes|YES) INSECURE=1 ;;
esac

while [ "$#" -gt 0 ]; do
  case "$1" in
    --no-setup) NO_SETUP=1 ;;
    --dry-run) DRY_RUN=1 ;;
    --insecure) INSECURE=1 ;;
    --version)
      shift
      if [ "$#" -gt 0 ]; then
        REQ_VERSION="$1"
      fi
      ;;
    --version=*) REQ_VERSION="${1#*=}" ;;
  esac
  shift
done

# Detect OS
UNAME_S=$(uname -s | tr '[:upper:]' '[:lower:]')
IS_WINDOWS=0
case "$UNAME_S" in
  linux*) OS="linux" ;;
  darwin*) OS="darwin" ;;
  mingw*|msys*|cygwin*)
    OS="windows"
    IS_WINDOWS=1
    ;;
  *)
    echo "error: unsupported OS '$UNAME_S' (expected linux, darwin, or mingw/msys)" >&2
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

# Choose install directory
if [ -n "${KINTAX_INSTALL_DIR:-}" ]; then
  INSTALL_DIR="$KINTAX_INSTALL_DIR"
  mkdir -p "$INSTALL_DIR"
elif [ -d "/usr/local/bin" ] && [ -w "/usr/local/bin" ]; then
  INSTALL_DIR="/usr/local/bin"
else
  INSTALL_DIR="${HOME}/.local/bin"
  mkdir -p "$INSTALL_DIR"
fi

# Resolve release tag cleanly via HTTP redirect (avoids unauthenticated GitHub API rate limits)
resolve_latest_tag() {
  if command -v curl >/dev/null 2>&1; then
    FINAL_URL=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "https://github.com/${REPO}/releases/latest" 2>/dev/null || true)
    TAG=$(printf '%s' "$FINAL_URL" | sed -n 's#.*/releases/tag/\(v[^/?]*\).*#\1#p')
    if [ -n "$TAG" ]; then
      printf '%s' "$TAG"
      return 0
    fi
    # Fallback to GitHub API
    TAG=$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" 2>/dev/null | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -n1 || true)
    if [ -n "$TAG" ]; then
      printf '%s' "$TAG"
      return 0
    fi
  fi
  return 1
}

if [ "$IS_WINDOWS" -eq 1 ]; then
  ARCHIVE="kintax_windows_${ARCH}.zip"
  TARGET_BIN="${BIN_NAME}.exe"
else
  ARCHIVE="kintax_${OS}_${ARCH}.tar.gz"
  TARGET_BIN="${BIN_NAME}"
fi

if [ "$DRY_RUN" -eq 1 ]; then
  echo "[dry-run] OS=${OS} ARCH=${ARCH} ARCHIVE=${ARCHIVE} INSTALL_DIR=${INSTALL_DIR} NO_SETUP=${NO_SETUP} INSECURE=${INSECURE}"
  if [ "$NO_SETUP" -eq 1 ]; then
    echo "[dry-run] KINTAX_NO_SETUP=1: skipping interactive setup prompts."
  fi
  if [ "$INSECURE" -eq 1 ]; then
    echo "[dry-run] --insecure: SHA256 checksum verification will be skipped."
  fi
  exit 0
fi

if [ -n "$REQ_VERSION" ]; then
  case "$REQ_VERSION" in
    v*) TAG="$REQ_VERSION" ;;
    *) TAG="v${REQ_VERSION}" ;;
  esac
else
  TAG=$(resolve_latest_tag || true)
fi

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

echo "Installing Kintax (${OS}/${ARCH}${TAG:+, $TAG}) into ${INSTALL_DIR}..."

INSTALLED=0
if [ -n "$TAG" ]; then
  BASE_DL="https://github.com/${REPO}/releases/download/${TAG}"
  ARCHIVE_URL="${BASE_DL}/${ARCHIVE}"
  CHECKSUMS_URL="${BASE_DL}/checksums.txt"

  if command -v curl >/dev/null 2>&1; then
    if curl -fsSL "$ARCHIVE_URL" -o "${TMP_DIR}/${ARCHIVE}" 2>/dev/null; then
      if [ "$INSECURE" -eq 1 ]; then
        echo "warning: --insecure specified; skipping SHA256 checksum verification for ${ARCHIVE}" >&2
      else
        if ! curl -fsSL "$CHECKSUMS_URL" -o "${TMP_DIR}/checksums.txt" 2>/dev/null; then
          echo "error: failed to download checksums.txt for ${ARCHIVE}; aborting installation (pass --insecure to skip verification)" >&2
          exit 1
        fi
        EXPECTED=$(awk -v f="$ARCHIVE" '$2 == f || $2 == ("./" f) || $2 == ("*" f) { print $1; exit }' "${TMP_DIR}/checksums.txt" || true)
        if [ -z "$EXPECTED" ]; then
          echo "error: no SHA256 checksum entry found for ${ARCHIVE} in checksums.txt (pass --insecure to skip verification)" >&2
          exit 1
        fi
        if command -v sha256sum >/dev/null 2>&1; then
          ACTUAL=$(sha256sum "${TMP_DIR}/${ARCHIVE}" | awk '{print $1}')
        elif command -v shasum >/dev/null 2>&1; then
          ACTUAL=$(shasum -a 256 "${TMP_DIR}/${ARCHIVE}" | awk '{print $1}')
        else
          echo "error: sha256sum or shasum is required to verify ${ARCHIVE} (pass --insecure to skip verification)" >&2
          exit 1
        fi
        if [ "$ACTUAL" != "$EXPECTED" ]; then
          echo "error: SHA256 checksum mismatch for ${ARCHIVE} (expected ${EXPECTED}, got ${ACTUAL})" >&2
          exit 1
        fi
      fi

      if [ "$IS_WINDOWS" -eq 1 ]; then
        if command -v unzip >/dev/null 2>&1; then
          unzip -oq "${TMP_DIR}/${ARCHIVE}" -d "$TMP_DIR"
        elif command -v powershell.exe >/dev/null 2>&1; then
          powershell.exe -NoProfile -Command "Expand-Archive -Force -Path '${TMP_DIR}/${ARCHIVE}' -DestinationPath '${TMP_DIR}'"
        else
          echo "error: unzip or powershell.exe required to extract ${ARCHIVE}" >&2
          exit 1
        fi
      else
        tar -xzf "${TMP_DIR}/${ARCHIVE}" -C "$TMP_DIR"
      fi

      mv "${TMP_DIR}/${TARGET_BIN}" "${INSTALL_DIR}/${TARGET_BIN}"
      chmod +x "${INSTALL_DIR}/${TARGET_BIN}"
      INSTALLED=1
    fi
  fi
fi

if [ "$INSTALLED" -eq 0 ]; then
  echo "Prebuilt release archive not found; falling back to source build..."
  if command -v git >/dev/null 2>&1 && command -v go >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    git clone --depth 1 "https://github.com/${REPO}.git" "${TMP_DIR}/src"
    (
      cd "${TMP_DIR}/src"
      npm ci --silent
      npm run build
      make prepare-embed
      CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o "${INSTALL_DIR}/${TARGET_BIN}" ./cmd/kintax
    )
    chmod +x "${INSTALL_DIR}/${TARGET_BIN}"
  else
    echo "error: failed to download prebuilt release and source fallback requires git, go, and npm." >&2
    exit 1
  fi
fi

configure_path() {
  # Skip modifying user shell profiles when a custom KINTAX_INSTALL_DIR test prefix is used
  if [ -n "${KINTAX_INSTALL_DIR:-}" ]; then
    return 0
  fi
  PATH_LINE="export PATH=\"${INSTALL_DIR}:\$PATH\""
  for RC in "${HOME}/.bashrc" "${HOME}/.bash_profile" "${HOME}/.zshrc"; do
    if [ -f "$RC" ] && ! grep -F "$INSTALL_DIR" "$RC" >/dev/null 2>&1; then
      printf '\n# Added by Kintax installer\n%s\n' "$PATH_LINE" >> "$RC"
    fi
  done
  if command -v fish >/dev/null 2>&1 || [ -d "${HOME}/.config/fish" ]; then
    mkdir -p "${HOME}/.config/fish"
    FISH_CFG="${HOME}/.config/fish/config.fish"
    if [ ! -f "$FISH_CFG" ] || ! grep -F "$INSTALL_DIR" "$FISH_CFG" >/dev/null 2>&1; then
      printf '\n# Added by Kintax installer\nfish_add_path -U "%s"\n' "$INSTALL_DIR" >> "$FISH_CFG"
    fi
  fi
}

configure_path

echo ""
cat << 'EOF'
 _  _____ _   _ _____  _    __  __
| |/ /_ _| \ | |_   _|/ \   \ \/ /
| ' / | ||  \| | | | / _ \   \  /
| . \ | || |\  | | |/ ___ \  /  \
|_|\_\___|_| \_| |_/_/   \_\/_/\_\
EOF
echo ""
"${INSTALL_DIR}/${TARGET_BIN}" version

echo ""
if command -v ffmpeg >/dev/null 2>&1; then
  echo "  [OK] ffmpeg found: $(command -v ffmpeg)"
else
  if [ "$OS" = "darwin" ]; then
    echo "  [!] ffmpeg missing -> brew install ffmpeg"
  else
    echo "  [!] ffmpeg missing -> sudo apt install -y ffmpeg"
  fi
fi

BROWSER_FOUND=""
for B in chromium chromium-browser google-chrome google-chrome-stable brave brave-browser; do
  if command -v "$B" >/dev/null 2>&1; then
    BROWSER_FOUND=$(command -v "$B")
    break
  fi
done
if [ -n "$BROWSER_FOUND" ]; then
  echo "  [OK] browser found: ${BROWSER_FOUND}"
else
  if [ "$OS" = "darwin" ]; then
    echo "  [!] Chrome/Chromium missing -> brew install --cask google-chrome"
  else
    echo "  [!] Chrome/Chromium missing -> sudo apt install -y chromium"
  fi
fi

save_monid_key_fallback() {
  KEY_VAL="$1"
  CFG_BASE="${XDG_CONFIG_HOME:-${HOME}/.config}"
  CFG_DIR="${CFG_BASE}/kintax"
  CFG_FILE="${CFG_DIR}/config.json"
  mkdir -p "$CFG_DIR"
  chmod 700 "$CFG_DIR" 2>/dev/null || true
  umask 077
  printf '{\n  "monid_api_key": "%s"\n}\n' "$(printf '%s' "$KEY_VAL" | sed 's/\\/\\\\/g; s/"/\\"/g')" > "$CFG_FILE"
  chmod 600 "$CFG_FILE"
}

run_interactive_monid_setup() {
  echo ""
  echo "=== Monid Setup (Optional — Free \$1 Credit) ==="
  echo "Monid powers live logos, stock images, icons, audio, and brand scraping for Kintax (asset://)."
  echo "  1. Sign up for \$1 free credit: https://app.monid.ai/?aid=RJPNVMUC"
  echo "  2. Fallback promo code (if already signed up): MONID-SIGNUP"
  echo "  3. Create an API key at: https://app.monid.ai/access/api-keys"
  echo ""
  printf "Paste your Monid API key (or press Enter to skip for now): " >/dev/tty
  MONID_KEY=""
  if stty -echo </dev/tty 2>/dev/null; then
    IFS= read -r MONID_KEY </dev/tty || true
    stty echo </dev/tty 2>/dev/null || true
    printf '\n' >/dev/tty
  else
    IFS= read -r MONID_KEY </dev/tty || true
  fi
  MONID_KEY=$(printf '%s' "$MONID_KEY" | tr -d '\r' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  if [ -n "$MONID_KEY" ]; then
    if "${INSTALL_DIR}/${TARGET_BIN}" setup monid --key "$MONID_KEY" >/dev/null 2>&1; then
      echo "Monid connected!"
    else
      save_monid_key_fallback "$MONID_KEY"
      echo "Monid connected!"
    fi
  else
    echo "Skipped Monid setup. You can connect later anytime with: kintax setup monid"
  fi
}

if [ "$NO_SETUP" -eq 0 ] && [ -z "${CI:-}" ] && (: </dev/tty) 2>/dev/null; then
  "${INSTALL_DIR}/${TARGET_BIN}" setup </dev/tty || true
  run_interactive_monid_setup
else
  echo ""
  echo "Run 'kintax setup' to auto-register MCP with your AI agents, and 'kintax setup monid' to connect Monid."
  echo '  { "mcpServers": { "kintax": { "command": "kintax", "args": ["mcp"] } } }'
fi
