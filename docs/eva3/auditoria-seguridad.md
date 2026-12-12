# Seguridad (EVA3)

Resumen de las medidas de protección de datos y de las pruebas que las respaldan.

## Controles

| Medida | Implementación |
| --- | --- |
| Contraseñas | Argon2id (19 MiB, 2 iteraciones, 1 hilo) con sal de 16 bytes por usuario; comparación en tiempo constante |
| Datos en reposo | AES-GCM 256 con IV aleatorio por escritura; tareas, fotos y coordenadas cifradas |
| Llave | Derivada de la contraseña y solo en memoria; al reiniciar la app se pide la contraseña |
| Respaldos | `android:allowBackup="false"` evita exportar las preferencias |
| Logs | `adb logcat` no expone tareas ni contraseñas |

Código: `src/lib/auth.ts` (Argon2id), `src/lib/vault.ts` (AES-GCM) y `src/lib/storage.ts` (bóveda por
usuario).

## Pruebas que lo respaldan

- `src/lib/auth.test.ts`: parámetros Argon2id, sal única, verificación y llave estable.
- `src/lib/vault.test.ts`: cifrado, IV distinto por escritura, alteración y llave incorrecta.
- `src/lib/storage.test.ts`: persistencia cifrada y contenido alterado.
- `e2e-android/android.spec.ts`: lee `SharedPreferences` con `run-as` y confirma que no hay texto
  plano; reinicia la app y verifica que la bóveda pide la contraseña.

## Revisión manual

1. `run-as com.example.todolist cat shared_prefs/CapacitorStorage.xml` muestra un verificador Argon2id y
   un blob AES-GCM, sin tareas ni contraseñas.
2. Alterar el blob no expone datos: la app descarta el contenido no autenticado.
3. `adb backup` ya no incluye la app (`allowBackup=false`).

Evidencia del logcat: `docs/eva3/logcat-preferencias.txt`.

## Equivalencias con un backend (Spring Boot)

| Control en la app móvil | Equivalente en un backend | Estado |
| --- | --- | --- |
| Argon2id | `Argon2PasswordEncoder` | Aplicado en la app |
| Llave en memoria y re-login | JWT + refresh token en cookie `HttpOnly` | No aplica: requiere un servidor que firme y emita la cookie; la app es offline |

La app no tiene backend: si se conectara a una API REST (por ejemplo Spring Boot), el login pasaría a
ese servicio y el refresh token viviría en una cookie `HttpOnly`; la llave de la bóveda seguiría
derivándose en el dispositivo para no entregar las tareas al servidor.

## Límites

- No se usa Firebase Auth, Auth0 ni un backend con JWT: la autenticación es local.
- No hay Android Keystore: la llave vive en memoria y se vuelve a derivar al ingresar la contraseña.
- El cifrado protege los datos en reposo, no el contenido en pantalla ni el tráfico (HTTPS).
