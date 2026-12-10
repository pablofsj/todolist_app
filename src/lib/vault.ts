import { fromBase64, toBase64 } from './bytes';

export interface EncryptedPayload {
  iv: string;
  data: string;
}

export const encryptJson = async (key: CryptoKey, value: unknown): Promise<EncryptedPayload> => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(value));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);

  return { iv: toBase64(iv), data: toBase64(new Uint8Array(cipher)) };
};

/** Devuelve null si el contenido fue alterado o la llave no corresponde. */
export const decryptJson = async <T>(key: CryptoKey, payload: EncryptedPayload): Promise<T | null> => {
  try {
    const iv = fromBase64(payload.iv);
    const cipher = fromBase64(payload.data);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
};
