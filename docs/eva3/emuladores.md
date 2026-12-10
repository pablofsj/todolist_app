# Emuladores y pruebas automatizadas (EVA3)

Esta entrega se probó sobre dos emuladores Android distintos y sobre la versión web. La suite es la
misma en ambos dispositivos: `e2e-android/android.spec.ts`.

## Emuladores configurados

| AVD | Versión de Android | API | Dispositivo base | Pantalla | WebView |
| --- | --- | --- | --- | --- | --- |
| `Medium_Phone_API_37.0` | Android 17 | 37 | Medium Phone (Google Play) | 1080x2400, 420 dpi | Chrome 158 |
| `Medium_Phone_API_36` | Android 16 | 36 | Medium Phone (Google Play) | 1080x2400, 420 dpi | Chrome 133 |

Ambos usan la imagen `google_apis_playstore` x86_64, 2 GB de RAM, cámara virtual y GPS emulado. El
segundo AVD se creó a partir del primero cambiando `image.sysdir.1` a
`system-images\android-36\google_apis_playstore\x86_64\` y `target=android-36`.

Comandos usados (los ejecutables viven en Windows; desde WSL se invocan por ruta):

```bash
# Listar los AVD disponibles
"$ANDROID_SDK/emulator/emulator.exe" -list-avds

# Encender sin ventana (el segundo usa -port 5556)
"$ANDROID_SDK/emulator/emulator.exe" -avd Medium_Phone_API_37.0 -no-window -no-audio -no-boot-anim
"$ANDROID_SDK/emulator/emulator.exe" -avd Medium_Phone_API_36 -no-window -no-audio -no-boot-anim -port 5556

# Comprobar que arrancaron
"$ANDROID_SDK/platform-tools/adb.exe" devices
```

Para simular la ubicación se usa el GPS del emulador:

```bash
adb emu geo fix -70.6693 -33.4489   # longitud latitud
```

La suite lo hace sola antes de cada corrida.

## Cómo se automatiza la app

La app es un WebView de Capacitor, así que la automatización combina dos capas:

1. **Appium** (`uiautomator2`) crea la sesión nativa, instala/abre la app y aplica los permisos
   (`autoGrantPermissions`). Es la herramienta pedida en el enunciado.
2. **Playwright** se conecta al WebView por **CDP** (Chrome DevTools Protocol) para interactuar con
   la interfaz: escribe en los campos, pulsa botones y verifica textos. El socket del WebView se
   expone con `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>`.

El runner es **Vitest** (API compatible con Jest), que ya se usaba para las pruebas unitarias.

```bash
npm run test:android
```

`scripts/test-android.sh` hace todo el flujo: compila, sincroniza, instala el APK y lanza la suite.

Variables de entorno:

| Variable | Uso |
| --- | --- |
| `ANDROID_HOME` | SDK de Android con `platform-tools` y el emulador |
| `JAVA_HOME` | JDK 17-21 para Gradle |
| `ANDROID_SERIAL` | Elegir emulador cuando hay más de uno (`emulator-5554`, `emulator-5556`) |
| `WEBVIEW_PORT` | Puerto local para CDP (por defecto 9222; usar 9223 con dos emuladores) |
| `ANDROID_ADB_HOST` | Solo WSL: IP del host Windows donde corre el adb server |
| `ADB_EMU` | Solo WSL: ruta a `adb.exe` para el comando `emu geo fix` |
| `SCREENSHOT_SUFFIX` | Sufijo de las capturas (`api36`) |

## Resultados

| Emulador | Suite | Resultado | Tiempo |
| --- | --- | --- | --- |
| Android 17 (API 37) | 5 pruebas | 5 aprobadas | ~19 s |
| Android 16 (API 36) | 5 pruebas | 5 aprobadas | ~25 s |

La salida completa está en `resultados-android-api37.txt` y `resultados-android-api36.txt`.

## Depuración con el emulador

Se usó `adb logcat` para seguir el arranque de la app y detectar problemas reales:

```bash
adb logcat -c
adb logcat | grep -E "Capacitor|AndroidRuntime|FATAL"
adb logcat -d --pid=$(adb shell pidof com.example.todolist)
```

Hallazgos y correcciones:

1. **El formulario se congelaba al guardar.** Medido en el emulador, crear una tarea tardaba
   **6,9 s** porque se esperaba el fix del GPS antes de mostrarla. Se cambió el flujo: la tarea se
   agrega al instante y la ubicación se adjunta cuando el GPS responde (`maximumAge: 60 s`,
   `timeout: 8 s`). La misma medición bajó a **1,7 s**.
2. **La conducción con Chrome 133 fallaba.** En el AVD de Android 16, `connectOverCDP` lanzaba
   `Browser context management is not supported`. Se resolvió conectando con `noDefaults: true`,
   compatible con ambas versiones de WebView.
3. **`adb forward` no respondía.** El socket abstracto aparece como `@webview_devtools_remote_<pid>`
   y el prefijo `@` no debe pasarse a `localabstract:`.
4. **El backup de Android incluía la bóveda.** La auditoría detectó `android:allowBackup="true"`;
   se desactivó para que las preferencias cifradas no salgan del dispositivo.

La suite falla si aparece `FATAL EXCEPTION` o un ANR de la app durante el recorrido.

## Capturas

Las capturas de `docs/screenshots/eva3/` se tomaron con `adb exec-out screencap -p` desde los
emuladores. Las que terminan en `-api36` corresponden a Android 16.
