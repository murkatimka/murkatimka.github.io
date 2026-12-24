#!/bin/sh
set -eu

# ==============================================================================
# Instruments Installer — bspm & Hykl for macOS
# https://murkatimka.github.io/
# ==============================================================================

BSPM_REPO="https://github.com/murkatimka/bspm.git"
HYKL_REPO="https://github.com/murkatimka/hykl.git"
SKHD_BREW_PKG="koekeishiya/formulae/skhd"
SKHD_GIT_URL="https://github.com/asmvik/skhd.git"

# Обеспечиваем видимость Homebrew / ручных бинарников в минимальном PATH
for _p in /opt/homebrew/bin /usr/local/bin "$HOME/.local/bin"; do
  if [ -d "$_p" ]; then
    case ":$PATH:" in
    *":$_p:"*) ;;
    *) PATH="$_p:$PATH" ;;
    esac
  fi
done
export PATH

# Цвета только при интерактивном выводе
if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
  C_BOLD="$(printf '\033[1m')"
  C_BLUE="$(printf '\033[34m')"
  C_GREEN="$(printf '\033[32m')"
  C_YELLOW="$(printf '\033[33m')"
  C_RED="$(printf '\033[31m')"
  C_DIM="$(printf '\033[2m')"
  C_RESET="$(printf '\033[0m')"
else
  C_BOLD="" C_BLUE="" C_GREEN="" C_YELLOW="" C_RED="" C_DIM="" C_RESET=""
fi

say() { printf '\n%s==>%s %s%s%s\n' "$C_BLUE" "$C_RESET" "$C_BOLD" "$1" "$C_RESET"; }
ok() { printf '%s[ok]%s %s\n' "$C_GREEN" "$C_RESET" "$1"; }
info() { printf '%s    %s%s\n' "$C_DIM" "$1" "$C_RESET"; }
warn() { printf '%s[!]%s %s\n' "$C_YELLOW" "$C_RESET" "$1" >&2; }
err() {
  printf '%s[error]%s %s\n' "$C_RED" "$C_RESET" "$1" >&2
  exit 1
}

usage() {
  cat <<'EOF'
Instruments Installer (bspm & Hykl for macOS)

Usage:
  install.sh [target] [options]

Targets:
  all             Install both bspm and Hykl
  bspm            Install bspm (+ optional skhd)
  hykl            Install Hykl (/Applications/Hykl.app)
  (omit target)   Interactive [Y/n] wizard

Options:
  -y, --yes       Non-interactive mode (accept safe defaults)
  --with-skhd     Install skhd automatically if missing (for bspm)
  --no-skhd       Skip skhd installation
  --skip-tests    Skip 'make test' when building bspm
  --bin-dir DIR   Install bspm binaries into DIR
  -h, --help      Show this help message
EOF
}

# ------------------------------------------------------------------------------
# Разбор аргументов
# ------------------------------------------------------------------------------
TARGET=""
ASSUME_YES=0
SKHD_MODE="ask" # ask | yes | no
SKIP_TESTS=0
CUSTOM_BIN_DIR=""

while [ $# -gt 0 ]; do
  case "$1" in
  all | bspm | hykl)
    [ -z "$TARGET" ] || err "Multiple targets specified: '$TARGET' and '$1'."
    TARGET="$1"
    ;;
  -y | --yes)
    ASSUME_YES=1
    ;;
  --with-skhd)
    SKHD_MODE="yes"
    ;;
  --no-skhd)
    SKHD_MODE="no"
    ;;
  --skip-tests)
    SKIP_TESTS=1
    ;;
  --bin-dir)
    shift
    [ $# -gt 0 ] || err "--bin-dir requires a directory path."
    CUSTOM_BIN_DIR="$1"
    ;;
  --bin-dir=*)
    CUSTOM_BIN_DIR="${1#--bin-dir=}"
    ;;
  -h | --help)
    usage
    exit 0
    ;;
  *)
    err "Unknown argument: '$1'. Run with --help for usage."
    ;;
  esac
  shift
done

# ------------------------------------------------------------------------------
# Интерактивный ввод через /dev/tty (работает при curl ... | sh)
# ------------------------------------------------------------------------------
can_prompt() {
  [ "$ASSUME_YES" -eq 0 ] && (: </dev/tty) 2>/dev/null
}

