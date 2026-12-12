import { argon2id } from 'hash-wasm';

import { fromBase64, toBase64 } from './bytes';

const MIN_USERNAME = 3;
const MIN_PASSWORD = 8;

/** Parámetros recomendados para Argon2id (memoria en KiB). */
export const ARGON2_OPTIONS = { memorySize: 19_456, iterations: 2, parallelism: 1 };

export interface KdfOptions {
  memorySize: number;
  iterations: number;
  parallelism: number;
}

export interface StoredUser {
  username: string;
  salt: string;
  verifier: string;
}

export interface UnlockedUser {
  users: StoredUser[];
  key: CryptoKey;
}

const sameText = (left: string, right: string): boolean => {
  if (left.length !== right.length) return false;

  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
};

/**
 * Deriva 64 bytes con Argon2id: los primeros 32 verifican la contraseña y los
 * últimos 32 son la llave AES-GCM que cifra las tareas.
 */
const derive = async (
  password: string,
  salt: string,
  options: KdfOptions,
): Promise<{ verifier: string; key: CryptoKey }> => {
  const hash = await argon2id({
    password,
    salt: fromBase64(salt),
    ...options,
    hashLength: 64,
    outputType: 'binary',
  });

  const bytes = new Uint8Array(hash);
  const key = await crypto.subtle.importKey('raw', bytes.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);

  return { verifier: toBase64(bytes.slice(0, 32)), key };
};

export const normalizeUsername = (username: string): string => username.trim().toLowerCase();

export const createUser = async (
  users: StoredUser[],
  username: string,
  password: string,
  options: KdfOptions = ARGON2_OPTIONS,
): Promise<UnlockedUser> => {
  const name = normalizeUsername(username);

  if (name.length < MIN_USERNAME) {
    throw new Error(`El usuario debe tener al menos ${MIN_USERNAME} caracteres.`);
  }
  if (password.length < MIN_PASSWORD) {
    throw new Error(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`);
  }
  if (users.some((user) => user.username === name)) {
    throw new Error('Ese usuario ya existe.');
  }

  const salt = toBase64(crypto.getRandomValues(new Uint8Array(16)));
  const { verifier, key } = await derive(password, salt, options);

  return { users: [...users, { username: name, salt, verifier }], key };
};

/** Verifica la contraseña y devuelve la llave de la bóveda. */
export const unlockUser = async (
  users: StoredUser[],
  username: string,
  password: string,
  options: KdfOptions = ARGON2_OPTIONS,
): Promise<UnlockedUser> => {
  const name = normalizeUsername(username);
  const stored = users.find((candidate) => candidate.username === name);
  if (!stored) throw new Error('Usuario o contraseña incorrectos.');

  const { verifier, key } = await derive(password, stored.salt, options);
  if (!sameText(verifier, stored.verifier)) throw new Error('Usuario o contraseña incorrectos.');

  return { users, key };
};
