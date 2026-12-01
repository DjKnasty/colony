#!/usr/bin/env bash
# Build a debug Android APK headless.
#
#   scripts/build_android.sh [output.apk]      (default: ../colony-builds/colony-debug.apk)
#
# Needs (paths overridable by env):
#   GODOT          Godot 4.3 editor binary            (default: godot on PATH)
#   JAVA_HOME      OpenJDK 17                         (default: /home/box/opt/jdk17)
#   ANDROID_HOME   SDK with platform-tools, build-tools;34.0.0, platforms;android-34
#                                                     (default: /home/box/android-sdk)
#   Godot 4.3 export templates in ~/.local/share/godot/export_templates/4.3.stable
# The debug keystore lives OUTSIDE the repo (~/.android/debug.keystore, standard
# androiddebugkey/android creds) and is created here if missing. Never commit it.
# Release builds: set GODOT_ANDROID_KEYSTORE_RELEASE_{PATH,USER,PASSWORD} and use --export-release.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="${1:-$(pwd)/../colony-builds/colony-debug.apk}"
GODOT="${GODOT:-godot}"
export JAVA_HOME="${JAVA_HOME:-/home/box/opt/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-/home/box/android-sdk}"
export PATH="$JAVA_HOME/bin:$PATH"
KEYSTORE="${DEBUG_KEYSTORE:-$HOME/.android/debug.keystore}"

[ -x "$JAVA_HOME/bin/java" ] || { echo "JDK 17 not found at $JAVA_HOME" >&2; exit 1; }
[ -d "$ANDROID_HOME/build-tools" ] || { echo "Android SDK not found at $ANDROID_HOME" >&2; exit 1; }
VER="$("$GODOT" --version | cut -d. -f1-3)"   # e.g. 4.3.stable
[ -f "$HOME/.local/share/godot/export_templates/$VER/android_debug.apk" ] || {
  echo "Missing Godot $VER Android export templates" >&2; exit 1; }

if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  keytool -genkeypair -v -keystore "$KEYSTORE" -storepass android -alias androiddebugkey \
    -keypass android -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" >/dev/null
fi

# Point the editor at the JDK/SDK/keystore (editor settings are per-user, not in the repo).
ES="$HOME/.config/godot/editor_settings-$(echo "$VER" | cut -d. -f1-2).tres"
if [ -f "$ES" ]; then
  set_es() { if grep -q "^$1 = " "$ES"; then sed -i "s|^$1 = .*|$1 = \"$2\"|" "$ES"; else echo "$1 = \"$2\"" >> "$ES"; fi; }
  set_es export/android/java_sdk_path "$JAVA_HOME"
  set_es export/android/android_sdk_path "$ANDROID_HOME"
  set_es export/android/debug_keystore "$KEYSTORE"
  set_es export/android/debug_keystore_user androiddebugkey
  set_es export/android/debug_keystore_pass android
fi
export GODOT_ANDROID_KEYSTORE_DEBUG_PATH="$KEYSTORE"
export GODOT_ANDROID_KEYSTORE_DEBUG_USER=androiddebugkey
export GODOT_ANDROID_KEYSTORE_DEBUG_PASSWORD=android

mkdir -p "$(dirname "$OUT")"
"$GODOT" --headless --path . --import >/dev/null 2>&1 || true
"$GODOT" --headless --path . --export-debug "Android" "$OUT"
"$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --print-certs "$OUT" | head -3
ls -lh "$OUT"
