import { spawn, type ChildProcess } from 'node:child_process';

const APPIUM_URL = 'http://127.0.0.1:4723';
const APPIUM_ARGS = ['appium', '--port', '4723', '--base-path', '/', '--address', '127.0.0.1'];

const waitForServer = async (timeoutMs = 60_000): Promise<boolean> => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(`${APPIUM_URL}/status`);
      if (response.ok) return true;
    } catch {
      // El servidor todavía no levanta.
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  return false;
};

export default async function setup(): Promise<() => Promise<void>> {
  if (!process.env.ANDROID_HOME) {
    throw new Error('Define ANDROID_HOME con el SDK de Android antes de correr las pruebas.');
  }
  if (await waitForServer(2_000)) return async () => undefined;

  const server: ChildProcess = spawn('npx', APPIUM_ARGS, {
    env: { ...process.env, ANDROID_HOME: process.env.ANDROID_HOME },
    stdio: 'ignore',
    detached: true,
  });
  server.unref();

  if (!(await waitForServer())) {
    server.kill();
    throw new Error('Appium no respondió en 60 s. Revisa ANDROID_HOME y el emulador.');
  }

  return async () => {
    server?.kill();
  };
}
