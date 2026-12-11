import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { remote, type Browser } from 'webdriverio';

export const APP_ID = 'com.example.todolist';
const ADB = process.env.ADB ?? `${process.env.ANDROID_HOME}/platform-tools/adb`;
/** El comando `emu` habla con el puerto de consola del emulador, que vive en el host. */
const ADB_EMU = process.env.ADB_EMU ?? ADB;
/** Serial que usa el host para llegar al emulador con `adb emu` (en Windows: emulator-5554). */
const EMU_SERIAL = process.env.ADB_EMU_SERIAL ?? 'emulator-5554';
/** Serial del emulador; en WSL suele ser la IP del host con el proxy de `scripts/adb-proxy.mjs`. */
const SERIAL = process.env.ANDROID_SERIAL;
const CHROMEDRIVER = process.env.CHROMEDRIVER;

const adbArgs = (args: string[]): string[] => [...(SERIAL ? ['-s', SERIAL] : []), ...args];

export const adb = (args: string[]): string => execFileSync(ADB, adbArgs(args), { encoding: 'utf8' });

const adbQuiet = (args: string[]): string => spawnSync(ADB, adbArgs(args), { encoding: 'utf8' }).stdout ?? '';

export const openSession = async (): Promise<Browser> => {
  adbQuiet(['shell', 'pm', 'clear', APP_ID]);
  for (const permission of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'CAMERA', 'READ_MEDIA_IMAGES']) {
    adbQuiet(['shell', 'pm', 'grant', APP_ID, `android.permission.${permission}`]);
  }
  adbQuiet(['shell', 'settings', 'put', 'global', 'window_animation_scale', '0']);
  adbQuiet(['shell', 'settings', 'put', 'global', 'transition_animation_scale', '0']);
  adbQuiet(['shell', 'settings', 'put', 'global', 'animator_duration_scale', '0']);
  execFileSync(ADB_EMU, ['-s', EMU_SERIAL, 'emu', 'geo', 'fix', '-70.6693', '-33.4489'], {
    encoding: 'utf8',
  });

  return remote({
    hostname: '127.0.0.1',
    port: 4723,
    path: '/',
    logLevel: 'error',
    capabilities: {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:appPackage': APP_ID,
      'appium:appActivity': '.MainActivity',
      'appium:noReset': true,
      'appium:autoGrantPermissions': true,
      'appium:newCommandTimeout': 240,
      'appium:uiautomator2ServerLaunchTimeout': 120_000,
      'appium:uiautomator2ServerInstallTimeout': 120_000,
      ...(SERIAL ? { 'appium:udid': SERIAL } : {}),
      ...(CHROMEDRIVER ? { 'appium:chromedriverExecutable': CHROMEDRIVER } : {}),
    },
  });
};

/** Entra al WebView del Capacitor para poder usar selectores del DOM. */
export const switchToWeb = async (driver: Browser): Promise<void> => {
  // Al reiniciar la app, el id del contexto cambia mientras el WebView recarga.
  await driver.waitUntil(
    async () => {
      const webview = (await driver.getContexts()).find((context) => String(context).startsWith('WEBVIEW'));
      if (!webview) return false;
      try {
        await driver.switchContext(String(webview));
        return true;
      } catch {
        return false;
      }
    },
    { timeout: 60_000, interval: 500, timeoutMsg: 'El WebView no quedó disponible' },
  );
};

/** Ionic renderiza el botón real dentro del shadow DOM del componente. */
export const click = async (driver: Browser, selector: string): Promise<void> => {
  await driver.execute(
    `const host = document.querySelector(arguments[0]);
     const target = host.shadowRoot?.querySelector('button') ?? host.querySelector('button');
     (target ?? host).click();`,
    selector,
  );
  await driver.pause(400);
};

export const clickByText = async (driver: Browser, text: string): Promise<void> => {
  await driver.execute(
    `const host = [...document.querySelectorAll('ion-button')]
       .find((button) => button.textContent.includes(arguments[0]));
     if (!host) throw new Error('Botón no encontrado: ' + arguments[0]);
     const target = host.shadowRoot?.querySelector('button') ?? host;
     target.click();`,
    text,
  );
  await driver.pause(400);
};

export const screenshot = async (driver: Browser, name: string): Promise<void> => {
  const suffix = process.env.SCREENSHOT_SUFFIX ? `-${process.env.SCREENSHOT_SUFFIX}` : '';
  mkdirSync('docs/screenshots/eva3', { recursive: true });

  await driver.switchContext('NATIVE_APP');
  await driver.hideKeyboard().catch(() => undefined);
  await driver.pause(800);
  writeFileSync(`docs/screenshots/eva3/${name}${suffix}.png`, Buffer.from(await driver.takeScreenshot(), 'base64'));
  await switchToWeb(driver);
};

export const appLogcat = (): string => {
  const pid = adbQuiet(['shell', 'pidof', APP_ID]).trim();
  return adbQuiet(['logcat', '-d', ...(pid ? ['--pid', pid] : [])]);
};
