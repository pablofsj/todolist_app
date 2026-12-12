# ToDo List

Aplicación móvil de lista de tareas construida con **Ionic Framework + React + TypeScript** y
empaquetada con **Capacitor**. Este repositorio reúne las tres entregas del proyecto: la aplicación
base de la **EVA1**, la ampliación de la **EVA2** con almacenamiento local, usuarios, cámara, GPS e
integración con una API externa, y la **EVA3** centrada en emuladores, depuración y pruebas
automatizadas, con el cifrado de datos como base.

# EVA3: emuladores, depuración y pruebas automatizadas

Esta entrega se centra en configurar emuladores para probar la aplicación, depurar errores con esas
herramientas y automatizar las pruebas sobre ellos. La seguridad se mantiene como base de la app y
se detalla al final de la sección.

## 1. Uso de emuladores

Se probó la misma aplicación en dos emuladores Android con distinto sistema operativo y WebView,
además de la versión web:

| AVD | Android | API | Dispositivo base | Pantalla | WebView | Resultado |
| --- | --- | --- | --- | --- | --- | --- |
| `Medium_Phone_API_37.0` | Android 17 | 37 | Medium Phone (Google Play) | 1080x2400, 420 dpi | Chrome 145 | 6/6 |
| `Medium_Phone_API_36` | Android 16 | 36 | Medium Phone (Google Play) | 1080x2400, 420 dpi | Chrome 133 | 6/6 |

Los dos usan la imagen `google_apis_playstore` x86_64, 2 GB de RAM, cámara virtual y GPS emulado. El AVD de
Android 16 se creó a partir del primero cambiando `image.sysdir.1` a
`system-images\android-36\google_apis_playstore\x86_64\` y `target=android-36`.

```bash
# Listar y encender los AVD (el segundo en otro puerto)
"$ANDROID_SDK/emulator/emulator.exe" -list-avds
"$ANDROID_SDK/emulator/emulator.exe" -avd Medium_Phone_API_37.0 -no-window -no-audio -no-boot-anim
"$ANDROID_SDK/emulator/emulator.exe" -avd Medium_Phone_API_36 -no-window -no-audio -no-boot-anim -port 5556

# Simular la ubicación que consume el GPS de la app
adb emu geo fix -70.6693 -33.4489
```

### WSL contra emuladores de Windows

Si el SDK y los emuladores están en Windows y las pruebas corren en WSL, el adb de WSL no ve el
localhost de Windows. Se expone el puerto adb del emulador con el proxy incluido:

```bash
# En Windows (con Node), uno por emulador
node scripts/adb-proxy.mjs 6555 5555
node scripts/adb-proxy.mjs 6556 5557

