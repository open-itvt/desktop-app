#!/usr/bin/env bash
# Builds the macOS bundles. bundle_dmg.sh sometimes fails on GitHub runners
# (hdiutil "Resource busy"), so retry it and fall back to a plain hdiutil DMG.
set -uo pipefail

BUNDLE_DIR="src-tauri/target/release/bundle"

cleanup() {
  for v in /Volumes/iTVT*; do [ -d "$v" ] && hdiutil detach "$v" -force >/dev/null 2>&1 || true; done
  rm -rf "$BUNDLE_DIR/dmg" "$BUNDLE_DIR"/macos/rw.*.dmg
}

for attempt in 1 2 3; do
  if pnpm tauri build; then exit 0; fi
  echo "::warning::tauri build failed (attempt $attempt of 3)"
  cleanup
  sleep 20
done

echo "::warning::falling back to a DMG made with hdiutil"
pnpm tauri build --bundles app || exit 1

VERSION="$(node -p "require('./package.json').version")"
case "$(uname -m)" in arm64) ARCH=aarch64 ;; *) ARCH=x64 ;; esac
mkdir -p "$BUNDLE_DIR/dmg"
hdiutil create -volname iTVT -srcfolder "$BUNDLE_DIR/macos/iTVT.app" -ov -format UDZO \
  "$BUNDLE_DIR/dmg/iTVT_${VERSION}_${ARCH}.dmg"
