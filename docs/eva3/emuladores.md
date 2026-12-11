# Emuladores y pruebas automatizadas (EVA3)

La app se probó en dos emuladores Android con distinto sistema operativo y WebView, más la versión
web. La misma suite (`e2e-android/android.spec.ts`) corre en ambos.

## Emuladores configurados

| AVD | Versión de Android | API | Dispositivo base | Pantalla | WebView |
| --- | --- | --- | --- | --- | --- |
| `Medium_Phone_API_37.0` | Android 17 | 37 | Medium Phone (Google Play) | 1080x2400, 420 dpi | Chrome 145 |
| `Medium_Phone_API_36` | Android 16 | 36 | Medium Phone (Google Play) | 1080x2400, 420 dpi | Chrome 133 |

Los dos usan la imagen `google_apis_playstore` x86_64, 2 GB de RAM, cámara virtual y GPS emulado. El
AVD de Android 16 se creó a partir del primero cambiando `image.sysdir.1` a
`system-images\android-36\google_apis_playstore\x86_64\` y `target=android-36`.

```bash
# Listar los AVD disponibles
"$ANDROID_SDK/emulator/emulator.exe" -list-avds

# Encender sin ventana (el segundo usa -port 5556)
"$ANDROID_SDK/emulator/emulator.exe" -avd Medium_Phone_API_37.0 -no-window -no-audio -no-boot-anim
"$ANDROID_SDK/emulator/emulator.exe" -avd Medium_Phone_API_36 -no-window -no-audio -no-boot-anim -port 5556

# Comprobar que arrancaron
"$ANDROID_SDK/platform-tools/adb.exe" devices
```

Para simular la ubicación que consume el GPS de la app:

```bash
adb emu geo fix -70.6693 -33.4489   # longitud latitud
```

La suite lo hace antes de cada corrida.

### WSL contra emuladores de Windows

Si el SDK y los emuladores están en Windows y las pruebas corren en WSL, el adb de WSL no ve el
localhost de Windows. Se expone el puerto adb del emulador con el proxy incluido:

```bash
# En Windows (con Node), uno por emulador: escucha 6555 y reenvía al adb del emulador
node scripts/adb-proxy.mjs 6555 5555
node scripts/adb-proxy.mjs 6556 5557

# En WSL: conectar y aceptar el diálogo "Allow USB debugging" del emulador
adb connect <ip-del-host-windows>:6555
adb connect <ip-del-host-windows>:6556
adb devices     # el serial queda como <ip>:6555
```

El diálogo de autorización RSA aparece una vez por emulador; conviene marcar "Always allow".

## Cómo se automatiza

Solo se usa **Appium** (`uiautomator2`) con **Vitest** como runner. Appium abre la app, aplica los
permisos y, para interactuar con la interfaz, cambia al contexto `WEBVIEW_com.example.todolist`, que
es el WebView de Capacitor. Ese contexto lo maneja el chromedriver de Appium, por eso hay que
indicarlo con `CHROMEDRIVER`.

Los botones de Ionic se activan desde el shadow DOM; la suite tiene un helper `click()` que resuelve
el `button` interno. Las capturas se toman en contexto nativo con `driver.takeScreenshot()`.

```bash
npm run test:android
scripts/test-android.sh    # compila, instala el APK y corre la suite
```

Variables de entorno:

| Variable | Uso |
| --- | --- |
| `ANDROID_HOME` | SDK de Android con `platform-tools` |
| `JAVA_HOME` | JDK 17-21 para compilar |
| `ANDROID_SERIAL` | Emulador a usar (`emulator-5554` o `<ip>:6555` con proxy en WSL) |
| `CHROMEDRIVER` | chromedriver que corresponde al WebView (`145` o `133`) |
| `ADB_EMU` / `ADB_EMU_SERIAL` | Solo WSL: `adb.exe` del host y serial con que ese adb ve el emulador |
| `SCREENSHOT_SUFFIX` | Sufijo de las capturas (`api36`) |

## Resultados

| Emulador | Suite | Resultado |
| --- | --- | --- |
| Android 17 (API 37) | 6 pruebas | 6 aprobadas |
| Android 16 (API 36) | 6 pruebas | 6 aprobadas |

La salida completa está en `resultados-android-api37.txt` y `resultados-android-api36.txt`.

## Depuración con el emulador

Se siguió el arranque de la app con `adb logcat`:

```bash
adb logcat -c
adb logcat | grep -E "Capacitor|AndroidRuntime|FATAL"
adb logcat -d --pid=$(adb shell pidof com.example.todolist)
```

Hallazgos y correcciones:

1. **Guardar una tarea tardaba 6,9 s.** Se midió en el emulador y se debía a que el formulario
   esperaba el fix del GPS. Ahora la tarea se agrega al instante y la ubicación se adjunta cuando
   responde (`maximumAge: 60 s`, `timeout: 8 s`); la medición bajó a 1,7 s.
2. **La app no era visible para UIAutomator.** El WebView de Capacitor no expone su DOM como árbol
   nativo, así que las pruebas cambiaron al contexto `WEBVIEW`, el camino estándar de Appium para
   apps híbridas.
3. **El adb de WSL no alcanzaba el emulador.** Se resolvió con `scripts/adb-proxy.mjs` y la
   autorización RSA del dispositivo.
4. **El backup de Android incluía la bóveda.** Se desactivó con `android:allowBackup="false"`.

La suite falla si aparece `FATAL EXCEPTION` o un ANR de la app durante el recorrido.

## Capturas

Las capturas de `docs/screenshots/eva3/` se tomaron con `driver.takeScreenshot()` de Appium desde los
emuladores. Las que terminan en `-api36` corresponden a Android 16.
