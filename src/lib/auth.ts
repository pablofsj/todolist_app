import { fromBase64, toBase64 } from './bytes';

const MIN_USERNAME = 3;
const MIN_PASSWORD = 8;

export const PBKDF2_ITERATIONS = 210_000;

export interface StoredUser {
  username: string;
  salt: string;
  iterations: number;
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
 * Deriva 64 bytes de PBKDF2-SHA256: los primeros 32 verifican la contraseña y los
 * últimos 32 son la llave AES-GCM que cifra las tareas.
 */
const derive = async (
  password: string,
  salt: string,
  iterations: number,
): Promise<{ verifier: string; key: CryptoKey }> => {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromBase64(salt), iterations, hash: 'SHA-256' },
    material,
    512,
  );
  const bytes = new Uint8Array(bits);

  const key = await crypto.subtle.importKey('raw', bytes.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']);

  return { verifier: toBase64(bytes.slice(0, 32)), key };
};

export const normalizeUsername = (username: string): string => username.trim().toLowerCase();

export const createUser = async (
  users: StoredUser[],
  username: string,
  password: string,
  iterations = PBKDF2_ITERATIONS,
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
  const { verifier, key } = await derive(password, salt, iterations);

  return { users: [...users, { username: name, salt, iterations, verifier }], key };
};

/** Verifica la contraseña y devuelve la llave de la bóveda. */
export const unlockUser = async (users: StoredUser[], username: string, password: string): Promise<UnlockedUser> => {
  const name = normalizeUsername(username);
  const stored = users.find((candidate) => candidate.username === name);
  if (!stored) throw new Error('Usuario o contraseña incorrectos.');

  const { verifier, key } = await derive(password, stored.salt, stored.iterations);
  if (!sameText(verifier, stored.verifier)) throw new Error('Usuario o contraseña incorrectos.');

  return { users, key };
};
