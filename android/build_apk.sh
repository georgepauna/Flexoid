#!/usr/bin/env bash
# Builds the app where the Android SDK is (JDK 17, platform 34). On Windows that is WSL, as root:
#   npm run build:preview
#   wsl -d Ubuntu -u root -- bash /mnt/d/GitHub/Flexoid/android/build_apk.sh
# The sources are copied to a folder inside WSL first, since Gradle is slow on /mnt; the APK comes back to
# android/app/build/outputs/apk/debug/app-debug.apk, where `./gradlew assembleDebug` puts it as well.
set -euo pipefail
repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
work="${FLEXOID_WORK_DIR:-$HOME/flexoid-android-src}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}" JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
[[ -f "$repo/dist-preview/version.json" ]] || { echo 'no dist-preview: npm run build:preview first' >&2; exit 1; }
mkdir -p "$work"
rsync -a --delete --exclude build --exclude .gradle --exclude local.properties "$repo/android/" "$work/android/"
rsync -a --delete "$repo/dist-preview/" "$work/dist-preview/"
cd "$work/android"
# (a checkout on Windows may have given it that system's line ends)
sed -i 's/\r$//' gradlew
bash gradlew --console=plain -q assembleDebug
out="$repo/android/app/build/outputs/apk/debug"
mkdir -p "$out"
cp app/build/outputs/apk/debug/app-debug.apk "$out/"
ls -l "$out/app-debug.apk"
