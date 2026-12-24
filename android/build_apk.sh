#!/usr/bin/env bash
# Builds the app where the Android SDK is (JDK 17, platform 34). On Windows that is WSL, as root. In the repository:
#   npm run build:preview
#   wsl -d Ubuntu -u root -- bash android/build_apk.sh            a debug build, for trying
#   wsl -d Ubuntu -u root -- bash android/build_apk.sh publish    the app that is published: into site/, with version.json
# The sources are copied to a folder inside WSL first, since Gradle is slow on /mnt. A debug build comes back to
# android/app/build/outputs/apk/debug/app-debug.apk, where `./gradlew assembleDebug` puts it as well.
#
# Both are signed with the app's permanent key, so either installs over the other. The key is never in git: it is in the
# folder that $FLEXOID_KEY names, or in _keys/flexoid beside the repository (signing.properties and the key it names).
# Without it a debug build gets the machine's own debug key, and nothing can be published.
set -euo pipefail
kind="${1:-debug}"
repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
work="${FLEXOID_WORK_DIR:-$HOME/flexoid-android-src}"
key="${FLEXOID_KEY:-$repo/../_keys/flexoid}"
export ANDROID_HOME="${ANDROID_HOME:-/opt/android-sdk}" JAVA_HOME="${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk-amd64}"
say() { echo "build_apk: $*" >&2; exit 1; }
case $kind in debug) task=assembleDebug;; publish) task=assembleRelease;; *) say 'debug or publish?';; esac
[[ -f "$repo/dist-preview/version.json" ]] || say 'no dist-preview: npm run build:preview first'
args=()
if [[ -f "$key/signing.properties" ]]; then args+=("-PkeyFolder=$(cd "$key" && pwd)")
elif [[ $kind == publish ]]; then say "no signing key in $key"; fi
if [[ $kind == publish ]]; then
  git_at() { git -c safe.directory='*' -c core.autocrlf=true -C "$repo" "$@"; }
  [[ -z "$(git_at status --porcelain -- android)" ]] || say 'commit the changes in android/ first'
  code=$(grep -oP 'versionCode = \K\d+' "$repo/android/app/build.gradle.kts")
  name=$(grep -oP 'versionName = "\K[^"]+' "$repo/android/app/build.gradle.kts")
  old=$(grep -oP '"versionCode": \K\d+' "$repo/site/version.json" 2>/dev/null || echo 0)
  (( code > old )) || say "versionCode $code is published already: raise it in android/app/build.gradle.kts, and commit"
fi
mkdir -p "$work"
rsync -a --delete --exclude build --exclude .gradle --exclude local.properties "$repo/android/" "$work/android/"
rsync -a --delete "$repo/dist-preview/" "$work/dist-preview/"
cd "$work/android"
# (a checkout on Windows may have given it that system's line ends)
sed -i 's/\r$//' gradlew
bash gradlew --console=plain -q "${args[@]}" "$task"
if [[ $kind == debug ]]; then
  out="$repo/android/app/build/outputs/apk/debug"
  mkdir -p "$out"
  cp app/build/outputs/apk/debug/app-debug.apk "$out/"
  ls -l "$out/app-debug.apk"
  exit
fi
built=app/build/outputs/apk/release/app-release.apk
"$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)/apksigner" verify --min-sdk-version 26 "$built"
mkdir -p "$repo/site"
cp "$built" "$repo/site/flexoid-preview.apk"
printf '{"versionCode": %s, "versionName": "%s", "apk": "flexoid-preview.apk", "sha256": "%s"}\n' \
  "$code" "$name" "$(sha256sum < "$built" | cut -d' ' -f1)" > "$repo/site/version.json"
echo "build_apk: site/ has $name ($code). Commit and push it."
