import { expect, test } from '@playwright/test';
import {
    applyVariant,
    OUT,
    ROLE,
    settle,
    slug,
    storageFor,
    VARIANTS,
    watchPage,
} from './support/page';

// Loads each page in BROWSER_PATHS at desktop and phone width, in light and dark mode.
// Every load fails on console errors, page errors, failed requests, 4xx/5xx responses,
// or an unexpected redirect.
//
// BROWSER_PATHS    space- or comma-separated paths (default "/ /blog")
// BROWSER_ROLE     guest (default), member, admin, or master_admin
// BROWSER_COMPARE  unset: save screenshots to $BROWSER_OUT/shots for viewing.
//                  set: compare against the baseline (create it with --update-snapshots).
// BROWSER_FULL_PAGE  0 = capture only the first screen. Long full-page shots get scaled
//                  down hard when viewed, so use 0 to read details.
const paths = (process.env.BROWSER_PATHS ?? '/ /blog')
    .split(/[\s,]+/)
    .filter(Boolean);
const compare = Boolean(process.env.BROWSER_COMPARE);
const fullPage = process.env.BROWSER_FULL_PAGE !== '0';

test.use({ storageState: storageFor(ROLE) });

for (const path of paths) {
    for (const variant of VARIANTS) {
        test(`${ROLE} ${path} ${variant.name}`, async ({ page }) => {
            const problems = watchPage(page);
            await applyVariant(page, variant);

            const response = await page.goto(path);
            expect(response, `no response for ${path}`).not.toBeNull();
            expect(response!.status(), `HTTP status for ${path}`).toBeLessThan(
                400,
            );
            await settle(page);
            // After settle, so a client-side (Inertia) redirect is caught too.
            expect(new URL(page.url()).pathname, `${path} redirected`).toBe(
                new URL(path, page.url()).pathname,
            );

            const name = `${ROLE}-${slug(path)}-${variant.name}.png`;
            if (compare) {
                await expect(page).toHaveScreenshot(name, { fullPage });
            } else {
                await page.screenshot({
                    path: `${OUT}/shots/${name}`,
                    fullPage,
                    animations: 'disabled',
                });
            }

            expect(
                problems,
                'console errors, page errors, or failed requests',
            ).toEqual([]);
        });
    }
}
