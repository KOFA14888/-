#!/usr/bin/env bash
# Скачивает БЕСПЛАТНЫЙ тулчейн для сборки APK из открытых источников:
#   JDK  (PyPI: jdk4py)                    — java/keytool
#   ECJ  (npm: @vscjava/java-language-server) — компилятор Java -> .class
#   d8   (GitHub: is-a-minkey/D8.jar-compiler) — .class -> classes.dex
#   aapt2 (GitHub: iBotPeaches/Apktool)    — ресурсы и упаковка
#   apksigner (GitHub: tianjiangqiji/APK_Signed) — подпись v1/v2/v3
#   android.jar API 34 (GitHub: Sable/android-platforms)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$ROOT/.toolchain"
mkdir -p "$T"

log() { echo "[toolchain] $*"; }

# --- JDK -------------------------------------------------------------------
if [ ! -x "$T/jdk/bin/java" ]; then
  log "JDK (jdk4py из PyPI)"
  URL=$(curl -fsS https://pypi.org/pypi/jdk4py/json | python3 -c "
import json,sys
d=json.load(sys.stdin)
for f in d['urls']:
    if 'manylinux_2_17_x86_64' in f['filename']: print(f['url'])
")
  curl -fsSL "$URL" -o "$T/jdk4py.whl"
  python3 - "$T" <<'PY'
import sys, zipfile
zipfile.ZipFile(sys.argv[1] + "/jdk4py.whl").extractall(sys.argv[1] + "/jdk_x")
PY
  mv "$T/jdk_x/jdk4py/java-runtime" "$T/jdk"
  rm -rf "$T/jdk_x" "$T/jdk4py.whl"
fi

# --- ECJ (Eclipse compiler) --------------------------------------------------
if [ ! -f "$T/ecj.jar" ]; then
  log "ECJ (npm @vscjava/java-language-server)"
  curl -fsSL https://registry.npmjs.org/@vscjava/java-language-server/-/java-language-server-0.1.2.tgz -o "$T/jdtls.tgz"
  mkdir -p "$T/jdtls_x" && tar xzf "$T/jdtls.tgz" -C "$T/jdtls_x"
  cp "$T"/jdtls_x/package/server/plugins/org.eclipse.jdt.core.compiler.batch_*.jar "$T/ecj.jar"
  rm -rf "$T/jdtls_x" "$T/jdtls.tgz"
fi

# --- d8 ----------------------------------------------------------------------
if [ ! -f "$T/d8.jar" ]; then
  log "d8 (GitHub is-a-minkey/D8.jar-compiler)"
  curl -fsSL https://codeload.github.com/is-a-minkey/D8.jar-compiler/tar.gz/refs/heads/main -o "$T/d8.tgz"
  mkdir -p "$T/d8_x" && tar xzf "$T/d8.tgz" -C "$T/d8_x"
  cp "$T"/d8_x/*/d8.jar "$T/d8.jar"
  rm -rf "$T/d8_x" "$T/d8.tgz"
fi

# --- apksigner ---------------------------------------------------------------
if [ ! -f "$T/apksigner.jar" ]; then
  log "apksigner (GitHub tianjiangqiji/APK_Signed)"
  curl -fsSL https://codeload.github.com/tianjiangqiji/APK_Signed/tar.gz/refs/heads/main -o "$T/sig.tgz"
  mkdir -p "$T/sig_x" && tar xzf "$T/sig.tgz" -C "$T/sig_x"
  cp "$T"/sig_x/*/apksigner.jar "$T/apksigner.jar"
  rm -rf "$T/sig_x" "$T/sig.tgz"
fi

# --- aapt2 -------------------------------------------------------------------
if [ ! -x "$T/aapt2" ]; then
  log "aapt2 (GitHub iBotPeaches/Apktool, prebuilt linux)"
  curl -fsSL https://codeload.github.com/iBotPeaches/Apktool/tar.gz/refs/tags/v2.9.3 -o "$T/apktool.tgz"
  mkdir -p "$T/apktool_x" && tar xzf "$T/apktool.tgz" -C "$T/apktool_x" \
    "Apktool-2.9.3/brut.apktool/apktool-lib/src/main/resources/prebuilt/linux/aapt2_64"
  cp "$T/apktool_x/Apktool-2.9.3/brut.apktool/apktool-lib/src/main/resources/prebuilt/linux/aapt2_64" "$T/aapt2"
  chmod +x "$T/aapt2"
  rm -rf "$T/apktool_x" "$T/apktool.tgz"
fi

# --- android.jar (API 34) -----------------------------------------------------
if [ ! -f "$T/android.jar" ]; then
  log "android.jar API 34 (GitHub Sable/android-platforms, blob pinned)"
  SHA=923bafccf73aef996495c559e919ad8be3cabd58
  curl -fsSL -H "Accept: application/vnd.github.raw" \
    "https://api.github.com/repos/Sable/android-platforms/git/blobs/$SHA" -o "$T/android.jar"
fi

log "готово: $(ls "$T" | tr '\n' ' ')"
