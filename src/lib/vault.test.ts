import { describe, expect, test } from 'vitest';

import { encryptJson, decryptJson, type EncryptedPayload } from './vault';

const newKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

describe('bóveda AES-GCM', () => {
  test('cifra y descifra el contenido sin dejarlo legible', async () => {
    const key = await newKey();
    const tasks = [{ id: 'a', title: 'Comprar café', description: 'Secreto', createdAt: 1 }];

    const payload = await encryptJson(key, tasks);

    expect(JSON.stringify(payload)).not.toContain('Comprar café');
    expect(payload.iv).toHaveLength(16);
    await expect(decryptJson(key, payload)).resolves.toEqual(tasks);
  });

  test('usa un IV distinto en cada cifrado', async () => {
    const key = await newKey();

    const first = await encryptJson(key, { value: 1 });
    const second = await encryptJson(key, { value: 1 });

    expect(first.iv).not.toBe(second.iv);
    expect(first.data).not.toBe(second.data);
  });

  test('detecta un contenido alterado', async () => {
    const key = await newKey();
    const payload = await encryptJson(key, { saldo: 100 });
    const tampered: EncryptedPayload = { ...payload, data: `${payload.data.slice(0, -4)}AAAA` };

    await expect(decryptJson(key, tampered)).resolves.toBeNull();
  });

  test('rechaza la llave equivocada', async () => {
    const payload = await encryptJson(await newKey(), { tarea: 'secreta' });

    await expect(decryptJson(await newKey(), payload)).resolves.toBeNull();
  });
});
