#!/usr/bin/env bash
# Cross-compiles the Windows client (x86-64) with zig's bundled MinGW-w64.
# Usage: ./scripts/build_windows.sh [debug|release]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

MODE="${1:-release}"
OUT="$ROOT/build/windows"
mkdir -p "$OUT"

ZIG="${ZIG:-python3 -m ziglang}"
CXX="$ZIG c++ -target x86_64-windows-gnu"

OPT="-O2 -s"
if [ "$MODE" = "debug" ]; then OPT="-O0 -g"; fi

SRCS=(
  src/main.cpp
  src/core/Util.cpp
  src/core/Catalog.cpp
  src/core/AccountStore.cpp
  src/core/SteamService.cpp
  src/core/SteamApp.cpp
  src/platform/SteamWindow.cpp
)

# shellcheck disable=SC2086
$CXX $OPT \
  -std=c++17 \
  -DUNICODE -D_UNICODE -DWIN32_LEAN_AND_MEAN -DNOMINMAX \
  -I"$ROOT/src" \
  -I"$ROOT/vendor/webview2/include" \
  -Wl,--subsystem,windows -municode \
  "${SRCS[@]}" \
  -L"$ROOT/vendor/webview2/lib/x64" \
  -lWebView2Loader.dll -lWebView2Guid \
  -lole32 -loleaut32 -luser32 -lgdi32 -lshell32 -lshlwapi -luuid -lshcore \
  -static-libgcc -static-libstdc++ -static \
  -o "$OUT/Steam.exe"

echo "Built: $OUT/Steam.exe"
