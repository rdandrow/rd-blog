import { defineConfig, devices } from '@playwright/test';

// Browser checks for local verification (the `browser-check` skill). They are not a CI
// suite yet: they run against an app you've already started with `composer dev` (see
// `run-locally`) and its seeded dev database, so there's no `webServer` here.
//
// BROWSER_BASE_URL  app to check (default http://127.0.0.1:8000)
// BROWSER_OUT       where screenshots and baselines go (default test-results/browser)
const baseURL = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:8000';
const out = process.env.BROWSER_OUT ?? 'test-results/browser';

export default defineConfig({
    testDir: './tests/browser',
    // `.check.ts`, not `.spec.ts` or `.test.ts`, so Vitest never picks these up.
    testMatch: /.*\.(check|setup)\.ts/,
    outputDir: `${out}/results`,
    snapshotPathTemplate: `${out}/baseline/{arg}{ext}`,
    fullyParallel: true,
    reporter: [['list']],
    use: {
        baseURL,
        trace: 'retain-on-failure',
    },
    expect: {
        toHaveScreenshot: {
            animations: 'disabled',
            caret: 'hide',
            maxDiffPixelRatio: 0.01,
        },
    },
    projects: [
        { name: 'setup', testMatch: /auth\.setup\.ts/ },
        {
            name: 'chromium',
            testMatch: /.*\.check\.ts/,
            dependencies: ['setup'],
            use: { ...devices['Desktop Chrome'] },
        },
    ],
});
