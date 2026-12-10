import { Preferences } from '@capacitor/preferences';

import type { LockState, StoredUser } from './auth';
import type { Task } from './tasks';
import { decryptJson, encryptJson, type EncryptedPayload } from './vault';

export const SESSION_KEY = 'todo:session';
export const USERS_KEY = 'todo:users';
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

/** Bóveda cifrada de la EVA3. */
export const vaultKey = (user: string): string => `todo:vault:${user}`;
/** Tareas en claro de la EVA2; se migran al primer guardado. */
export const tasksKey = (user: string): string => `todo:tasks:${user}`;
export const lockKey = (user: string): string => `todo:lock:${user}`;

export interface StoredSession {
  user: string;
  expiresAt: number;
}

const readJson = async <T>(key: string, fallback: T): Promise<T> => {
  const { value } = await Preferences.get({ key });
  if (!value) return fallback;

  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown): Promise<void> =>
  Preferences.set({ key, value: JSON.stringify(value) });

export const loadTasks = async (user: string, key: CryptoKey): Promise<Task[]> => {
  const encrypted = await readJson<EncryptedPayload | null>(vaultKey(user), null);
  if (encrypted) return (await decryptJson<Task[]>(key, encrypted)) ?? [];

  return readJson<Task[]>(tasksKey(user), []);
};

export const saveTasks = async (user: string, key: CryptoKey, tasks: Task[]): Promise<void> => {
  await writeJson(vaultKey(user), await encryptJson(key, tasks));
  await Preferences.remove({ key: tasksKey(user) });
};

export const loadUsers = (): Promise<StoredUser[]> => readJson<StoredUser[]>(USERS_KEY, []);

export const saveUsers = (users: StoredUser[]): Promise<void> => writeJson(USERS_KEY, users);

export const loadLock = (user: string): Promise<LockState | null> => readJson<LockState | null>(lockKey(user), null);

export const saveLock = (user: string, state: LockState | null): Promise<void> => {
  if (state && state.failures === 0 && state.until === 0) return Preferences.remove({ key: lockKey(user) });
  return state ? writeJson(lockKey(user), state) : Preferences.remove({ key: lockKey(user) });
};

/** Devuelve el usuario recordado si la sesión sigue vigente. */
export const getSessionUser = async (now = Date.now()): Promise<string | null> => {
  const session = await readJson<StoredSession | null>(SESSION_KEY, null);
  if (!session) return null;
  if (session.expiresAt > now) return session.user;

  await Preferences.remove({ key: SESSION_KEY });
  return null;
};

export const setSessionUser = (user: string | null): Promise<void> =>
  user
    ? writeJson(SESSION_KEY, { user, expiresAt: Date.now() + SESSION_TTL_MS } satisfies StoredSession)
    : Preferences.remove({ key: SESSION_KEY });
