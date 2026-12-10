# Auditoría de seguridad (EVA3)

Revisión de las medidas de protección de datos de la aplicación y de las pruebas que las respaldan.
El objetivo de la unidad es autenticación robusta, cifrado de datos sensibles y auditorías con
pruebas de seguridad.

## Modelo de amenaza

Se asume un dispositivo compartido o perdido, con acceso al sistema de archivos de la app (copia de
seguridad, teléfono con root o build de depuración). No se cubren ataques de canal lateral sobre el
hardware ni un atacante que controle el sistema operativo en tiempo de ejecución.

| Activo | Riesgo | Control |
| --- | --- | --- |
| Contraseña | Robo del hash y fuerza bruta offline | PBKDF2-SHA256, 210 000 iteraciones, sal aleatoria de 16 bytes por usuario |
| Tareas, descripciones y fotos | Lectura del almacenamiento (`SharedPreferences`) | AES-GCM 256 con IV aleatorio de 12 bytes por escritura |
| Sesión | Uso de la app sin la contraseña | La llave de la bóveda solo vive en memoria; al reiniciar se pide la contraseña |
| Fuerza bruta en pantalla | Probar contraseñas sin límite | Bloqueo de 60 s tras 5 intentos fallidos por usuario |
| Copia de seguridad | Extraer datos por `adb backup` | `android:allowBackup="false"` |

## Controles implementados

- **Derivación de credenciales:** `crypto.subtle.deriveBits` con PBKDF2-SHA256 y 210 000 iteraciones
  produce 64 bytes: los primeros 32 son el verificador de la contraseña y los últimos 32 son la
  llave AES-GCM. La contraseña nunca se guarda ni se registra en logs.
- **Comparación en tiempo constante:** el verificador se compara byte a byte con XOR acumulado para
  no filtrar información por tiempo.
- **Mensajes sin enumeración de usuarios:** usuario inexistente y contraseña incorrecta devuelven el
  mismo error.
- **Cifrado autenticado:** AES-GCM detecta cualquier alteración del contenido; si el texto cifrado
  no se puede autenticar, la app devuelve una lista vacía en lugar de datos manipulados.
- **Sesión con vencimiento:** el usuario recordado expira a las 12 horas y, aun vigente, solo
  precarga el nombre; la bóveda se desbloquea con la contraseña.
- **Bloqueo por intentos:** 5 fallos consecutivos bloquean el ingreso 60 s; el estado se guarda por
  usuario y se limpia al autenticarse.
- **Migración segura desde EVA2:** los usuarios con SHA-256 se re-hashean con PBKDF2 en su primer
  ingreso y las tareas en claro se cifran en el primer guardado.
- **Permisos mínimos en Android:** cámara, ubicación, lectura de imágenes e Internet, solicitados en
  tiempo de ejecución; el manifiesto declara las funciones de hardware como opcionales.

## Pruebas de seguridad automatizadas

| Prueba | Archivo | Qué verifica |
| --- | --- | --- |
| Verificador y sal | `src/lib/auth.test.ts` | 210 000 iteraciones, sal única, contraseña ausente del registro |
| Derivación estable | `src/lib/auth.test.ts` | La misma contraseña produce la misma llave AES |
| Migración SHA-256 → PBKDF2 | `src/lib/auth.test.ts` | El registro antiguo se actualiza al ingresar |
| Bloqueo de intentos | `src/lib/auth.test.ts` | 5 fallos bloquean 60 s y luego se reinicia el conteo |
| Cifrado y alteración | `src/lib/vault.test.ts` | IV distinto por escritura, texto ilegible, tamper y llave incorrecta fallan |
| Persistencia cifrada | `src/lib/storage.test.ts` | La bóveda no contiene texto plano y migra las tareas EVA2 |
| Vencimiento de sesión | `src/lib/storage.test.ts` | La sesión se descarta al expirar y al cerrar sesión |
| Cifrado en el dispositivo | `e2e-android/android.spec.ts` | `run-as` lee `SharedPreferences` y no encuentra la tarea ni la contraseña |

## Revisión de logs

Se revisó `adb logcat` durante el recorrido completo. Las trazas de Capacitor muestran llamadas a
`Preferences` con el contenido cifrado, pero **no** aparecen títulos de tareas ni contraseñas:

```bash
adb logcat -d | grep -c "Tarea nativa"    # 0
adb logcat -d | grep -c "secreto123"      # 0
adb logcat -d | grep -E "FATAL|ANR in com.example.todolist"   # sin resultados
```

El extracto usado como evidencia está en `docs/eva3/logcat-preferencias.txt`.

## Prueba de penetración manual realizada

1. Instalar el APK de depuración y leer `shared_prefs/CapacitorStorage.xml` con `run-as`: se obtiene
   un verificador PBKDF2 y un blob AES-GCM; no aparecen tareas ni contraseñas.
2. Modificar el blob (`iv`/`data`) y reabrir la app: la bóveda no muestra datos alterados.
3. Reintentar el ingreso con contraseñas erróneas: tras 5 intentos la app responde con el tiempo de
   espera y no permite seguir probando.
4. Reiniciar el proceso: la app pide la contraseña y no conserva la llave en disco.
5. Revisar respaldos: `adb backup` no incluye la app porque `allowBackup` está desactivado.

## Hallazgos corregidos

- `android:allowBackup="true"` permitía extraer las preferencias (aunque cifradas). Se cambió a
  `false`.
- La sesión guardaba solo el nombre indefinidamente; ahora incluye `expiresAt` (12 h).
- Las tareas se guardaban en claro en la EVA2; ahora se cifran y se migran al primer guardado.

## Límites conocidos

- **Sin Firebase Authentication ni Auth0:** el enunciado los propone, pero no hay credenciales de
  proyecto en el entorno. Se implementó autenticación local con PBKDF2 y cifrado con Web Crypto,
  verificable sin servicios externos. Cambiar a Firebase/Auth0 implica reemplazar `auth.ts` y
  `AuthProvider` por el SDK correspondiente y mantener la llave de la bóveda en memoria.
- **Sin Android Keystore:** la llave se deriva de la contraseña y vive en memoria. Un atacante con
  control del proceso podría leerla; para producción conviene envolver la llave con Keystore.
- **Web Crypto en el WebView:** el costo de PBKDF2 (2-4 s en emulador, menos en hardware real) es el
  precio de la resistencia a fuerza bruta; se mantiene y se documenta en lugar de bajar iteraciones.
- El cifrado protege los datos en reposo, no el contenido en pantalla ni el tráfico, que ya viaja por
  HTTPS.
