import type { Page } from '@playwright/test';

export type Role = 'guest' | 'member' | 'admin' | 'master_admin';

export const OUT = process.env.BROWSER_OUT ?? 'test-results/browser';

/** The role to check as. `guest` skips login. */
export const ROLE = (process.env.BROWSER_ROLE ?? 'guest') as Role;

/** Saved login state for a role, written by auth.setup.ts. */
export const authFile = (role: Role) => `${OUT}/.auth/${role}.json`;

/** Use as `test.use({ storageState: storageFor(ROLE) })`. */
export const storageFor = (role: Role) =>
    role === 'guest' ? { cookies: [], origins: [] } : authFile(role);

export const VARIANTS = [
    {
        name: 'desktop-light',
        viewport: { width: 1280, height: 800 },
        colorScheme: 'light',
    },
    {
        name: 'desktop-dark',
        viewport: { width: 1280, height: 800 },
        colorScheme: 'dark',
    },
    {
        name: 'phone-light',
        viewport: { width: 390, height: 844 },
        colorScheme: 'light',
    },
    {
        name: 'phone-dark',
        viewport: { width: 390, height: 844 },
        colorScheme: 'dark',
    },
] as const;

export type Variant = (typeof VARIANTS)[number];

/**
 * Starts collecting console errors, uncaught page errors, failed requests, and 4xx/5xx
 * responses. Call it before `page.goto`, and assert the returned array is empty at the
 * end of the check.
 */
export function watchPage(page: Page): string[] {
    const problems: string[] = [];
    page.on('console', (message) => {
        if (message.type() === 'error')
            problems.push(`console error: ${message.text()}`);
    });
    page.on('pageerror', (error) =>
        problems.push(`page error: ${error.message}`),
    );
    page.on('requestfailed', (request) => {
        const reason = request.failure()?.errorText ?? '';
        // Cancelled on purpose: Inertia aborts superseded visits and prefetches, and
        // the browser aborts loads when a page navigates. Not a failure.
        if (reason.includes('ERR_ABORTED')) return;
        problems.push(`request failed: ${request.url()} (${reason})`);
    });
    page.on('response', (response) => {
        if (response.status() >= 400)
            problems.push(`HTTP ${response.status()}: ${response.url()}`);
    });
    return problems;
}

/** Applies a viewport and color scheme. The app follows the system scheme by default. */
export async function applyVariant(
    page: Page,
    variant: Variant,
): Promise<void> {
    await page.setViewportSize(variant.viewport);
    await page.emulateMedia({ colorScheme: variant.colorScheme });
}

/** Waits until requests and web fonts are done, so a screenshot shows the final page. */
export async function settle(page: Page): Promise<void> {
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => document.fonts.ready);
}

/** `/blog/my-post` → `blog-my-post`; `/` → `home`. */
export const slug = (path: string) =>
    path.replace(/^\/+|\/+$/g, '').replace(/[^a-z0-9]+/gi, '-') || 'home';
