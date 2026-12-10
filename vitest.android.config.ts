import { defineConfig } from 'vitest/config';

// Pruebas sobre el emulador Android real: Appium maneja la app nativa y
// Playwright se conecta al WebView por CDP para interactuar con la interfaz.
export default defineConfig({
  test: {
    include: ['e2e-android/**/*.spec.ts'],
    environment: 'node',
    testTimeout: 180_000,
    hookTimeout: 240_000,
    fileParallelism: false,
    pool: 'forks',
    maxWorkers: 1,
    globalSetup: ['./e2e-android/global-setup.ts'],
  },
});
