import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { afterAll, beforeAll, describe, test } from 'vitest';

import { adb, appLogcat, closeSession, openSession, restartApp, screenshot, type Session } from './support';

let session: Session;
let page: Page;

/** Da tiempo a que el compositor del emulador pinte el último estado antes de capturar. */
const snap = async (name: string) => {
  await page.waitForTimeout(1_200);
  screenshot(name);
};

const register = async (username: string) => {
  await page.getByRole('button', { name: 'Crear una cuenta nueva' }).click();
  await page.locator('.login-form ion-input input').nth(0).fill(username);
  await page.locator('.login-form ion-input input').nth(1).fill('secreto123');

  const started = Date.now();
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.locator('.task-form').waitFor({ timeout: 90_000 });

  return Date.now() - started;
};

describe('EVA3 en emulador Android', () => {
  beforeAll(async () => {
    session = await openSession();
    page = session.page;
  }, 240_000);

  afterAll(async () => {
    await closeSession(session);
  });

  test('registra un usuario y crea una tarea con GPS del emulador', async () => {
    const registerMs = await register('emulador');
    expect(registerMs).toBeLessThan(45_000);

    await page.locator('.task-form ion-input input').fill('Tarea nativa');
    await page.locator('.task-form ion-textarea textarea').fill('Verificada en el emulador');

    const started = Date.now();
    await page.locator('.primary-btn').click();
    const item = page.locator('.task-item').first();
    await item.waitFor({ timeout: 15_000 });
    const saveMs = Date.now() - started;

    await expect(item).toContainText('Tarea nativa');
    expect(saveMs).toBeLessThan(5_000);

    await expect(item.locator('.task-location')).toContainText('-33.4489', { timeout: 30_000 });
    await snap('01-tarea-en-emulador');

    console.info(`registro: ${registerMs} ms · guardado: ${saveMs} ms`);
  }, 180_000);

  test('cifra las tareas en el almacenamiento del dispositivo', () => {
    const prefs = adb(['shell', 'run-as', 'com.example.todolist', 'cat', 'shared_prefs/CapacitorStorage.xml']);

    expect(prefs).toContain('todo:vault:emulador');
    expect(prefs).toContain('&quot;iterations&quot;:210000');
    expect(prefs).not.toContain('Tarea nativa');
    expect(prefs).not.toContain('secreto123');
  });

  test('importa tareas desde la API externa', async () => {
    await page.getByRole('button', { name: 'Importar desde API' }).click();

    await expect(page.locator('.task-item', { hasText: 'delectus aut autem' })).toBeVisible({
      timeout: 30_000,
    });
    await snap('02-importar-api');
  }, 120_000);

  test('bloquea la bóveda al reiniciar y la desbloquea con la contraseña', async () => {
    page = await restartApp(session);

    await expect(page.locator('.login-card')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.login-card')).toContainText('desbloquear la bóveda cifrada');
    await expect(page.locator('.login-form ion-input input').nth(0)).toHaveValue('emulador');

    await page.locator('.login-form ion-input input').nth(1).fill('secreto123');
    await page.getByRole('button', { name: 'Ingresar' }).click();

    await expect(page.locator('.task-item', { hasText: 'Tarea nativa' })).toBeVisible({
      timeout: 60_000,
    });
    await snap('03-boveda-desbloqueada');
  }, 180_000);

  test('sin errores fatales en logcat durante el recorrido', () => {
    const logcat = appLogcat();

    expect(logcat).not.toMatch(/FATAL EXCEPTION|ANR in com\.example\.todolist/);
    expect(logcat).toContain('Capacitor/Console');
  });
});
