import { beforeEach, describe, expect, test, vi } from 'vitest';

import {
  getSessionUser,
  loadLock,
  loadTasks,
  loadUsers,
  saveLock,
  saveTasks,
  saveUsers,
  SESSION_TTL_MS,
  setSessionUser,
  tasksKey,
  vaultKey,
} from './storage';
import type { Task } from './tasks';
import { decryptJson, type EncryptedPayload } from './vault';

const store = vi.hoisted(() => new Map<string, string>());

vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: vi.fn(async ({ key }: { key: string }) => ({ value: store.get(key) ?? null })),
    set: vi.fn(async ({ key, value }: { key: string; value: string }) => {
      store.set(key, value);
    }),
    remove: vi.fn(async ({ key }: { key: string }) => {
      store.delete(key);
    }),
  },
}));

const task: Task = { id: 'a', title: 'Guardada', description: 'Privada', createdAt: 1 };

const newKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

describe('storage', () => {
  beforeEach(() => {
    store.clear();
  });

  test('guarda las tareas cifradas y las recupera con la llave', async () => {
    const key = await newKey();

    await saveTasks('ana', key, [task]);

    const raw = store.get(vaultKey('ana')) ?? '';
    expect(raw).not.toContain('Guardada');
    expect(JSON.parse(raw) as EncryptedPayload).toHaveProperty('data');
    await expect(loadTasks('ana', key)).resolves.toEqual([task]);
    await expect(loadTasks('beto', key)).resolves.toEqual([]);
  });

  test('devuelve una lista vacía si el contenido fue alterado', async () => {
    const key = await newKey();
    store.set(vaultKey('ana'), JSON.stringify({ iv: 'AAAA', data: 'AAAA' }));

    await expect(loadTasks('ana', key)).resolves.toEqual([]);
  });

  test('migra las tareas en claro de la EVA2 al primer guardado', async () => {
    const key = await newKey();
    store.set(tasksKey('ana'), JSON.stringify([task]));

    await expect(loadTasks('ana', key)).resolves.toEqual([task]);

    await saveTasks('ana', key, [task]);
    expect(store.has(tasksKey('ana'))).toBe(false);
    const migrated = JSON.parse(store.get(vaultKey('ana')) ?? '{}') as EncryptedPayload;
    await expect(decryptJson<Task[]>(key, migrated)).resolves.toEqual([task]);
  });

  test('guarda usuarios y la sesión con vencimiento', async () => {
    await saveUsers([{ username: 'ana', salt: 's', iterations: 1, verifier: 'v' }]);
    await expect(loadUsers()).resolves.toEqual([{ username: 'ana', salt: 's', iterations: 1, verifier: 'v' }]);

    const now = Date.now();
    await setSessionUser('ana');
    await expect(getSessionUser(now)).resolves.toBe('ana');
    await expect(getSessionUser(now + SESSION_TTL_MS * 2)).resolves.toBeNull();
    expect(store.has('todo:session')).toBe(false);
  });

  test('cierra la sesión de forma explícita', async () => {
    await setSessionUser('ana');
    await setSessionUser(null);

    await expect(getSessionUser()).resolves.toBeNull();
  });

  test('guarda y limpia el estado de bloqueo', async () => {
    await saveLock('ana', { failures: 3, until: 0 });
    await expect(loadLock('ana')).resolves.toEqual({ failures: 3, until: 0 });

    await saveLock('ana', null);
    await expect(loadLock('ana')).resolves.toBeNull();

    await saveLock('ana', { failures: 0, until: 0 });
    await expect(loadLock('ana')).resolves.toBeNull();
  });
});
