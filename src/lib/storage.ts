import { Preferences } from '@capacitor/preferences';

import type { StoredUser } from './auth';
import type { Task } from './tasks';
import { decryptJson, encryptJson, type EncryptedPayload } from './vault';

export const SESSION_KEY = 'todo:session';
export const USERS_KEY = 'todo:users';

/** Bóveda cifrada de cada usuario. */
export const vaultKey = (user: string): string => `todo:vault:${user}`;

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
  return encrypted ? ((await decryptJson<Task[]>(key, encrypted)) ?? []) : [];
};

export const saveTasks = (user: string, key: CryptoKey, tasks: Task[]): Promise<void> =>
  encryptJson(key, tasks).then((payload) => writeJson(vaultKey(user), payload));

export const loadUsers = (): Promise<StoredUser[]> => readJson<StoredUser[]>(USERS_KEY, []);

export const saveUsers = (users: StoredUser[]): Promise<void> => writeJson(USERS_KEY, users);

export const getSessionUser = async (): Promise<string | null> => (await Preferences.get({ key: SESSION_KEY })).value;

export const setSessionUser = (user: string | null): Promise<void> =>
  user ? Preferences.set({ key: SESSION_KEY, value: user }) : Preferences.remove({ key: SESSION_KEY });
