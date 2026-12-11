import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { Browser } from 'webdriverio';

import { adb, appLogcat, click, clickByText, openSession, screenshot, switchToWeb } from './support';

let driver: Browser;

const waitFor = async (selector: string, label: string, timeout = 60_000): Promise<void> => {
  await driver.waitUntil(async () => driver.$(selector).isExisting(), {
    timeout,
    timeoutMsg: `No apareció "${label}"`,
  });
};

const fill = async (selector: string, index: number, value: string): Promise<void> => {
  const inputs = await driver.$$(selector);
  await inputs[index].setValue(value);
};

const text = async (selector: string): Promise<string> => driver.$(selector).getText();

describe('EVA3 en emulador Android', () => {
  beforeAll(async () => {
    driver = await openSession();
    await switchToWeb(driver);
    await waitFor('.login-card', 'la pantalla de ingreso');
  }, 240_000);

  afterAll(async () => {
    await driver?.deleteSession().catch(() => undefined);
  });

  test('registra un usuario y crea una tarea con GPS del emulador', async () => {
    await screenshot(driver, '06-login-emulador');
    await click(driver, '.login-switch');
    await driver.pause(500);
    await fill('.login-form ion-input input', 0, 'emulador');
    await fill('.login-form ion-input input', 1, 'secreto123');

    const started = Date.now();
    await click(driver, '.login-btn');
    await waitFor('.task-form', 'el formulario de tareas', 90_000);
    const registerMs = Date.now() - started;

    await fill('.task-form ion-input input', 0, 'Tarea nativa');
    await fill('.task-form ion-textarea textarea', 0, 'Verificada en el emulador');

    const saveStarted = Date.now();
    await click(driver, '.primary-btn');
    await waitFor('.task-item', 'la tarea creada', 15_000);
    const saveMs = Date.now() - saveStarted;

    expect(await text('.task-item')).toContain('Tarea nativa');
    await driver.waitUntil(async () => await driver.$('.task-location').isExisting(), {
      timeout: 30_000,
      timeoutMsg: 'No aparecieron las coordenadas del GPS',
    });
    // El texto de las coordenadas está dentro de un enlace; el valor está en el href.
    expect(await driver.$('.task-location').getAttribute('href')).toContain('-33.4489');
    await screenshot(driver, '01-tarea-en-emulador');
    console.info(`registro: ${registerMs} ms · guardado: ${saveMs} ms`);
  }, 240_000);

  test('cifra las tareas en el almacenamiento del dispositivo', async () => {
    await driver.switchContext('NATIVE_APP');
    const prefs = adb(['shell', 'run-as', 'com.example.todolist', 'cat', 'shared_prefs/CapacitorStorage.xml']);
    await switchToWeb(driver);

    expect(prefs).toContain('todo:vault:emulador');
    expect(prefs).not.toContain('Tarea nativa');
    expect(prefs).not.toContain('secreto123');
  });

  test('importa tareas desde la API externa', async () => {
    await clickByText(driver, 'Importar desde API');
    await driver.waitUntil(async () => (await driver.$('.task-item').getText()).includes('delectus aut autem'), {
      timeout: 30_000,
      timeoutMsg: 'No se importaron las tareas de la API',
    });
    await screenshot(driver, '02-importar-api');
  }, 120_000);

  test('muestra el menú lateral y el formulario de edición', async () => {
    await driver.execute(`document.querySelector('ion-menu').open()`);
    await driver.pause(900);
    await screenshot(driver, '07-menu-emulador');
    await driver.execute(`document.querySelector('ion-menu').close()`);
    await driver.pause(500);

    await driver.execute(`document.querySelector('.task-item .icon-btn').shadowRoot.querySelector('button').click()`);
    await driver.pause(700);
    expect(await text('.form-title')).toBe('Editar tarea');
    await screenshot(driver, '08-editar-tarea');
    await click(driver, '.ghost-btn');
  }, 120_000);

  test('bloquea la bóveda al reiniciar y la desbloquea con la contraseña', async () => {
    await driver.switchContext('NATIVE_APP');
    await driver.terminateApp('com.example.todolist');
    await driver.activateApp('com.example.todolist');
    await switchToWeb(driver);

    await waitFor('.login-card', 'la pantalla de ingreso', 30_000);
    expect(await text('.login-lead')).toContain('desbloquear la bóveda cifrada');

    await fill('.login-form ion-input input', 1, 'secreto123');
    await click(driver, '.login-btn');
    const titles = async (): Promise<string> => {
      const items = await driver.$$('.task-item');
      const values: string[] = [];
      // textContent funciona aunque la tarea quede fuera de pantalla.
      for (const item of items) values.push(String(await item.getProperty('textContent')));
      return values.join('\n');
    };

    await driver.waitUntil(async () => (await titles()).includes('Tarea nativa'), {
      timeout: 60_000,
      timeoutMsg: 'No se descifraron las tareas',
    });
    await screenshot(driver, '03-boveda-desbloqueada');
  }, 240_000);

  test('sin errores fatales en logcat durante el recorrido', async () => {
    await driver.switchContext('NATIVE_APP');
    const logcat = appLogcat();

    expect(logcat).not.toMatch(/FATAL EXCEPTION|ANR in com\.example\.todolist/);
    expect(logcat).toContain('Capacitor/Console');
  });
});
