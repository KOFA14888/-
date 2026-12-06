#!/usr/bin/env bash
# Полная сборка подписанного APK без Android Studio и без платных сервисов.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/app/src/main"
BUILD="$ROOT/build"
DIST="$ROOT/dist"
T="$ROOT/.toolchain"

[ -x "$T/jdk/bin/java" ] || "$ROOT/tools/fetch_toolchain.sh"

JAVA="$T/jdk/bin/java"
KEYTOOL="$T/jdk/bin/keytool"
AAPT2="$T/aapt2"
MIN_SDK=24
TARGET_SDK=34
VERSION_CODE=1
VERSION_NAME=1.0

rm -rf "$BUILD" "$DIST"
mkdir -p "$BUILD/flat" "$BUILD/gen" "$BUILD/cls" "$DIST"

echo "== 1/6 aapt2 compile"
"$AAPT2" compile --dir "$SRC/res" -o "$BUILD/flat/res.zip"

echo "== 2/6 aapt2 link"
"$AAPT2" link -o "$BUILD/base.apk" \
  -I "$T/android.jar" \
  --manifest "$SRC/AndroidManifest.xml" \
  --java "$BUILD/gen" \
  -A "$SRC/assets" \
  --min-sdk-version "$MIN_SDK" \
  --target-sdk-version "$TARGET_SDK" \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION_NAME" \
  "$BUILD/flat/res.zip"

echo "== 3/6 javac (ECJ)"
find "$SRC/java" "$BUILD/gen" -name "*.java" > "$BUILD/sources.txt"
"$JAVA" -jar "$T/ecj.jar" -source 1.8 -target 1.8 \
  -bootclasspath "$T/android.jar" -encoding UTF-8 -nowarn \
  -d "$BUILD/cls" @"$BUILD/sources.txt"

echo "== 4/6 d8 -> classes.dex"
find "$BUILD/cls" -name "*.class" > "$BUILD/classes.txt"
"$JAVA" -cp "$T/d8.jar" com.android.tools.r8.D8 --release \
  --min-api "$MIN_SDK" --lib "$T/android.jar" \
  --output "$BUILD" $(cat "$BUILD/classes.txt" | tr '\n' ' ')

echo "== 5/6 упаковка + выравнивание"
python3 "$ROOT/tools/zipapk.py" "$BUILD/unsigned.apk" "$BUILD/base.apk" "$BUILD/classes.dex"

if [ ! -f "$T/aicam.keystore" ]; then
  echo "== ключ подписи (создаю)"
  "$KEYTOOL" -genkeypair -keystore "$T/aicam.keystore" -alias aicam \
    -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass aicamera -keypass aicamera \
    -dname "CN=AI Camera, OU=Dev, O=Dev, C=BY" >/dev/null
fi

echo "== 6/6 подпись"
"$JAVA" -jar "$T/apksigner.jar" sign \
  --ks "$T/aicam.keystore" --ks-key-alias aicam \
  --ks-pass pass:aicamera --key-pass pass:aicamera \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true --v4-signing-enabled false \
  --out "$DIST/AI-Camera-v$VERSION_NAME.apk" "$BUILD/unsigned.apk" 2>/dev/null

echo "== проверка"
"$JAVA" -jar "$T/apksigner.jar" verify --verbose "$DIST/AI-Camera-v$VERSION_NAME.apk" 2>/dev/null | head -6
"$AAPT2" dump badging "$DIST/AI-Camera-v$VERSION_NAME.apk" | head -8
ls -la "$DIST"
