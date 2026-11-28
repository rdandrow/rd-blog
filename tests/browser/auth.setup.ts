import { test as setup } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { authFile, ROLE } from './support/page';

// Logs in once per run as BROWSER_ROLE through the real login and 2FA challenge pages,
// then saves the session for the checks. browser-user.php creates the user with a
// known TOTP secret, so no authenticator app is needed.
setup('log in', async ({ page }) => {
    setup.skip(ROLE === 'guest', 'guest checks need no login');

    const output = execFileSync(
        'php',
        ['tests/browser/support/browser-user.php', ROLE],
        {
            encoding: 'utf8',
        },
    );
    const { email, password, otp } = JSON.parse(
        output.trim().split('\n').pop() ?? '{}',
    );

    await page.goto('/login');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    await page.locator('[data-test="login-button"]').click();

    await page.waitForURL('**/two-factor-challenge');
    await page.getByRole('textbox', { name: 'pin input 1 of 6' }).click();
    await page.keyboard.type(otp);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.waitForURL(
        (url) => !/^\/(login|two-factor-challenge)/.test(url.pathname),
    );

    await page.context().storageState({ path: authFile(ROLE) });
});
