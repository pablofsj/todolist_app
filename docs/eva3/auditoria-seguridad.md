# Seguridad (EVA3)

Resumen de las medidas de protección de datos y de las pruebas que las respaldan. La seguridad no es
el foco de la entrega: la rúbrica se centra en emuladores, depuración y pruebas automatizadas.

## Controles

| Medida | Implementación |
| --- | --- |
| Contraseñas | PBKDF2-SHA256, 210 000 iteraciones, sal de 16 bytes por usuario; comparación en tiempo constante |
| Datos en reposo | AES-GCM 256 con IV aleatorio por escritura; tareas, fotos y coordenadas cifradas |
| Llave | Derivada de la contraseña, solo en memoria; al reiniciar la bóveda se desbloquea con la contraseña |
| Fuerza bruta | 5 intentos fallidos bloquean el ingreso 60 s por usuario |
| Sesión | Usuario recordado con vencimiento de 12 h |
| Migración | Los usuarios SHA-256 y las tareas en claro de la EVA2 se actualizan al primer uso |
| Respaldos | `android:allowBackup="false"` evita exportar las preferencias |
| Logs | `adb logcat` no expone tareas ni contraseñas |

Código: `src/lib/auth.ts` (PBKDF2, bloqueo, migración), `src/lib/vault.ts` (AES-GCM),
`src/lib/storage.ts` (bóveda, sesión y bloqueo por usuario).

## Pruebas que lo respaldan

- `src/lib/auth.test.ts`: iteraciones, sal única, verificación, migración y bloqueo.
- `src/lib/vault.test.ts`: cifrado, IV distinto por escritura, alteración y llave incorrecta.
- `src/lib/storage.test.ts`: persistencia cifrada, migración de tareas y vencimiento de sesión.
- `e2e-android/android.spec.ts`: lee `SharedPreferences` con `run-as` y confirma que no hay texto
  plano; además reinicia la app y verifica que la bóveda pide la contraseña.

## Revisión manual

1. `run-as com.example.todolist cat shared_prefs/CapacitorStorage.xml` muestra verificador PBKDF2 y
   un blob AES-GCM, sin tareas ni contraseñas.
2. Alterar el blob no expone datos: la app descarta el contenido no autenticado.
3. Tras 5 intentos fallidos la app responde con el tiempo de espera.
4. `adb backup` ya no incluye la app (`allowBackup=false`).

Evidencia del logcat: `docs/eva3/logcat-preferencias.txt`.

## Límites

- No se usa Firebase Auth ni Auth0 por falta de credenciales; la autenticación es local.
- No hay Android Keystore: la llave vive en memoria mientras la sesión está desbloqueada.
- El cifrado protege los datos en reposo, no el contenido en pantalla ni el tráfico (que usa HTTPS).