ask_yn() {
  _q="$1"
  _def="${2:-Y}"

  if ! can_prompt; then
    [ "$_def" = "Y" ] && return 0 || return 1
  fi

  if [ "$_def" = "Y" ]; then
    _hint="Y/n"
  else
    _hint="y/N"
  fi

  while :; do
    printf '%s?%s %s [%s]: ' "$C_BLUE" "$C_RESET" "$_q" "$_hint"
    if ! IFS= read -r _ans </dev/tty; then
      printf '\n'
      [ "$_def" = "Y" ] && return 0 || return 1
    fi
    case "$_ans" in
    "")
      [ "$_def" = "Y" ] && return 0 || return 1
      ;;
    [Yy] | [Yy][Ee][Ss])
      return 0
      ;;
    [Nn] | [Nn][Oo])
      return 1
      ;;
    *)
      printf 'Please answer y or n.\n'
      ;;
    esac
  done
}

# ------------------------------------------------------------------------------
# Проверки окружения
# ------------------------------------------------------------------------------
check_env() {
  [ "$(uname -s)" = "Darwin" ] || err "This installer supports macOS only."

  if ! xcode-select -p >/dev/null 2>&1; then
    printf '\n' >&2
    warn "Xcode Command Line Tools are not installed."
    printf 'Run the following command, finish installation, then re-run this script:\n' >&2
    printf '  xcode-select --install\n' >&2
    exit 1
  fi

  for _tool in git clang make; do
    if ! command -v "$_tool" >/dev/null 2>&1; then
      err "Required tool '$_tool' not found. Install Xcode CLT: xcode-select --install"
    fi
  done
}

macos_major_version() {
  _ver="$(sw_vers -productVersion 2>/dev/null || printf '0')"
  printf '%s' "${_ver%%.*}"
}

choose_bin_dir() {
  if [ -n "$CUSTOM_BIN_DIR" ]; then
    mkdir -p "$CUSTOM_BIN_DIR"
    printf '%s' "$CUSTOM_BIN_DIR"
    return
  fi

  if [ -d /usr/local/bin ] && [ -w /usr/local/bin ]; then
    printf '/usr/local/bin'
  else
    mkdir -p "$HOME/.local/bin"
    printf '%s/.local/bin' "$HOME"
  fi
}

find_built_bin() {
  _root="$1"
  _name="$2"
  for _cand in "$_root/$_name" "$_root/build/$_name" "$_root/bin/$_name"; do
    if [ -f "$_cand" ] && [ -x "$_cand" ]; then
      printf '%s' "$_cand"
      return 0
    fi
  done
  return 1
}

ensure_path_hint() {
  _dir="$1"
  case ":$PATH:" in
  *":$_dir:"*) return 0 ;;
  esac

  _shell_name="$(basename "${SHELL:-/bin/zsh}")"
  case "$_shell_name" in
  zsh) _rc="$HOME/.zshrc" ;;
  bash) _rc="$HOME/.bash_profile" ;;
  *) _rc="$HOME/.profile" ;;
  esac

  _line="export PATH=\"$_dir:\$PATH\""

  warn "$_dir is not currently in your PATH."
  if [ -f "$_rc" ] && grep -Fq "$_dir" "$_rc" 2>/dev/null; then
    info "Already referenced in $_rc — restart your terminal or run: source $_rc"
    return 0
  fi

  if ask_yn "Add $_dir to PATH in $_rc?" "Y"; then
    printf '\n# Added by Instruments installer\n%s\n' "$_line" >>"$_rc"
    ok "Updated $_rc (run 'source $_rc' or open a new terminal)."
  else
    info "Add manually to $_rc:"
    info "  $_line"
  fi
}

# ------------------------------------------------------------------------------
# Установка bspm (+ умная обработка skhd)
# ------------------------------------------------------------------------------
INSTALLED_BSPM=0
INSTALLED_HYKL=0
BSPM_BIN_DIR=""
SKHD_STATE="none" # existing | installed_brew | installed_src | skipped

