#!/bin/sh
set -eu

REPO="Nirikshak01/kintax"
INSTALL_DIR="${KINTAX_INSTALL_DIR:-$HOME/.local/bin}"
VERSION="${KINTAX_VERSION:-latest}"
NO_SETUP="${KINTAX_NO_SETUP:-0}"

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

add_path_block() {
  rc="$1"
  line="$2"
  mkdir -p "$(dirname "$rc")" 2>/dev/null || true
  [ -f "$rc" ] || touch "$rc" 2>/dev/null || return 0
  # Idempotent: never add a duplicate block for the same install dir.
  if grep -F "$INSTALL_DIR" "$rc" >/dev/null 2>&1; then
    return 0
  fi
  printf '\n# Added by kintax installer\n%s\n' "$line" >> "$rc"
}

configure_path() {
  path_line="export PATH=\"$INSTALL_DIR:\$PATH\""
  add_path_block "$HOME/.bashrc" "$path_line"
  if [ -f "$HOME/.bash_profile" ]; then
    add_path_block "$HOME/.bash_profile" "$path_line"
  fi
  add_path_block "$HOME/.zshrc" "$path_line"
  add_path_block "$HOME/.config/fish/config.fish" "fish_add_path -U \"$INSTALL_DIR\""
  # If fish is installed, make the path available in fish immediately as well.
  if command -v fish >/dev/null 2>&1; then
    fish -c "fish_add_path -U '$INSTALL_DIR'" >/dev/null 2>&1 || true
  fi
}

run_setup_if_tty() {
  if [ "$NO_SETUP" = "1" ]; then
    log "Skipping kintax setup (--no-setup / KINTAX_NO_SETUP=1)."
    return 0
  fi
  # Piped installs (curl | sh) do not own stdin; use the controlling terminal
  # when available and skip cleanly when there is no TTY.
  if [ -e /dev/tty ] && (: </dev/tty) 2>/dev/null; then
    log ""
    log "Running interactive setup (agents, TTS, Whisper, starter pack, doctor)..."
    "$INSTALL_DIR/kintax" setup </dev/tty || log "setup did not complete; run 'kintax setup' anytime."
  else
    log ""
    log "Non-TTY session detected - skipping interactive setup. Run 'kintax setup' anytime."
  fi
}

main() {
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --no-setup) NO_SETUP=1 ;;
      --version)
        shift
        [ "$#" -gt 0 ] || err "--version requires a value"
        VERSION="$1"
        ;;
      --version=*) VERSION="${1#--version=}" ;;
      --help|-h)
        log "Usage: install.sh [--no-setup] [--version vX.Y.Z]"
        exit 0
        ;;
      *) err "unknown option: $1" ;;
    esac
    shift
  done

  OS=$(detect_os)
  ARCH=$(detect_arch)

  if ! command -v curl >/dev/null 2>&1; then
    err "curl is required to download kintax"
  fi
  if ! command -v tar >/dev/null 2>&1; then
    err "tar is required to extract kintax"
  fi

  if command -v ffmpeg >/dev/null 2>&1; then
    log "ffmpeg: OK ($(command -v ffmpeg))"
  else
    log "ffmpeg: NOT FOUND - required to encode MP4 (install with: apt install ffmpeg / brew install ffmpeg)"
  fi

  if [ "$VERSION" = "latest" ]; then
    TAG=$(curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 "https://api.github.com/repos/$REPO/releases/latest" 2>/dev/null | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -n 1 || true)
    [ -n "$TAG" ] || TAG="v0.2.0"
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
  curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 "$BASE_URL/$ARCHIVE" -o "$TMP_DIR/$ARCHIVE" || err "failed to download $ARCHIVE from $BASE_URL"
  curl -fsSL --retry 3 --retry-delay 2 --connect-timeout 15 "$BASE_URL/checksums.txt" -o "$TMP_DIR/checksums.txt" || err "failed to download checksums.txt from $BASE_URL"

  log "Verifying sha256 checksum..."
  verify_sha256 "$TMP_DIR/$ARCHIVE" "$TMP_DIR/checksums.txt"

  tar -xzf "$TMP_DIR/$ARCHIVE" -C "$TMP_DIR"
  mkdir -p "$INSTALL_DIR"
  chmod +x "$TMP_DIR/kintax"
  mv "$TMP_DIR/kintax" "$INSTALL_DIR/kintax"

  configure_path

  printf '\n'
  printf ' _  _____ _   _ _____  _    __  __\n'
  printf '| |/ /_ _| \\ | |_   _|/ \\   \\ \\/ /\n'
  printf '| '\'' / | ||  \\| | | | / _ \\   \\  / \n'
  printf '| . \\ | || |\\  | | |/ ___ \\  /  \\ \n'
  printf '|_|\\_\\___|_| \\_| |_/_/   \\_\\/_/\\_\\\n\n'
  log "Installed kintax $TAG to $INSTALL_DIR/kintax"
  "$INSTALL_DIR/kintax" version || true
  log "PATH updated for bash, zsh, and fish (idempotent)."

  run_setup_if_tty

  log ""
  log "Ready. Try: kintax init video.oui --pull-starter && kintax render video.oui -o video.mp4"
}

main "$@"
