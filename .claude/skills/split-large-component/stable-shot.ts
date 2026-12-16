// Copy into a scratch check (tests/browser/_scratch-<name>.check.ts) for pages a plain
// full-page screenshot can't capture the same way twice: canvas charts, and text that
// changes between two runs a minute apart.
//
//   await stableShot(page, `${process.env.SHOT_DIR}/${name}.png`, ['Updated:']);
//
// Take the "before" shots with BROWSER_BASE_URL on the develop worktree and SHOT_DIR
// on one directory, the "after" shots on another, then run pixdiff.mjs on the two.
import { expect, type Page } from '@playwright/test';

export async function stableShot(
    page: Page,
    path: string,
    hideTextStartingWith: string[] = [],
): Promise<void> {
    // A full-page shot resizes the window, and Chart.js redraws on every resize, so
    // two full-page shots of a chart never match. Make the window as tall as the
    // page once, then take plain shots.
    const height = await page.evaluate(() =>
        Math.max(
            document.documentElement.scrollHeight,
            ...[...document.querySelectorAll('*')].map((e) => e.scrollHeight),
        ),
    );
    await page.setViewportSize({ width: page.viewportSize()!.width, height });

    // Hide, don't mask: count what was hidden, so a prefix that matches nothing fails
    // here instead of leaving the text in the shot.
    for (const prefix of hideTextStartingWith) {
        const hidden = await page.evaluate((prefix) => {
            const found = [
                ...document.querySelectorAll('p, span, time'),
            ].filter((el) =>
                el.textContent!.trim().startsWith(prefix),
            ) as HTMLElement[];
            found.forEach((el) => (el.style.visibility = 'hidden'));
            return found.length;
        }, prefix);
        expect(hidden, `elements starting with "${prefix}"`).toBeGreaterThan(0);
    }

    // Canvas animations ignore `animations: 'disabled'`. Wait until two shots match.
    const options = { animations: 'disabled' as const };
    let last = await page.screenshot(options);
    await expect
        .poll(
            async () => {
                const next = await page.screenshot(options);
                const same = next.equals(last);
                last = next;
                return same;
            },
            { timeout: 15000, intervals: [400] },
        )
        .toBe(true);
    await page.screenshot({ ...options, path });
}