install_bspm() {
  say "Installing bspm..."
  BSPM_BIN_DIR="$(choose_bin_dir)"
  info "Target binary directory: $BSPM_BIN_DIR"

  git clone --depth 1 "$BSPM_REPO" "$TMP_DIR/bspm"
  if [ "$SKIP_TESTS" -eq 1 ]; then
    (cd "$TMP_DIR/bspm" && make)
  else
    (cd "$TMP_DIR/bspm" && make && make test)
  fi

  _bspm_bin="$(find_built_bin "$TMP_DIR/bspm" bspm)" || err "Built binary 'bspm' not found after make."
  _bspc_bin="$(find_built_bin "$TMP_DIR/bspm" bspc)" || err "Built binary 'bspc' not found after make."

  install -m 755 "$_bspm_bin" "$BSPM_BIN_DIR/bspm"
  install -m 755 "$_bspc_bin" "$BSPM_BIN_DIR/bspc"
  ok "Installed bspm and bspc to $BSPM_BIN_DIR"

  if _bar_bin="$(find_built_bin "$TMP_DIR/bspm" bspm-bar)"; then
    install -m 755 "$_bar_bin" "$BSPM_BIN_DIR/bspm-bar"
    ok "Installed optional bspm-bar to $BSPM_BIN_DIR"
  fi

  # Конфиг и локальная копия примеров (skhdrc.example + launchd шаблоны)
  mkdir -p "$HOME/.config/bspm"
  if [ -d "$TMP_DIR/bspm/examples" ]; then
    mkdir -p "$HOME/.config/bspm/examples"
    cp -R "$TMP_DIR/bspm/examples/." "$HOME/.config/bspm/examples/"
    ok "Saved examples and launchd templates to ~/.config/bspm/examples/"
  fi

  if [ ! -f "$HOME/.config/bspm/bspmrc" ]; then
    cat <<'EOF' >"$HOME/.config/bspm/bspmrc"
#!/bin/sh
bspc config layout bsp
bspc config window_gap 8
bspc config top_padding 0
bspc config split_ratio 0.5
bspc config park_corner bottom-right
bspc rule -a "System Settings" state=floating
EOF
    chmod +x "$HOME/.config/bspm/bspmrc"
    ok "Created starter config: ~/.config/bspm/bspmrc"
  else
    ok "Kept existing config: ~/.config/bspm/bspmrc"
  fi

  # --- Проверка и установка skhd ---
  say "Checking skhd hotkey daemon..."
  if command -v skhd >/dev/null 2>&1; then
    SKHD_STATE="existing"
    ok "Found existing skhd at $(command -v skhd) — leaving it untouched."
  else
    _do_skhd=0
    case "$SKHD_MODE" in
    yes) _do_skhd=1 ;;
    no) _do_skhd=0 ;;
    ask)
      info "bspm does not capture keyboard input directly; skhd is used for hotkeys."
      if ask_yn "Install skhd hotkey daemon?" "Y"; then
        _do_skhd=1
      fi
      ;;
    esac

    if [ "$_do_skhd" -eq 1 ]; then
      if command -v brew >/dev/null 2>&1; then
        info "Installing via Homebrew ($SKHD_BREW_PKG)..."
        brew install "$SKHD_BREW_PKG"
        SKHD_STATE="installed_brew"
        ok "Installed skhd via Homebrew."
      else
        warn "Homebrew not found — building skhd from source ($SKHD_GIT_URL)..."
        git clone --depth 1 "$SKHD_GIT_URL" "$TMP_DIR/skhd"
        (cd "$TMP_DIR/skhd" && make install)
        _skhd_bin="$(find_built_bin "$TMP_DIR/skhd" skhd)" || err "Built binary 'skhd' not found after make install."
        install -m 755 "$_skhd_bin" "$BSPM_BIN_DIR/skhd"
        SKHD_STATE="installed_src"
        ok "Installed skhd to $BSPM_BIN_DIR/skhd"
      fi
    else
      SKHD_STATE="skipped"
      info "Skipped skhd installation."
    fi
  fi

  # --- Безопасная настройка skhdrc ---
  _example_skhdrc="$TMP_DIR/bspm/examples/skhdrc.example"
  if [ -f "$_example_skhdrc" ]; then
    if [ -f "$HOME/.skhdrc" ] || [ -f "$HOME/.config/skhd/skhdrc" ]; then
      cp "$_example_skhdrc" "$HOME/.config/bspm/skhdrc.example"
      ok "Existing skhd config detected — kept untouched."
      info "Merge bspc bindings from: ~/.config/bspm/skhdrc.example"
    elif [ "$SKHD_STATE" != "skipped" ]; then
      if [ "$SKHD_STATE" = "existing" ]; then
        if ask_yn "No ~/.skhdrc found. Copy starter bspm bindings to ~/.skhdrc?" "Y"; then
          cp "$_example_skhdrc" "$HOME/.skhdrc"
          ok "Created starter hotkeys: ~/.skhdrc"
        fi
      else
        cp "$_example_skhdrc" "$HOME/.skhdrc"
        ok "Created starter hotkeys: ~/.skhdrc"
      fi
    fi
  fi

  ensure_path_hint "$BSPM_BIN_DIR"
  INSTALLED_BSPM=1
}