# En WSL: conectar y aceptar el diálogo "Allow USB debugging" del emulador
adb connect <ip-del-host-windows>:6555
adb connect <ip-del-host-windows>:6556
adb devices     # el serial queda como <ip>:6555
```

El diálogo de autorización RSA aparece una vez por emulador; conviene marcar "Always allow".

## 2. Técnicas de depuración

Se siguió el arranque de la app con `adb logcat`:

```bash
adb logcat -c
adb logcat | grep -E "Capacitor|AndroidRuntime|FATAL"
adb logcat -d --pid=$(adb shell pidof com.example.todolist)
```

| Hallazgo | Cómo se detectó | Corrección |
| --- | --- | --- |
| Guardar una tarea tardaba 6,9 s | Medición en el emulador | La tarea se guarda al instante y el GPS se adjunta después (1,7 s) |
| La app no aparecía en el árbol de UIAutomator | Inspección de la vista nativa | Las pruebas usan el contexto `WEBVIEW` de Appium |
| El adb de WSL no alcanzaba el emulador | `adb devices` vacío | `scripts/adb-proxy.mjs` y autorización RSA |
| El backup exportaba la bóveda | Revisión del manifiesto | `android:allowBackup="false"` |

La suite falla si aparece un `FATAL EXCEPTION` o un ANR de la app, y `adb logcat` no muestra títulos
de tareas ni contraseñas (`docs/eva3/logcat-preferencias.txt`).

## 3. Pruebas automatizadas en los emuladores

Solo se usa **Appium** (`uiautomator2`) con **Vitest** como runner. Appium abre la app, aplica los
permisos y cambia al contexto `WEBVIEW_com.example.todolist`, el WebView de Capacitor; ese contexto
lo maneja el chromedriver, por eso hay que indicarlo con `CHROMEDRIVER`. Los botones de Ionic se
activan desde el shadow DOM con un helper que resuelve el `button` interno, y las capturas se toman
en contexto nativo con `driver.takeScreenshot()`.

| Prueba | Qué valida |
| --- | --- |
| Registro y tarea con GPS | Alta de usuario, creación de tarea y coordenadas del emulador |
| Cifrado en el dispositivo | `run-as` lee `SharedPreferences` y no encuentra datos en claro |
| Importación desde la API | Descarga real desde JSONPlaceholder |
| Menú y edición | Menú lateral con la sesión y formulario en modo edición |
| Reinicio y desbloqueo | La bóveda pide contraseña y recupera las tareas |
| Logcat | Sin errores fatales ni ANR durante el recorrido |

```bash
npm run test:unit        # Vitest: 33 pruebas en 7 archivos
npm run test:e2e         # Playwright: 3 pruebas web
npm run test:android     # Vitest + Appium sobre el emulador
scripts/test-android.sh  # compila, instala el APK y corre la suite
```

| Variable | Uso |
| --- | --- |
| `ANDROID_HOME` | SDK de Android con `platform-tools` |
| `JAVA_HOME` | JDK 17-21 para compilar |
| `ANDROID_SERIAL` | Emulador a usar (`emulator-5554` o `<ip>:6555` con proxy en WSL) |
| `CHROMEDRIVER` | chromedriver que corresponde al WebView (`145` o `133`) |
| `ADB_EMU` / `ADB_EMU_SERIAL` | Solo WSL: `adb.exe` del host y serial con que ese adb ve el emulador |
| `SCREENSHOT_SUFFIX` | Sufijo de las capturas (`api36`) |

La suite está en `e2e-android/android.spec.ts`. Resultados: **6/6 en Android 17** y **6/6 en Android
16**; la salida completa está en `docs/eva3/resultados-android-api37.txt` y
`docs/eva3/resultados-android-api36.txt`.

| Resultado en Android 17 | Resultado en Android 16 |
| --- | --- |
| <img src="docs/screenshots/eva3/04-resultados-pruebas.png" width="420" alt="Salida de las pruebas en Android 17" /> | <img src="docs/screenshots/eva3/05-resultados-api36.png" width="420" alt="Salida de las pruebas en Android 16" /> |

## Capturas de pantalla

Tomadas desde los emuladores con Appium. Las que terminan en `-api36` corresponden a Android 16.

| Tarea creada en el emulador con GPS | Tareas importadas desde la API |
| --- | --- |
| <img src="docs/screenshots/eva3/01-tarea-en-emulador.png" width="300" alt="Tarea creada en el emulador con coordenadas" /> | <img src="docs/screenshots/eva3/02-importar-api.png" width="300" alt="Tareas importadas desde la API" /> |

| Bóveda desbloqueada tras reiniciar | Misma suite en Android 16 |
| --- | --- |
| <img src="docs/screenshots/eva3/03-boveda-desbloqueada.png" width="300" alt="Tareas descifradas después de ingresar la contraseña" /> | <img src="docs/screenshots/eva3/01-tarea-en-emulador-api36.png" width="300" alt="Tarea creada en el emulador Android 16" /> |

| Ingreso en el emulador | Menú lateral con la sesión |
| --- | --- |
| <img src="docs/screenshots/eva3/06-login-emulador.png" width="300" alt="Pantalla de ingreso en el emulador" /> | <img src="docs/screenshots/eva3/07-menu-emulador.png" width="300" alt="Menú lateral con el usuario activo" /> |

| Formulario en modo edición | Edición en Android 16 |
| --- | --- |
| <img src="docs/screenshots/eva3/08-editar-tarea.png" width="300" alt="Formulario de edición de una tarea" /> | <img src="docs/screenshots/eva3/08-editar-tarea-api36.png" width="300" alt="Formulario de edición en Android 16" /> |

## Seguridad

| Medida | Implementación |
| --- | --- |
| Contraseñas | Argon2id (19 MiB, 2 iteraciones, 1 hilo) con sal de 16 bytes por usuario; comparación en tiempo constante |
| Datos en reposo | AES-GCM 256 con IV aleatorio por escritura; tareas, fotos y coordenadas cifradas |
| Llave | Derivada de la contraseña y solo en memoria; al reiniciar la app se pide la contraseña |
| Respaldos | `android:allowBackup="false"` evita exportar las preferencias |
| Logs | `adb logcat` no expone tareas ni contraseñas |

Código: `src/lib/auth.ts` (Argon2id), `src/lib/vault.ts` (AES-GCM) y `src/lib/storage.ts` (bóveda
por usuario).

**Pruebas que lo respaldan:** `src/lib/auth.test.ts` valida los parámetros de Argon2id, la sal única,
la verificación y la llave estable; `src/lib/vault.test.ts` cubre cifrado, IV distinto por escritura,
alteración y llave incorrecta; `src/lib/storage.test.ts` prueba la persistencia cifrada y el contenido
alterado; y `e2e-android/android.spec.ts` lee `SharedPreferences` con `run-as`, confirma que no hay
texto plano y reinicia la app para verificar que la bóveda pide la contraseña.

**Revisión manual:** `run-as com.example.todolist cat shared_prefs/CapacitorStorage.xml` muestra un
verificador Argon2id y un blob AES-GCM, sin tareas ni contraseñas; alterar el blob no expone datos; y
`adb backup` ya no incluye la app. Evidencia del logcat: `docs/eva3/logcat-preferencias.txt`.

**Equivalencias con un backend (Spring Boot):**

| Control en la app móvil | Equivalente en un backend | Estado |
| --- | --- | --- |
| Argon2id | `Argon2PasswordEncoder` | Aplicado en la app |
| Llave en memoria y re-login | JWT + refresh token en cookie `HttpOnly` | No aplica: requiere un servidor que firme y emita la cookie; la app es offline |

Si se conectara a una API REST (por ejemplo Spring Boot), el login pasaría a ese servicio y el
refresh token viviría en una cookie `HttpOnly`; la llave de la bóveda seguiría derivándose en el
dispositivo para no entregar las tareas al servidor.

**Límites:** no se usa Firebase Auth, Auth0 ni un backend con JWT; no hay Android Keystore (la llave
vive en memoria y se vuelve a derivar al ingresar); y el cifrado protege los datos en reposo, no el
contenido en pantalla ni el tráfico HTTPS.

# EVA2: usuarios, periféricos y API

La segunda entrega amplía la aplicación con las funcionalidades avanzadas pedidas en la evaluación.

## Funcionalidades agregadas

- **Autenticación local multiusuario:** registro e inicio de sesión con usuario y contraseña. La
  contraseña nunca se guarda en texto plano: en esta entrega se usó SHA-256 con sal y en la EVA3 se
  cambió a Argon2id.
- **Sesión recordada:** al recargar la aplicación se conserva el usuario; desde la EVA3 hay que
  ingresar la contraseña para descifrar las tareas.
- **Tareas por usuario:** cada cuenta tiene su propia lista, guardada en el dispositivo con
  `@capacitor/preferences` (en web usa `localStorage`). Las tareas sobreviven a la recarga, cierre de
  la aplicación o reinicio del navegador.
- **Cámara:** el botón **Adjuntar foto** captura o elige una imagen con `@capacitor/camera` y la
  guarda junto a la tarea. La foto se muestra en la vista previa y en la lista.
- **GPS:** al crear una tarea se registra la ubicación actual con `@capacitor/geolocation`. Las
  coordenadas se muestran en la tarea y enlazan a Google Maps.
- **Importación desde API:** descarga tareas desde una API pública y las agrega a la lista sin
  duplicar las que ya existen.
- **Sincronización con API:** envía las tareas locales a la API mediante `POST` e informa cuántas se
  sincronizaron.
- **Plataforma Android:** proyecto nativo generado con `@capacitor/android`, con los permisos de
  cámara y ubicación declarados en el manifiesto.

## Permisos del dispositivo

| Permiso | Plugin / plataforma | Uso |
| --- | --- | --- |
| `CAMERA` | `@capacitor/camera` | Capturar o adjuntar una foto a la tarea |
| `READ_MEDIA_IMAGES` / `READ_EXTERNAL_STORAGE` | `@capacitor/camera` | Elegir una imagen de la galería en Android |
| `ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION` | `@capacitor/geolocation` | Registrar latitud y longitud de la tarea |
| `INTERNET` | API externa | Importar y sincronizar tareas |

Antes de usar cada periférico se consulta el estado del permiso con `checkPermissions()` y, si es
necesario, se solicita con `requestPermissions()`. Si el usuario lo deniega, la aplicación muestra un
mensaje claro: la tarea se guarda sin ubicación y la foto no se adjunta, sin bloquear el resto del
flujo. En Android los permisos están declarados en `android/app/src/main/AndroidManifest.xml` y las
funciones de cámara y GPS se marcan como opcionales (`uses-feature required="false"`).

## Integración con la API

Se usa [JSONPlaceholder](https://jsonplaceholder.typicode.com), una API pública de demostración que
no requiere clave:

- **Importar:** `GET /todos?_limit=5`. Las tareas recibidas se normalizan y se agregan solo si su
  identificador no estaba en la lista.
- **Sincronizar:** `POST /todos` por cada tarea local, enviando título y descripción.

Al ser una API de demostración, el servicio responde con éxito pero no conserva los datos enviados.
La lógica está aislada en `src/lib/api.ts` para poder cambiar la URL por la de un backend real sin
tocar la interfaz.

## Requisitos y ejecución

- Node.js 20 o superior (probado con Node 24) y npm
- Navegador moderno para la versión web
- Android Studio con Android SDK para compilar la aplicación nativa

```bash
# 1. Instalar dependencias
npm install

