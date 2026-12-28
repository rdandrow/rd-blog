import { defineConfig, devices } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Browser checks for local verification (`kit-browser:browser-check`). They are not a CI
// suite yet: they run against an app you've already started with `composer dev` (see
// `kit-dev:run-locally`) and its seeded dev database, so there's no `webServer` here.
//
// BROWSER_BASE_URL     app to check (default http://127.0.0.1:8000)
// BROWSER_OUT          where screenshots and baselines go (default test-results/browser)
// BROWSER_ALLOW_BUILD  1 = allow checking this checkout's app from public/build (no Vite)
const baseURL = process.env.BROWSER_BASE_URL ?? 'http://127.0.0.1:8000';
const out = process.env.BROWSER_OUT ?? 'test-results/browser';

// Without a live Vite server, Laravel serves the last `npm run build` instead of the
// working tree, so a check silently tests stale code. It happened after `npm ci`
// stopped Vite, and every time Vitest ran (fixed in laravel-vite-plugin 3.2).
// Only this checkout's app on :8000 is guarded; a develop worktree on :8001 serves a
// build on purpose.
const isThisCheckout =
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(baseURL).hostname) &&
    new URL(baseURL).port === '8000';
if (isThisCheckout && process.env.BROWSER_ALLOW_BUILD !== '1') {
    const hotFile = join(import.meta.dirname, 'public', 'hot');
    const fix =
        'Restart `composer dev` and wait for public/hot (see kit-dev:run-locally), or set ' +
        'BROWSER_ALLOW_BUILD=1 if you built on purpose.';
    if (!existsSync(hotFile)) {
        throw new Error(
            `public/hot is missing, so :8000 is serving a stale public/build. ${fix}`,
        );
    }
    const viteUrl = readFileSync(hotFile, 'utf8').trim();
    const viteUp = await fetch(`${viteUrl}/@vite/client`, {
        signal: AbortSignal.timeout(3000),
    })
        .then((response) => response.ok)
        .catch(() => false);
    if (!viteUp) {
        throw new Error(
            `public/hot points at ${viteUrl}, but no Vite server answers there. ${fix}`,
        );
    }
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