# ------------------------------------------------------------------------------
# Установка Hykl
# ------------------------------------------------------------------------------
install_hykl() {
  say "Installing Hykl..."

  _mac_major="$(macos_major_version)"
  if [ "$_mac_major" -gt 0 ] && [ "$_mac_major" -lt 12 ]; then
    warn "Hykl targets macOS 12+ (detected macOS $_mac_major)."
    ask_yn "Continue building Hykl anyway?" "N" || {
      info "Skipped Hykl."
      return 0
    }
  fi

  git clone --depth 1 "$HYKL_REPO" "$TMP_DIR/hykl"
  (cd "$TMP_DIR/hykl" && make)

  if [ -w /Applications ] && { [ ! -e /Applications/Hykl.app ] || [ -w /Applications/Hykl.app ]; }; then
    (cd "$TMP_DIR/hykl" && make install)
  else
    warn "Writing /Applications/Hykl.app requires administrator privileges."
    if ask_yn "Run 'sudo make install' for Hykl?" "Y"; then
      (cd "$TMP_DIR/hykl" && sudo make install)
    else
      err "Hykl installation cancelled (cannot write to /Applications)."
    fi
  fi

  ok "Installed /Applications/Hykl.app"

  mkdir -p "$HOME/.config/hykl"
  if [ ! -f "$HOME/.config/hykl/theme" ]; then
    printf 'braun-graphite\n' >"$HOME/.config/hykl/theme"
    ok "Created default theme config: ~/.config/hykl/theme (braun-graphite)"
  else
    ok "Kept existing theme config: ~/.config/hykl/theme"
  fi

  INSTALLED_HYKL=1
}

# ------------------------------------------------------------------------------
# Главный сценарий
# ------------------------------------------------------------------------------
check_env

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT INT TERM

DO_BSPM=0
DO_HYKL=0

case "$TARGET" in
all)
  DO_BSPM=1
  DO_HYKL=1
  ;;
bspm)
  DO_BSPM=1
  ;;
hykl)
  DO_HYKL=1
  ;;
"")
  if can_prompt; then
    printf '\n%sInstruments Installer%s — native macOS toolchain\n' "$C_BOLD" "$C_RESET"
    ask_yn "Install bspm (BSP tiling window manager)?" "Y" && DO_BSPM=1
    ask_yn "Install Hykl (dual-pane file manager)?" "Y" && DO_HYKL=1
  else
    DO_BSPM=1
    DO_HYKL=1
  fi
  ;;
esac

if [ "$DO_BSPM" -eq 0 ] && [ "$DO_HYKL" -eq 0 ]; then
  info "Nothing selected. Exiting."
  exit 0
fi

[ "$DO_BSPM" -eq 1 ] && install_bspm
[ "$DO_HYKL" -eq 1 ] && install_hykl

# ------------------------------------------------------------------------------
# Итоговая шпаргалка
# ------------------------------------------------------------------------------
say "Done!"

if [ "$INSTALLED_BSPM" -eq 1 ]; then
  printf '\n%sbspm next steps:%s\n' "$C_BOLD" "$C_RESET"
  printf '  1. Grant Accessibility permission for %s/bspm:\n' "$BSPM_BIN_DIR"
  printf '     System Settings -> Privacy & Security -> Accessibility\n'
  case "$SKHD_STATE" in
  existing)
    printf '  2. Your existing skhd was preserved. Reload it after merging bindings\n'
    printf '     (starter bindings saved at ~/.config/bspm/skhdrc.example).\n'
    ;;
  installed_brew | installed_src)
    printf '  2. Grant Accessibility permission for skhd as well, then start it:\n'
    printf '       skhd --start-service\n'
    printf '     Logs: /tmp/skhd_%s.[out|err].log\n' "${USER:-$(id -un)}"
    ;;
  skipped)
    printf '  2. Bind your preferred hotkey daemon to bspc commands.\n'
    ;;
  esac
  printf '  3. Launch bspm manually or configure launchd templates from:\n'
  printf '     ~/.config/bspm/examples/\n'
fi

if [ "$INSTALLED_HYKL" -eq 1 ]; then
  printf '\n%sHykl next steps:%s\n' "$C_BOLD" "$C_RESET"
  printf '  • Open from Applications / Spotlight, or run: open "hykl:///usr/bin"\n'
  printf '  • Switch themes live via: echo "nord" > ~/.config/hykl/theme\n'
fi
