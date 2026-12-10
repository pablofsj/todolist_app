#!/usr/bin/env bash
# Compila la app, la instala en el emulador y corre la suite Appium + Playwright.
# Requiere: ANDROID_HOME y JAVA_HOME con un JDK 17-21, y un emulador encendido.
# En WSL contra un emulador de Windows: ANDROID_ADB_HOST=<ip del host> ADB_EMU=<ruta a adb.exe>.
set -euo pipefail

ADB="${ADB:-$ANDROID_HOME/platform-tools/adb}"
ADB_ARGS=()
[[ -n "${ANDROID_ADB_HOST:-}" ]] && ADB_ARGS+=(-H "$ANDROID_ADB_HOST")
[[ -n "${ANDROID_SERIAL:-}" ]] && ADB_ARGS+=(-s "$ANDROID_SERIAL")

npm run build
npx cap sync android
(cd android && ./gradlew assembleDebug --console=plain)

"$ADB" "${ADB_ARGS[@]}" install -r android/app/build/outputs/apk/debug/app-debug.apk
npm run test:android
