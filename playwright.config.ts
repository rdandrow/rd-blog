import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

// Browser checks for local verification (the `browser-check` skill). They are not a CI
// suite yet: they run against an app you've already started with `composer dev` (see
// `run-locally`) and its seeded dev database, so there's no `webServer` here.
//
// BROWSER_BASE_URL     app to check (default http://127.0.0.1:8000)
// BROWSER_OUT          where screenshots and baselines go (default test-results/browser)
// BROWSER_ALLOW_BUILD  1 = allow checking :8000 without Vite (from public/build)
const baseURL = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:8000';
const out = process.env.BROWSER_OUT ?? 'test-results/browser';

// Without public/hot, Laravel serves the last `npm run build` instead of the working
// tree, so a check silently tests stale code. This happened twice: once after `npm ci`
// stopped Vite, and once when the hot file disappeared while Vite kept running.
if (
    !process.env.BROWSER_BASE_URL &&
    !process.env.BROWSER_ALLOW_BUILD &&
    !existsSync('public/hot')
) {
    throw new Error(
        'public/hot is missing, so :8000 is serving a stale public/build, not your ' +
            'working tree. Restart `composer dev` and wait for public/hot ' +
            '(see run-locally), or set BROWSER_ALLOW_BUILD=1 if you built on purpose.',
    );
}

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
