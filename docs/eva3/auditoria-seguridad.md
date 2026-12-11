# Seguridad (EVA3)

Resumen de las medidas de protección de datos y de las pruebas que las respaldan.

## Controles

| Medida | Implementación |
| --- | --- |
| Contraseñas | PBKDF2-SHA256, 210 000 iteraciones y sal de 16 bytes por usuario; comparación en tiempo constante |
| Datos en reposo | AES-GCM 256 con IV aleatorio por escritura; tareas, fotos y coordenadas cifradas |
| Llave | Derivada de la contraseña y solo en memoria; al reiniciar la app se pide la contraseña |
| Respaldos | `android:allowBackup="false"` evita exportar las preferencias |
| Logs | `adb logcat` no expone tareas ni contraseñas |

Código: `src/lib/auth.ts` (PBKDF2), `src/lib/vault.ts` (AES-GCM) y `src/lib/storage.ts` (bóveda por
usuario).

## Pruebas que lo respaldan

- `src/lib/auth.test.ts`: iteraciones, sal única, verificación y llave estable.
- `src/lib/vault.test.ts`: cifrado, IV distinto por escritura, alteración y llave incorrecta.
- `src/lib/storage.test.ts`: persistencia cifrada y contenido alterado.
- `e2e-android/android.spec.ts`: lee `SharedPreferences` con `run-as` y confirma que no hay texto
  plano; reinicia la app y verifica que la bóveda pide la contraseña.

## Revisión manual

1. `run-as com.example.todolist cat shared_prefs/CapacitorStorage.xml` muestra un verificador PBKDF2 y
   un blob AES-GCM, sin tareas ni contraseñas.
2. Alterar el blob no expone datos: la app descarta el contenido no autenticado.
3. `adb backup` ya no incluye la app (`allowBackup=false`).

Evidencia del logcat: `docs/eva3/logcat-preferencias.txt`.

## Límites

- No se usa Firebase Auth ni Auth0 por falta de credenciales; la autenticación es local.
- No hay Android Keystore: la llave vive en memoria mientras la sesión está desbloqueada.
- El cifrado protege los datos en reposo, no el contenido en pantalla ni el tráfico (HTTPS).
