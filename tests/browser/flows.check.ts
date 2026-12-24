import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { ROLE, settle, storageFor, watchPage } from './support/page';

// Drives the real client-server flows. The Vitest page tests mock @inertiajs/vue3, so
// they can't see a change in how it sends requests, reports errors, times form state, or
// stores history. Run this for an upgrade of Inertia, Vite, Vue, or Laravel:
//
//   BROWSER_FLOWS=1 BROWSER_ROLE=member npx playwright test flows.check
//   BROWSER_FLOWS=1 BROWSER_ROLE=admin  npx playwright test flows.check
//
// It writes to the dev database and deletes what it made. BROWSER_FLOWS keeps it out of a
// run of every check: it ends the login they share.
const data = (...args: string[]) =>
    execFileSync('php', ['tests/browser/support/flow-data.php', ...args], {
        encoding: 'utf8',
    })
        .trim()
        .split('\n')
        .pop() ?? '';

const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64',
);
const image = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

/** Outside image hosts are flaky, and /storage needs `php artisan storage:link`. */
const stubImages = (page: Page) =>
    page.route(
        /images\.unsplash\.com|picsum\.photos|\/storage\/blog-images\//,
        (route) => route.fulfill({ contentType: 'image/png', body: PNG }),
    );

const guest = { storageState: { cookies: [], origins: [] } };
let slug = '';

// In order, in one worker: the checks share a login, data, and one cleanup.
test.describe.configure({ mode: 'default' });
test.skip(
    !process.env.BROWSER_FLOWS || ROLE === 'guest',
    'set BROWSER_FLOWS=1, and BROWSER_ROLE to member or admin',
);
test.use({ storageState: storageFor(ROLE) });
test.beforeAll(() => {
    slug = data('slug');
});
test.afterAll(() => {
    data('cleanup');
});

test('a guest pages through the blog without full page loads', async ({
    browser,
}) => {
    const context = await browser.newContext(guest);
    const page = await context.newPage();
    const problems = watchPage(page);
    await stubImages(page);
    await page.goto('/blog');
    await expect(page).toHaveTitle(/^Blog/);
    await expect(page.locator('head title')).toHaveCount(1);

    let documents = 0;
    page.on('request', (request) => {
        if (request.resourceType() === 'document') documents++;
    });
    await page.getByRole('link', { name: /next/i }).first().click();
    await expect(page).toHaveURL(/page=2/);
    await page.goBack();
    await expect(page).toHaveURL(/\/blog$/);
    expect(documents).toBe(0);
    expect(problems).toEqual([]);
    await context.close();
});

test('comments and likes', async ({ page }) => {
    const problems = watchPage(page);
    await stubImages(page);
    page.on('dialog', (dialog) => dialog.accept());
    await page.goto(`/blog/${slug}`);

    const text = `Browser flow ${Date.now()}`;
    await page.locator('#comment').fill(text);
    await page.getByRole('button', { name: 'Post Comment' }).click();
    const comment = page.getByText(text);
    await expect(comment).toBeVisible();
    await expect(page.locator('#comment')).toHaveValue('');

    const like = page.getByRole('button', { name: /\d+ Likes?/ });
    const before = await like.innerText();
    await like.click();
    await expect(like).not.toHaveText(before);
    await like.click();
    await expect(like).toHaveText(before);

    // This comment's own Delete: an admin sees one on everybody's comments.
    await page
        .locator('div.rounded-lg')
        .filter({ has: comment })
        .last()
        .getByRole('button', { name: 'Delete' })
        .click();
    await expect(comment).toHaveCount(0);
    expect(problems).toEqual([]);
});

test('a rejected form shows its errors and can be sent again', async ({
    page,
}) => {
    const problems = watchPage(page);
    await page.goto('/settings/password');
    await page.locator('#current_password').fill('not-my-password');
    await page.locator('#password').fill('short');
    await page.locator('#password_confirmation').fill('short');
    const save = page.locator('[data-test="update-password-button"]');
    await save.click();
    await expect(page.getByText(/password is incorrect/i)).toBeVisible();
    await expect(page.locator('#current_password')).toHaveValue('');
    await expect(save).toBeEnabled();
    expect(problems).toEqual([]);
});

