#!/usr/bin/env bash
# Builds the Android app on this computer, without Expo's servers:
#   dist/android/blis-farms-<version>-<code>.apk   to install on a phone
#   dist/android/blis-farms-<version>-<code>.aab   to upload to Google Play
#
#   scripts/build-android.sh [version code]        (1 when left out)
#
# Google Play refuses a version code it has seen before: use the next number
# for every upload. Needs the Android SDK (ANDROID_HOME), Java 17 and the
# upload key, which is never in this repository (it is public):
#   BLIS_KEYSTORE           path to blis-upload-key.jks
#   BLIS_KEYSTORE_PASSWORD  its password
set -euo pipefail
cd "$(dirname "$0")/.."

code="${1:-1}"
[[ "$code" =~ ^[1-9][0-9]*$ ]] || { echo "The version code is a whole number, like 2."; exit 1; }
: "${ANDROID_HOME:?Set ANDROID_HOME to the Android SDK}"
: "${BLIS_KEYSTORE:?Set BLIS_KEYSTORE to the upload key (.jks)}"
: "${BLIS_KEYSTORE_PASSWORD:?Set BLIS_KEYSTORE_PASSWORD}"
export BLIS_KEYSTORE_PASSWORD
[ -f .env ] || { echo "No .env yet: run npm run setup first."; exit 1; }
version="$(node -p "require('./app.json').expo.version")"

# The android folder is always made afresh from app.json and app.config.js.
# Prebuild rewrites two scripts in package.json; that is put back.
keep="$(mktemp)"
cp package.json "$keep"
trap 'cp "$keep" package.json; rm -f "$keep"' EXIT
CI=1 npx expo prebuild --platform android --no-install --clean
sed -i.bak -E "s/versionCode [0-9]+/versionCode $code/" android/app/build.gradle && rm -f android/app/build.gradle.bak
grep -q "versionCode $code\$" android/app/build.gradle || { echo "Couldn't set the version code."; exit 1; }

# The key goes in through the environment, so it isn't in the list of running
# programs. gradlew runs in bash because sh drops names with dots in them.
cd android
env NODE_ENV=production \
  "ORG_GRADLE_PROJECT_android.injected.signing.store.file=$(realpath "$BLIS_KEYSTORE")" \
  "ORG_GRADLE_PROJECT_android.injected.signing.store.password=$BLIS_KEYSTORE_PASSWORD" \
  "ORG_GRADLE_PROJECT_android.injected.signing.key.alias=${BLIS_KEY_ALIAS:-blis-upload}" \
  "ORG_GRADLE_PROJECT_android.injected.signing.key.password=$BLIS_KEYSTORE_PASSWORD" \
  bash ./gradlew :app:assembleRelease :app:bundleRelease \
  -PreactNativeArchitectures=arm64-v8a,armeabi-v7a,x86_64 \
  -Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g" --console=plain
cd ..

# Without the key Gradle quietly signs with React Native's test key, which Google Play refuses.
want="$(keytool -list -v -keystore "$BLIS_KEYSTORE" -storepass:env BLIS_KEYSTORE_PASSWORD -alias "${BLIS_KEY_ALIAS:-blis-upload}" 2>/dev/null | grep -m1 "SHA256:" | tr -d ' ')"
got="$(keytool -printcert -jarfile android/app/build/outputs/bundle/release/app-release.aab 2>/dev/null | grep -m1 "SHA256:" | tr -d ' ')"
[ -n "$want" ] && [ "$want" = "$got" ] || { echo "The build is not signed with the upload key."; exit 1; }

mkdir -p dist/android
cp android/app/build/outputs/apk/release/app-release.apk "dist/android/blis-farms-$version-$code.apk"
cp android/app/build/outputs/bundle/release/app-release.aab "dist/android/blis-farms-$version-$code.aab"
ls -lh dist/android
