#!/usr/bin/env bash
# Pakuje binarke desktop-app w jeden plik .sh (self-extracting archive)
# Uzycie: bash scripts/nix/package-bundle.sh [sciezka-do-binarki]
# Wynik: iTVT-3.1.0-x86_64-linux.run (jeden plik do dystrybucji)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
BINARY="${1:-$PROJECT_DIR/src-tauri/target/release/desktop-app}"

if [ ! -f "$BINARY" ]; then
  echo "Blad: binarka nie znaleziona w $BINARY"
  echo "Najpierw zbuduj: cd $PROJECT_DIR && bash scripts/nix/build.sh"
  exit 1
fi

# The library paths below come from the build shell
if [ -z "${IN_NIX_SHELL:-}" ]; then
  exec nix-shell "$PROJECT_DIR/shell.nix" --run "bash $(printf '%q ' "$SCRIPT_DIR/package-bundle.sh" "$BINARY")"
fi

# The binary carries no RPATH, so record where each library it links against lives
LINK_DIRS="$(tr ' ' '\n' <<<"${NIX_LDFLAGS:-}" | sed -n 's/^-L//p')"
LIBS=""
for lib in $(patchelf --print-needed "$BINARY"); do
  case "$lib" in libc.so.*|libm.so.*|libdl.so.*|libpthread.so.*|librt.so.*|libgcc_s.so.*|ld-linux*) continue ;; esac
  dir=""
  for d in $LINK_DIRS; do [ -e "$d/$lib" ] && { dir="$d"; break; }; done
  [ -n "$dir" ] || { echo "Blad: nie znaleziono $lib w srodowisku nix-shell"; exit 1; }
  case ":$LIBS:" in *":$dir:"*) ;; *) LIBS="${LIBS:+$LIBS:}$dir" ;; esac
done
GIO="$(nix-build '<nixpkgs>' -A glib-networking --no-out-link)/lib/gio/modules"
GTK="$(nix-build '<nixpkgs>' -A gtk3 --no-out-link)"
SCHEMAS="$(echo "$GTK"/share/gsettings-schemas/*)"

VERSION="$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' "$PROJECT_DIR/package.json" | head -1)-nixos"
ARCH="$(uname -m)"
OUTPUT="$PROJECT_DIR/iTVT-${VERSION}-${ARCH}-linux.run"

echo "=== Pakuje ($(stat -c%s "$BINARY") bajtow) ==="

BOUNDARY="__ITVT_ARCHIVE__"

cat > "$OUTPUT" << 'EOF'
#!/usr/bin/env bash
# iTVT AppBundle — self-extracting one-file launcher for NixOS

set -euo pipefail
EOF
printf 'ITVT_LIBS=%q\nITVT_GST=%q\nITVT_GIO=%q\nITVT_SCHEMAS=%q\n' "$LIBS" "$GST_PLUGIN_SYSTEM_PATH" "$GIO" "$SCHEMAS" >> "$OUTPUT"
cat >> "$OUTPUT" << 'EOF'
B="$0"
TMP_DIR=""
EXTRACT_ONLY=0

if [ "${1:-}" = "--extract" ]; then
  EXTRACT_ONLY=1
  TMP_DIR="${2:-/tmp/itvt-extract}"
else
  TMP_DIR="$(mktemp -d)"
  trap 'rm -rf "$TMP_DIR"' EXIT
fi

# Find and extract embedded archive
LINE=$(grep -n "^__ITVT_ARCHIVE__$" "$B" | tail -1 | cut -d: -f1)
LINE=$((LINE + 1))
mkdir -p "$TMP_DIR"
tail -n +$LINE "$B" | base64 -d | gzip -d > "$TMP_DIR/desktop-app" 2>/dev/null || {
  echo "Blad wyodrebniania"
  exit 1
}
chmod +x "$TMP_DIR/desktop-app"

[ $EXTRACT_ONLY -eq 1 ] && { echo "Wyodrebniono do $TMP_DIR/desktop-app"; exit 0; }

# Fetch any of the recorded store paths this system does not have yet
IFS=: read -ra NEEDED <<<"$ITVT_LIBS:$ITVT_GST:$ITVT_GIO:$ITVT_SCHEMAS"
for p in "${NEEDED[@]}"; do
  root="$(cut -d/ -f1-4 <<<"$p")"
  [ -e "$root" ] || nix-store --realise "$root" >/dev/null || { echo "Blad: nie mozna pobrac $root"; exit 1; }
done

export GST_PLUGIN_SYSTEM_PATH="$ITVT_GST"
export GST_PLUGIN_PATH="$ITVT_GST"
export GIO_EXTRA_MODULES="$ITVT_GIO${GIO_EXTRA_MODULES:+:$GIO_EXTRA_MODULES}"
export XDG_DATA_DIRS="$ITVT_SCHEMAS:${XDG_DATA_DIRS:-/run/current-system/sw/share}"
export GST_REGISTRY_REUSE_PLUGIN_SCANNER="no"
export WEBKIT_DISABLE_COMPOSITING_MODE=1
export WEBKIT_DISABLE_DMABUF_RENDERER=1
export WEBKIT_USE_GL=software

# GPU detection
GPU="$(lspci 2>/dev/null | grep -iE "vga|3d|display" | grep -ioE "intel|nvidia|amd" | head -1 || echo "auto")"
case "$GPU" in
  nvidia) FLAKE="github:nix-community/nixGL#nixGLNVIDIA" ;;
  amd)    FLAKE="github:nix-community/nixGL#nixGLAMD" ;;
  *)      FLAKE="github:nix-community/nixGL" ;;
esac

# The libraries are added for the app only, not for nix itself. No exec, so the temp dir gets removed.
export ITVT_LIBS
nix run --impure "$FLAKE" -- bash -c 'LD_LIBRARY_PATH="$ITVT_LIBS${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}" exec "$1"' _ "$TMP_DIR/desktop-app"
EOF

echo "$BOUNDARY" >> "$OUTPUT"
gzip -c "$BINARY" | base64 -w 72 >> "$OUTPUT"
echo "" >> "$OUTPUT"

chmod +x "$OUTPUT"
echo "=== Gotowe: $OUTPUT ==="
echo "    Uruchom: ./$(basename "$OUTPUT")"
