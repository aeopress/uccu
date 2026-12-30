#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PREFIX="${HOME}/.local/bin"
ACTION="install"

usage() {
  cat <<'EOF'
uccu installer (macOS / Linux)

Usage:
  ./install.sh [--prefix <dir>]     Install symlinks for uccu, ucc, uccc, ucce, ucc-audit
  ./install.sh --uninstall [--prefix <dir>]  Remove installed symlinks

Options:
  --prefix <dir>   Target bin directory (default: ~/.local/bin)
  --uninstall      Remove uccu, ucc, uccc, ucce, and ucc-audit symlinks from prefix
  -h, --help       Show this help

On Windows (or any platform with npm), run: npm link
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --prefix)
      shift
      [ "$#" -gt 0 ] || { echo "install.sh: --prefix requires a directory" >&2; exit 2; }
      PREFIX="$1"
      ;;
    --uninstall)
      ACTION="uninstall"
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "install.sh: unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

COMMANDS=(uccu ucc uccc ucce ucc-audit)

if [ "$ACTION" = "uninstall" ]; then
  for cmd in "${COMMANDS[@]}"; do
    target="${PREFIX}/${cmd}"
    if [ -L "$target" ]; then
      rm -f "$target"
      echo "Removed ${target}"
    elif [ -e "$target" ]; then
      echo "Skipped non-symlink ${target}"
    fi
  done
  exit 0
fi

if ! command -v node >/dev/null 2>&1; then
  echo "install.sh: Node.js (>= 20) is required but not found in PATH." >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "${NODE_MAJOR:-0}" -lt 20 ]; then
  echo "install.sh: Node.js >= 20 is required (found $(node -v))." >&2
  exit 1
fi

mkdir -p "$PREFIX"

for cmd in "${COMMANDS[@]}"; do
  src="${SCRIPT_DIR}/bin/${cmd}.mjs"
  dst="${PREFIX}/${cmd}"
  chmod +x "$src"
  ln -sf "$src" "$dst"
  echo "Linked ${dst} -> ${src}"
done

if ! command -v claude >/dev/null 2>&1; then
  echo "Note: 'claude' was not found on PATH yet. Install Claude Code or set UCC_CLAUDE_BIN."
fi

case ":${PATH}:" in
  *":${PREFIX}:"*) ;;
  *)
    echo ""
    echo "Add ${PREFIX} to your PATH to run uccu / ucce / uccc / ucc directly:"
    echo "  export PATH=\"${PREFIX}:\$PATH\""
    ;;
esac