# 2. Ejecutar en el navegador (http://localhost:8100)
npx --yes @ionic/cli serve

# Alternativa con Vite directamente (http://localhost:5173)
npm run dev

# 3. Compilar la versión web y sincronizarla con Android
npm run build
npx cap sync android

# 4. Abrir el proyecto nativo en Android Studio
npx cap open android
```

Desde Android Studio se ejecuta la app en un emulador o dispositivo con los permisos de cámara y
ubicación habilitados. En la versión web, la cámara abre el selector de archivos y el GPS usa la
geolocalización del navegador, por lo que conviene probar los periféricos en un dispositivo real.

## Pruebas

```bash
npm run test:unit    # Vitest: 33 pruebas en 7 archivos
npm run test:e2e     # Playwright: 3 pruebas end-to-end
npm run test:android # Vitest + Appium sobre emulador (ver sección EVA3)
npm run lint         # ESLint + TypeScript + Prettier
```

Las pruebas unitarias cubren las operaciones de tareas, el almacenamiento por usuario, la creación y
verificación de credenciales, los permisos de cámara y GPS (incluidos los casos denegados) y la
importación/sincronización con la API. Las pruebas end-to-end recorren el registro, la creación de
una tarea con foto y coordenadas, la persistencia tras recargar, la edición/eliminación y el flujo de
importación y sincronización con la API (con respuestas simuladas).

![Resultado de las pruebas end-to-end](docs/screenshots/eva2/07-pruebas-e2e.png)

La evidencia web se capturó con Chromium en modo móvil. La EVA3 agrega la ejecución nativa sobre
emuladores; ver la sección EVA3 de este README.

## Capturas de pantalla

| Inicio de sesión | Registro de usuario |
| --- | --- |
| <img src="docs/screenshots/eva2/01-login.png" width="300" alt="Inicio de sesión" /> | <img src="docs/screenshots/eva2/02-registro.png" width="300" alt="Registro de usuario" /> |

| Tarea con foto adjunta | Tarea guardada con GPS |
| --- | --- |
| <img src="docs/screenshots/eva2/03-nueva-tarea-perifericos.png" width="300" alt="Formulario con foto adjunta" /> | <img src="docs/screenshots/eva2/04-tarea-guardada.png" width="300" alt="Tarea guardada con foto y ubicación" /> |

| Menú con sesión activa | Importación desde la API |
| --- | --- |
| <img src="docs/screenshots/eva2/05-menu-sesion.png" width="300" alt="Menú lateral con usuario y cierre de sesión" /> | <img src="docs/screenshots/eva2/06-importar-api.png" width="300" alt="Tareas importadas desde la API" /> |

## Estructura del proyecto

```text
todolist_app/
├── android/                     # Proyecto Android generado por Capacitor
├── docs/screenshots/            # Capturas de la EVA1
├── docs/screenshots/eva2/       # Capturas y evidencia de la EVA2
├── docs/screenshots/eva3/       # Capturas tomadas desde los emuladores
├── docs/eva3/                   # Auditoría, emuladores y resultados de pruebas
├── e2e/app.spec.ts              # Pruebas end-to-end web (Playwright)
├── e2e-android/android.spec.ts  # Pruebas sobre emulador (Appium)
├── public/                      # favicon y manifest
├── src/
│   ├── components/
│   │   ├── AuthProvider.tsx     # Estado de sesión y acciones de autenticación
│   │   ├── Menu.tsx             # Menú lateral con usuario y cierre de sesión
│   │   └── Menu.css
│   ├── lib/
│   │   ├── api.ts               # Importación y sincronización con la API
│   │   ├── auth.ts              # Argon2id y llave de la bóveda
│   │   ├── auth-context.ts      # Contexto de autenticación y llave de la bóveda
│   │   ├── bytes.ts             # Utilidades base64 para Web Crypto
│   │   ├── vault.ts             # Cifrado AES-GCM del contenido
│   │   ├── device.ts            # Cámara y GPS con manejo de permisos
│   │   ├── storage.ts           # Bóveda cifrada, usuarios, sesión y bloqueo
│   │   ├── tasks.ts             # Tipo Task y operaciones puras
│   │   └── *.test.ts            # Pruebas unitarias
│   ├── pages/
│   │   ├── Login.tsx            # Registro e inicio de sesión
│   │   ├── Login.css
│   │   ├── Home.tsx             # Lista, formulario, periféricos y API
│   │   ├── Home.css
│   │   ├── About.tsx            # Página informativa breve
│   │   └── About.css
│   ├── theme/variables.css      # Tokens de color para modo claro y oscuro
│   ├── App.tsx                  # Root: autenticación, router y menú
│   └── main.tsx                 # Punto de entrada de React
├── capacitor.config.ts
├── ionic.config.json
├── playwright.config.ts
├── vite.config.ts
└── package.json
```

# EVA1: aplicación base de tareas

Primera entrega del proyecto: una aplicación móvil con Ionic que permite crear, editar y eliminar
tareas (título y descripción), navegar entre la lista y una sección informativa, y alternar entre
modo claro y oscuro. Los pasos de instalación y ejecución son los mismos de la sección anterior.

## Stack técnico

| Capa | Tecnología |
| --- | --- |
| Framework UI | Ionic 9 (`@ionic/react`) |
| Frontend | React 19 + TypeScript |
| Build / dev server | Vite 8 + Ionic CLI 7 |
| Estilos | CSS con variables de Ionic (`theme/variables.css`) |
| Pruebas | Vitest + Testing Library (unitarias) y Playwright (e2e) |
| Empaquetado móvil | Capacitor |

## Conceptos de Ionic

- **Componentes reutilizables:** Ionic ofrece piezas ya hechas (`ion-button`, `ion-list`,
  `ion-input`) que funcionan en cualquier navegador y se combinan como bloques.
- **Estilos propios:** cada pieza protege su apariencia interna; se personaliza con variables de
  color y borde (`--background`, `--color`) en lugar de reescribir su HTML.
- **React como base:** cada pieza se usa como un componente de React; lo que se ve en pantalla
  sale del estado y los cambios se avisan con eventos (`value` + `onIonInput`).
- **Navegación:** las páginas Tareas y Acerca de se declaran como rutas y se muestran con
  animación; el menú se adapta a móvil (`IonMenu`) y a escritorio (`IonSplitPane`).
- **Temas:** los colores se definen una vez en `theme/variables.css`; el modo oscuro solo agrega
  una clase al documento.

## Patrones de diseño usados

- **Contenedor con estado central:** `Home` guarda la lista, el formulario y el tema.
  *Por qué:* hay una sola fuente de verdad y el flujo de datos es fácil de seguir.
- **Campos controlados:** el valor de cada campo vive en React, no en el HTML.
  *Por qué:* lo que se ve y lo que se guarda nunca se desincroniza.
- **Lógica pura e inmutable:** `addTask`, `updateTask` y `removeTask` siempre devuelven una lista
  nueva. *Por qué:* el resultado es predecible y se prueba sin tocar la interfaz.
- **Composición por espacios (slots):** el contenido se ubica en lugares definidos
  (`slot="start"`, `slot="end"`). *Por qué:* se reutilizan las piezas sin duplicarlas.
- **Navegación declarativa:** las rutas se escriben una sola vez y sirven para móvil y escritorio.
  *Por qué:* menos código repetido y el menú siempre coincide con la página visible.

## Componentes de Ionic utilizados

`IonApp`, `IonReactRouter`, `IonRouterOutlet`, `IonSplitPane`, `IonMenu`, `IonMenuButton`,
`IonMenuToggle`, `IonPage`, `IonHeader`, `IonToolbar`, `IonTitle`, `IonButtons`, `IonContent`,
`IonList`, `IonItem`, `IonLabel`, `IonInput`, `IonTextarea`, `IonButton`, `IonIcon`, `IonNote` e
`IonToast`.

## Capturas de pantalla

| Estado vacío | Lista en modo claro |
| --- | --- |
| <img src="docs/screenshots/01-vacia.png" width="300" alt="Estado vacío" /> | <img src="docs/screenshots/02-modo-claro.png" width="300" alt="Lista en modo claro" /> |

| Modo oscuro | Edición de una tarea |
| --- | --- |
| <img src="docs/screenshots/03-modo-oscuro.png" width="300" alt="Lista en modo oscuro" /> | <img src="docs/screenshots/04-editar.png" width="300" alt="Formulario en modo edición" /> |

| Menú de navegación | Acerca de |
| --- | --- |
| <img src="docs/screenshots/05-menu.png" width="300" alt="Menú lateral" /> | <img src="docs/screenshots/06-acerca.png" width="300" alt="Sección Acerca de" /> |

Vista de escritorio (menú fijo con `IonSplitPane`):

<img src="docs/screenshots/07-escritorio.png" width="720" alt="Vista de escritorio" />
