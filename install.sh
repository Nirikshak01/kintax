#!/bin/sh
set -eu

REPO="Nirikshak01/kintax"
INSTALL_DIR="${KINTAX_INSTALL_DIR:-$HOME/.local/bin}"
VERSION="${KINTAX_VERSION:-latest}"

log() {
  printf '%s\n' "$*"
}

err() {
  printf 'error: %s\n' "$*" >&2
  exit 1
}

detect_os() {
  os=$(uname -s | tr '[:upper:]' '[:lower:]')
  case "$os" in
    linux) printf 'linux' ;;
    darwin) printf 'darwin' ;;
    *) err "unsupported OS: $os (supported: linux, darwin)" ;;
  esac
}

detect_arch() {
  arch=$(uname -m)
  case "$arch" in
    x86_64|amd64) printf 'amd64' ;;
    aarch64|arm64) printf 'arm64' ;;
    *) err "unsupported architecture: $arch (supported: amd64, arm64)" ;;
  esac
}

verify_sha256() {
  file="$1"
  sums="$2"
  fname=$(basename "$file")
  expected=$(grep "  ${fname}$" "$sums" | awk '{print $1}' | head -n 1 || true)
  [ -n "$expected" ] || expected=$(grep " ${fname}$" "$sums" | awk '{print $1}' | head -n 1 || true)
  [ -n "$expected" ] || err "checksum not found for $fname in checksums.txt"

  if command -v sha256sum >/dev/null 2>&1; then
    actual=$(sha256sum "$file" | awk '{print $1}')
  elif command -v shasum >/dev/null 2>&1; then
    actual=$(shasum -a 256 "$file" | awk '{print $1}')
  else
    err "neither sha256sum nor shasum found to verify download"
  fi

  if [ "$actual" != "$expected" ]; then
    err "sha256 mismatch for $fname (expected $expected, got $actual)"
  fi
}

add_to_path_file() {
  rc="$1"
  line="$2"
  [ -f "$rc" ] || touch "$rc" 2>/dev/null || return 0
  if ! grep -F "$INSTALL_DIR" "$rc" >/dev/null 2>&1; then
    printf '\n# Added by kintax installer\n%s\n' "$line" >> "$rc"
  fi
}

configure_path() {
  case ":$PATH:" in
    *":$INSTALL_DIR:"*) ;;
    *)
      if [ -f "$HOME/.bashrc" ] || [ "${SHELL:-}" = "/bin/bash" ] || [ "${SHELL:-}" = "/usr/bin/bash" ]; then
        add_to_path_file "$HOME/.bashrc" "export PATH=\"$INSTALL_DIR:\$PATH\""
      fi
      if [ -f "$HOME/.bash_profile" ]; then
        add_to_path_file "$HOME/.bash_profile" "export PATH=\"$INSTALL_DIR:\$PATH\""
      fi
      if [ -f "$HOME/.zshrc" ] || [ "${SHELL:-}" = "/bin/zsh" ] || [ "${SHELL:-}" = "/usr/bin/zsh" ]; then
        add_to_path_file "$HOME/.zshrc" "export PATH=\"$INSTALL_DIR:\$PATH\""
      fi
      if command -v fish >/dev/null 2>&1 || [ -d "$HOME/.config/fish" ]; then
        mkdir -p "$HOME/.config/fish" 2>/dev/null || true
        add_to_path_file "$HOME/.config/fish/config.fish" "fish_add_path $INSTALL_DIR"
      fi
      ;;
  esac
}

main() {
  OS=$(detect_os)
  ARCH=$(detect_arch)

  if [ "$VERSION" = "latest" ]; then
    TAG=$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1)
    [ -n "$TAG" ] || TAG="v0.0.2"
  else
    case "$VERSION" in
      v*) TAG="$VERSION" ;;
      *) TAG="v$VERSION" ;;
    esac
  fi

  ARCHIVE="kintax_${TAG}_${OS}_${ARCH}.tar.gz"
  BASE_URL="${KINTAX_RELEASE_BASE_URL:-https://github.com/$REPO/releases/download/$TAG}"

  TMP_DIR=$(mktemp -d)
  trap 'rm -rf "$TMP_DIR"' EXIT

  log "Downloading kintax $TAG ($OS/$ARCH)..."
  curl -fsSL "$BASE_URL/$ARCHIVE" -o "$TMP_DIR/$ARCHIVE"
  curl -fsSL "$BASE_URL/checksums.txt" -o "$TMP_DIR/checksums.txt"

  log "Verifying sha256 checksum..."
  verify_sha256 "$TMP_DIR/$ARCHIVE" "$TMP_DIR/checksums.txt"

  tar -xzf "$TMP_DIR/$ARCHIVE" -C "$TMP_DIR"
  mkdir -p "$INSTALL_DIR"
  chmod +x "$TMP_DIR/kintax"
  mv "$TMP_DIR/kintax" "$INSTALL_DIR/kintax"

  configure_path

  printf '\n'
  printf ' _  _____ _   _ _____  _    __  __\n'
  printf '| |/ /_ _| \ | |_   _|/ \   \ \/ /\n'
  printf '| '\'' / | ||  \| | | | / _ \   \  / \n'
  printf '| . \ | || |\  | | |/ ___ \  /  \ \n'
  printf '|_|\\_\\___|_| \_| |_/_/   \_\/_/\_\\\n\n'
  log "Installed kintax $TAG to $INSTALL_DIR/kintax"

  if command -v ffmpeg >/dev/null 2>&1; then
    log "ffmpeg: OK ($(command -v ffmpeg))"
  else
    log "ffmpeg: NOT FOUND — install ffmpeg to encode MP4 videos (e.g. apt install ffmpeg / brew install ffmpeg)"
  fi

  log ""
  log "Next steps:"
  log "  export PATH=\"$INSTALL_DIR:\$PATH\""
  log "  kintax init && kintax doctor"
  log "  kintax render video.oui -o video.mp4"
}

main "$@"
