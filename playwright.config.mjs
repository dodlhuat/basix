import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 4173);

export default defineConfig({
    testDir: 'e2e',
    testMatch: '*.spec.mjs',
    outputDir: 'e2e/.output',
    fullyParallel: true,
    reporter: [['list'], ['html', { outputFolder: 'e2e/.report', open: 'never' }]],
    use: {
        baseURL: `http://127.0.0.1:${PORT}`,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    webServer: {
        command: 'node e2e/server.mjs',
        url: `http://127.0.0.1:${PORT}/docs/index.html`,
        reuseExistingServer: !process.env.CI,
    },
    projects: [
        { name: 'desktop-light', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, colorScheme: 'light' } },
        { name: 'desktop-dark', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 }, colorScheme: 'dark' } },
        { name: 'mobile', use: { ...devices['Pixel 7'], colorScheme: 'light' } },
    ],
});
