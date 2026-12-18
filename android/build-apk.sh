#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
: "${sdk:?Android SDK required}"
bt="$sdk/build-tools/35.0.0"
jar="$sdk/platforms/android-35/android.jar"
test -f "$jar"; test -x "$bt/aapt2"
out="$PWD/build"; rm -rf "$out"; mkdir -p "$out"/{gen,classes,dex}
"$bt/aapt2" compile --dir res -o "$out/resources.zip"
"$bt/aapt2" link -I "$jar" --manifest AndroidManifest.xml --java "$out/gen" -o "$out/unsigned.apk" "$out/resources.zip"
mapfile -t sources < <(find src "$out/gen" -name '*.java')
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$jar" -d "$out/classes" "${sources[@]}"
mapfile -t classes < <(find "$out/classes" -name '*.class')
"$bt/d8" --min-api 23 --lib "$jar" --output "$out/dex" "${classes[@]}"
(cd "$out/dex" && zip -q -j "$out/unsigned.apk" classes.dex)
"$bt/zipalign" -f -p 4 "$out/unsigned.apk" "$out/aligned.apk"
keystore="$out/preview.jks"
keytool -genkeypair -noprompt -keystore "$keystore" -storepass android -keypass android -alias preview -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=50 Percent Mafia Preview, O=Realzero Dev, C=KR"
"$bt/apksigner" sign --ks "$keystore" --ks-key-alias preview --ks-pass pass:android --key-pass pass:android --out "$out/50-percent-mafia-v0.3.6.apk" "$out/aligned.apk"
"$bt/apksigner" verify --verbose "$out/50-percent-mafia-v0.3.6.apk"
"$bt/aapt" dump badging "$out/50-percent-mafia-v0.3.6.apk"
rm -f "$keystore"
