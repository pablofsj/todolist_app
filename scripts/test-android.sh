#!/usr/bin/env bash
# Compila la app, la instala en el emulador y corre la suite de Appium.
# Requiere: ANDROID_HOME, JAVA_HOME (JDK 17-21), un emulador encendido y CHROMEDRIVER
# (ver docs/eva3/emuladores.md). En WSL contra emuladores de Windows, conectar antes
# el adb local a través de scripts/adb-proxy.mjs.
set -euo pipefail

ADB="${ADB:-$ANDROID_HOME/platform-tools/adb}"
ADB_ARGS=()
[[ -n "${ANDROID_SERIAL:-}" ]] && ADB_ARGS+=(-s "$ANDROID_SERIAL")

npm run build
npx cap sync android
(cd android && ./gradlew assembleDebug --console=plain)

"$ADB" "${ADB_ARGS[@]}" install -r android/app/build/outputs/apk/debug/app-debug.apk
npm run test:android
