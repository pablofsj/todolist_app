import { describe, expect, test } from 'vitest';

import {
  createUser,
  LOCK_MS,
  lockoutRemaining,
  MAX_ATTEMPTS,
  nextLockState,
  PBKDF2_ITERATIONS,
  unlockUser,
} from './auth';

const FAST = 1_000;

describe('auth con PBKDF2', () => {
  test('crea un usuario con sal, iteraciones y verificador, sin la contraseña', async () => {
    const { users, key } = await createUser([], '  Ana ', 'secreto123', FAST);

    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ username: 'ana', iterations: FAST });
    expect(users[0].salt).toHaveLength(24);
    expect(users[0].verifier).toHaveLength(44);
    expect(users[0].hash).toBeUndefined();
    expect(JSON.stringify(users)).not.toContain('secreto123');
    expect(key.algorithm).toMatchObject({ name: 'AES-GCM', length: 256 });
  });

  test('usa 210 000 iteraciones por defecto', async () => {
    const { users } = await createUser([], 'ana', 'secreto123');

    expect(PBKDF2_ITERATIONS).toBe(210_000);
    expect(users[0].iterations).toBe(210_000);
  });

  test('genera sales distintas para la misma contraseña', async () => {
    const a = await createUser([], 'ana', 'secreto123', FAST);
    const b = await createUser([], 'beto', 'secreto123', FAST);

    expect(a.users[0].salt).not.toBe(b.users[0].salt);
    expect(a.users[0].verifier).not.toBe(b.users[0].verifier);
  });

  test('desbloquea con la contraseña correcta y rechaza la incorrecta', async () => {
    const { users } = await createUser([], 'ana', 'secreto123', FAST);

    await expect(unlockUser(users, 'ANA', 'secreto123')).resolves.toHaveProperty('key');
    await expect(unlockUser(users, 'ana', 'otra-clave')).rejects.toThrow('incorrectos');
    await expect(unlockUser(users, 'nadie', 'secreto123')).rejects.toThrow('incorrectos');
  });

  test('la llave derivada es la misma en cada ingreso', async () => {
    const { users, key } = await createUser([], 'ana', 'secreto123', FAST);
    const { key: again } = await unlockUser(users, 'ana', 'secreto123');

    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode('bóveda');
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);

    await expect(crypto.subtle.decrypt({ name: 'AES-GCM', iv }, again, cipher)).resolves.toBeDefined();
  });

  test('migra un registro SHA-256 de la EVA2 al iniciar sesión', async () => {
    const salt = 'sal-vieja';
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:secreto123`))),
      (byte) => byte.toString(16).padStart(2, '0'),
    ).join('');
    const legacy = [{ username: 'ana', salt, hash, iterations: 1, verifier: '' }];

    const { users, key } = await unlockUser(legacy, 'ana', 'secreto123');

    expect(users[0].hash).toBeUndefined();
    expect(users[0].iterations).toBe(PBKDF2_ITERATIONS);
    expect(users[0].salt).not.toBe(salt);
    expect(key.algorithm.name).toBe('AES-GCM');

    await expect(unlockUser(legacy, 'ana', 'incorrecta')).rejects.toThrow('incorrectos');
  });

  test('rechaza usuarios duplicados y credenciales débiles', async () => {
    const { users } = await createUser([], 'ana', 'secreto123', FAST);

    await expect(createUser(users, 'Ana', 'secreto123', FAST)).rejects.toThrow('ya existe');
    await expect(createUser(users, 'ab', 'secreto123', FAST)).rejects.toThrow('al menos 3');
    await expect(createUser(users, 'beto', 'corta', FAST)).rejects.toThrow('al menos 8');
  });
});

describe('bloqueo por intentos fallidos', () => {
  const now = 1_000_000;

  test('bloquea tras cinco intentos fallidos', () => {
    let state = nextLockState(null, now);
    expect(state).toEqual({ failures: 1, until: 0 });

    for (let attempt = 2; attempt < MAX_ATTEMPTS; attempt += 1) {
      state = nextLockState(state, now);
      expect(state.until).toBe(0);
    }

    state = nextLockState(state, now);
    expect(state).toEqual({ failures: 0, until: now + LOCK_MS });
    expect(lockoutRemaining(state, now)).toBe(60);
    expect(lockoutRemaining(state, now + LOCK_MS)).toBe(0);
  });

  test('reinicia el conteo cuando el bloqueo ya expiró', () => {
    expect(nextLockState({ failures: 0, until: now - 1 }, now)).toEqual({ failures: 1, until: 0 });
  });
});
