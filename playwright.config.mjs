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
        // 400% zoom on a 1280px screen: content must reflow without horizontal scrolling (WCAG 1.4.10).
        { name: 'reflow-320', testMatch: 'pages.spec.mjs', use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 640 } } },
        // Safari's engine, opt-in (needs `npx playwright install webkit`): E2E_WEBKIT=1 or `make e2e-webkit`.
        ...(process.env.E2E_WEBKIT
            ? [
                  { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 }, colorScheme: 'light' } },
                  { name: 'mobile-safari', use: { ...devices['iPhone 15'], colorScheme: 'light' } },
              ]
            : []),
    ],
});
