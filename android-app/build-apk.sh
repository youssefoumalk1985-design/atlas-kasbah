#!/usr/bin/env bash
# Manual APK build (no Gradle), adapted from Atlas GPS pipeline.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BUILD_HOME="${BUILD_HOME:-$HOME/workspace/.apkbuild}"
MANUAL="$BUILD_HOME/kasbah-manual"
export JAVA_HOME="$BUILD_HOME/jdk"
BT=$(ls -d "$BUILD_HOME"/android-sdk/build-tools/*/ | sort -V | tail -1)
ANDROID_JAR="$BUILD_HOME/android-sdk/platforms/android-35/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"

mkdir -p "$MANUAL/src/com/youssefoumalk/atlaskasbah" "$MANUAL/assets"
cp "$ROOT/android-app/AndroidManifest.xml" "$MANUAL/"
cp "$ROOT/android-app/src/com/youssefoumalk/atlaskasbah/MainActivity.java" "$MANUAL/src/com/youssefoumalk/atlaskasbah/"
rm -rf "$MANUAL/res" "$MANUAL/assets/www"
cp -r "$ROOT/android-app/res" "$MANUAL/res"
mkdir -p "$MANUAL/assets/www"
cp -r "$ROOT/dist/." "$MANUAL/assets/www/"

cd "$MANUAL"
rm -rf build/classes build/dex build/res.zip build/unsigned.apk build/aligned.apk
mkdir -p build/classes build/dex
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/unsigned.apk -I "$ANDROID_JAR" \
  --manifest AndroidManifest.xml -A assets build/res.zip
javac -source 17 -target 17 -cp "$ANDROID_JAR" -d build/classes \
  src/com/youssefoumalk/atlaskasbah/MainActivity.java
"$BT/d8" --lib "$ANDROID_JAR" --output build/dex \
  build/classes/com/youssefoumalk/atlaskasbah/*.class
cd build && zip -q unsigned.apk -j dex/classes.dex && cd ..
"$BT/zipalign" -f 4 build/unsigned.apk build/aligned.apk
"$BT/apksigner" sign --ks "$BUILD_HOME/manual/build/debug.keystore" \
  --ks-pass pass:android --key-pass pass:android \
  --out "$ROOT/atlas-kasbah.apk" build/aligned.apk
"$BT/apksigner" verify "$ROOT/atlas-kasbah.apk"
"$BT/aapt2" dump badging "$ROOT/atlas-kasbah.apk" | sed -n "1,6p"
ls -lh "$ROOT/atlas-kasbah.apk"
sha256sum "$ROOT/atlas-kasbah.apk"
