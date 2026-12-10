import { chromium, type Browser, type Page } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { remote, type Browser as AppiumBrowser } from 'webdriverio';

export const APP_ID = 'com.example.todolist';
const DEVTOOLS_PORT = Number(process.env.WEBVIEW_PORT ?? 9222);
/** En WSL el adb vive en Windows; en una máquina normal se omite. */
const ADB_HOST = process.env.ANDROID_ADB_HOST;
const ADB = process.env.ADB ?? `${process.env.ANDROID_HOME}/platform-tools/adb`;
/** El comando `emu` habla con el puerto de consola del emulador, que vive en el host. */
const ADB_EMU = process.env.ADB_EMU ?? ADB;
/** Permite elegir el emulador cuando hay más de uno encendido. */
const SERIAL = process.env.ANDROID_SERIAL;

const adbArgs = (args: string[]): string[] => [
  ...(ADB_HOST ? ['-H', ADB_HOST] : []),
  ...(SERIAL ? ['-s', SERIAL] : []),
  ...args,
];

export const adb = (args: string[]): string => execFileSync(ADB, adbArgs(args), { encoding: 'utf8' });

const adbBinary = (args: string[]): Buffer => execFileSync(ADB, adbArgs(args));

const adbQuiet = (args: string[]): string => spawnSync(ADB, adbArgs(args), { encoding: 'utf8' }).stdout ?? '';

export const screenshot = (name: string): void => {
  const suffix = process.env.SCREENSHOT_SUFFIX ? `-${process.env.SCREENSHOT_SUFFIX}` : '';
  mkdirSync('docs/screenshots/eva3', { recursive: true });
  writeFileSync(`docs/screenshots/eva3/${name}${suffix}.png`, adbBinary(['exec-out', 'screencap', '-p']));
};

const waitForWebview = async (timeoutMs = 60_000): Promise<string> => {
  const started = Date.now();

  while (Date.now() - started < timeoutMs) {
    const pid = adbQuiet(['shell', 'pidof', APP_ID]).trim();
    if (pid) {
      const sockets = adb(['shell', 'cat', '/proc/net/unix'])
        .split('\n')
        .map((line) => (line.trim().split(' ').pop() ?? '').replace(/^@/, ''))
        .filter((socket) => socket.includes('webview_devtools_remote'));

      const socket = sockets.find((name) => name.endsWith(`_${pid}`)) ?? sockets[0];
      if (socket) {
        adb(['forward', `tcp:${DEVTOOLS_PORT}`, `localabstract:${socket}`]);
        return pid;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  throw new Error('No se encontró el socket de depuración del WebView.');
};

const cdpEndpoint = async (): Promise<string> => {
  const host = ADB_HOST ?? '127.0.0.1';
  const response = await fetch(`http://${host}:${DEVTOOLS_PORT}/json/version`);
  const info = (await response.json()) as { webSocketDebuggerUrl: string };
  return info.webSocketDebuggerUrl;
};

export interface Session {
  appium: AppiumBrowser;
  browser: Browser;
  page: Page;
}

export const openSession = async (): Promise<Session> => {
  adb(['shell', 'pm', 'clear', APP_ID]);
  for (const permission of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'CAMERA', 'READ_MEDIA_IMAGES']) {
    adb(['shell', 'pm', 'grant', APP_ID, `android.permission.${permission}`]);
  }
  execFileSync(ADB_EMU, [...(SERIAL ? ['-s', SERIAL] : []), 'emu', 'geo', 'fix', '-70.6693', '-33.4489'], {
    encoding: 'utf8',
  });
  const appium = await remote({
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
      ...(SERIAL ? { 'appium:udid': SERIAL } : {}),
      ...(ADB_HOST ? { 'appium:remoteAdbHost': ADB_HOST, 'appium:adbPort': 5037 } : {}),
    },
  });

  await waitForWebview();
  const browser = await chromium.connectOverCDP(await cdpEndpoint(), { noDefaults: true });
  const page = browser.contexts()[0].pages()[0];
  await page.locator('.login-card, .task-form').first().waitFor({ timeout: 60_000 });

  return { appium, browser, page };
};

/** Reinicia la app de verdad (proceso nuevo), como al volver a abrirla en el teléfono. */
export const restartApp = async (session: Session): Promise<Page> => {
  await session.browser.close();
  adb(['shell', 'am', 'force-stop', APP_ID]);
  adb(['shell', 'am', 'start', '-n', `${APP_ID}/.MainActivity`]);

  await waitForWebview();
  session.browser = await chromium.connectOverCDP(await cdpEndpoint(), { noDefaults: true });
  const page = session.browser.contexts()[0].pages()[0];
  await page.locator('.login-card, .task-form').first().waitFor({ timeout: 60_000 });
  return page;
};

export const closeSession = async (session?: Session): Promise<void> => {
  await session?.browser?.close().catch(() => undefined);
  await session?.appium?.deleteSession().catch(() => undefined);
};

/** logcat del proceso de la app, sin ruido del sistema. */
export const appLogcat = (): string => {
  const pid = adbQuiet(['shell', 'pidof', APP_ID]).trim();
  return adbQuiet(['logcat', '-d', ...(pid ? ['--pid', pid] : [])]);
};