test('an admin creates and edits a post with image uploads', async ({
    page,
}) => {
    test.skip(ROLE === 'member', 'members have no admin pages');
    const problems = watchPage(page);
    await stubImages(page);

    const openDraft = async () => {
        await page.goto('/admin/blog-posts/drafts');
        // By id: the list can hold the developer's own drafts too.
        await page
            .locator(`a[href$="/blog-posts/${data('post-id')}/edit"]`)
            .click();
        await expect(page).toHaveURL(/\/edit$/);
    };
    const chooseFile = async (name: string) => {
        await page.getByRole('radio', { name: /upload/i }).check();
        await page.locator('#featured_image_file').setInputFiles(image(name));
    };
    const update = async () => {
        await page.getByRole('button', { name: 'Update Post' }).click();
        await expect(page).not.toHaveURL(/\/edit$/);
    };
    const expectImage = async (name: string) => {
        await page.goto(`/admin/blog-posts/${data('post-id')}`);
        await expect(
            page.locator(`img[src^="/storage/blog-images/"][src$="_${name}"]`),
        ).toBeVisible();
    };

    await page.goto('/admin/blog-posts/create');
    await page.locator('#title').fill('Browser flow post');
    await page.locator('#excerpt').fill('An excerpt');
    // A full page load puts this inside a <script> element.
    await page
        .locator('textarea')
        .last()
        .fill('Text with </script> and <!--<script> in it. '.repeat(5));
    await chooseFile('first.png');
    await page.getByRole('button', { name: 'Create Post' }).click();
    await expect(page).not.toHaveURL(/\/create$/);
    await expectImage('first.png');

    await openDraft();
    await expect(page.locator('#title')).toHaveValue('Browser flow post');
    await page.locator('#title').fill('Browser flow post, edited');
    await update();

    await openDraft();
    await chooseFile('second.png');
    await update();
    await expectImage('second.png');
    await expect(
        page.getByText('Browser flow post, edited').first(),
    ).toBeVisible();
    expect(problems).toEqual([]);
});

test('2FA setup keeps its secrets out of browser history', async ({
    browser,
}) => {
    const { email, password } = JSON.parse(data('new-member'));
    const context = await browser.newContext(guest);
    const page = await context.newPage();
    const problems = watchPage(page);
    await stubImages(page);
    // Inertia stores an encrypted page as an ArrayBuffer, a readable one as an object.
    const historyIsEncrypted = () =>
        page.evaluate(() => history.state?.page instanceof ArrayBuffer);

    await page.goto('/login');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.locator('[data-test="login-button"]').click();
    await page.getByRole('button', { name: 'Begin Setup' }).click();
    const secret = await page.locator('code').first().innerText();
    await expect.poll(historyIsEncrypted).toBe(true);

    await page.getByRole('button', { name: "I've Added the Account" }).click();
    const verify = page.getByRole('button', { name: /Verify/ });
    await page.locator('#code').fill('000000');
    await verify.click();
    await expect(page.getByText(/invalid/i)).toBeVisible();
    await expect(page.locator('#code')).toHaveValue('');
    await page.locator('#code').fill(data('otp', secret.trim()));
    await verify.click();

    await expect(
        page.getByRole('heading', { name: 'Save Recovery Codes' }),
    ).toBeVisible();
    const recoveryCode = await page.locator('code').first().innerText();
    await expect.poll(historyIsEncrypted).toBe(true);
    await page.getByRole('button', { name: "I've Saved" }).click();
    await expect(page).not.toHaveURL(/two-factor/);
    await settle(page);

    // The key is gone, so Back asks the server, which moves on from the setup page.
    await page.goBack();
    await expect(page).not.toHaveURL(/two-factor/);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('body')).not.toContainText(recoveryCode);
    await expect(page.locator('body')).not.toContainText(secret.trim());
    expect(problems).toEqual([]);
    await context.close();
});

test('a server error opens a dialog', async ({ page }) => {
    await stubImages(page);
    await page.goto(`/blog/${slug}`);
    await page.route('**/like', (route) =>
        route.fulfill({
            status: 500,
            contentType: 'text/html',
            body: '<h1>Server says no</h1>',
        }),
    );
    await page.getByRole('button', { name: /\d+ Likes?/ }).click();
    const dialog = page.locator('dialog');
    await expect(
        dialog.locator('iframe').contentFrame().getByText('Server says no'),
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
});

// Last: it ends the login the other checks share.
test('logging out', async ({ page }) => {
    const problems = watchPage(page);
    // Members get the public header's menu, admins the sidebar's.
    await page.goto(
        ROLE === 'member' ? '/settings/profile' : '/admin/dashboard',
    );
    await page.getByRole('button', { name: /Browser Check/ }).click();
    await page
        .getByRole('button', { name: /sign out/i })
        .or(page.getByRole('menuitem', { name: /log out/i }))
        .click();
    await expect(page).not.toHaveURL(/\/(settings|admin)\//);
    await page.goto('/settings/profile');
    await expect(page).toHaveURL(/\/login$/);
    expect(problems).toEqual([]);
});
