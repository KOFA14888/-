#!/usr/bin/env bash
# Assemble S2 Loader APK. Needs a JDK (javac/keytool) and an Android SDK
# (aapt2, d8, zipalign, apksigner) — provided by GitHub Actions runners;
# locally set ANDROID_HOME to an SDK install.
set -euo pipefail
cd "$(dirname "$0")/.."

BT=$(ls -d "$ANDROID_HOME"/build-tools/* 2>/dev/null | sort -V | tail -1)
PLATFORM=$(ls -d "$ANDROID_HOME"/platforms/android-* 2>/dev/null | sort -V | tail -1)
[ -n "$BT" ] && [ -n "$PLATFORM" ] || { echo "ANDROID_SDK_MISSING"; exit 1; }
AAPT2="$BT/aapt2"
D8="$BT/d8"
ZIPALIGN="$BT/zipalign"
APKSIGNER="$BT/apksigner"
AJ="$PLATFORM/android.jar"
echo "[sdk] build-tools=$(basename "$BT") platform=$(basename "$PLATFORM")"

rm -rf build out
mkdir -p build/classes build/dex out

echo "[1/6] aapt2 compile+link"
"$AAPT2" compile res/values/strings.xml -o build/res.zip
"$AAPT2" link -o build/base.apk -I "$AJ" \
    --manifest AndroidManifest.xml -R build/res.zip --auto-add-overlay

echo "[2/6] javac"
find src -name '*.java' > build/sources.txt
javac -source 8 -target 8 -nowarn -classpath "$AJ" \
    -d build/classes @build/sources.txt

echo "[3/6] d8"
find build/classes -name '*.class' > build/classes.list
"$D8" --release --lib "$AJ" --output build/dex @build/classes.list

echo "[4/6] package dex + assets"
cp build/base.apk out/s2loader.apk
zip -q -j out/s2loader.apk build/dex/classes.dex
zip -q -X out/s2loader.apk -r assets

echo "[5/6] zipalign + sign"
"$ZIPALIGN" -f 4 out/s2loader.apk out/s2loader-aligned.apk
keytool -genkeypair -keystore build/ks.jks -storepass android \
    -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 \
    -validity 10000 -dname "CN=S2 Loader" -noprompt >/dev/null 2>&1
"$APKSIGNER" sign --ks build/ks.jks --ks-pass pass:android \
    --key-pass pass:android --out out/s2loader.apk out/s2loader-aligned.apk

echo "[6/6] verify"
"$APKSIGNER" verify --print-certs out/s2loader.apk
BADGING=$("$AAPT2" dump badging out/s2loader.apk)
echo "$BADGING" | grep -q "package: name='com.s2loader.app'" \
    || { echo "BADGING_FAIL package"; exit 1; }
echo "$BADGING" | grep -q "launchable-activity: name='com.s2loader.app.MainActivity'" \
    || { echo "BADGING_FAIL activity"; exit 1; }
unzip -l out/s2loader.apk | grep -q "classes.dex" \
    || { echo "ZIP_FAIL classes.dex"; exit 1; }
unzip -l out/s2loader.apk | grep -q "assets/libpayload.so" \
    || { echo "ZIP_FAIL payload asset"; exit 1; }
unzip -l out/s2loader.apk | grep -q "assets/AndKittyInjector" \
    || { echo "ZIP_FAIL injector asset"; exit 1; }
rm -f out/s2loader-aligned.apk
ls -la out/
echo "APK_OK out/s2loader.apk"
