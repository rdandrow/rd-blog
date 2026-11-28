---
name: browser-check
description: Drive rd-blog in a real browser (Playwright, Chromium) to see and verify pages - screenshots at desktop and phone width in light and dark mode, console and network errors, logged-in admin and member pages through the real 2FA login, scripted interactions (menus, dialogs, forms), before/after screenshot diffs against develop, and publishing screenshots to a PR as visual evidence. Use for any user-visible change, dependency PRs that touch UI or build tooling, and whenever "check it in the browser" or "does it look right" comes up.
---

Harness: `playwright.config.ts` and `tests/browser/`. These are local checks against an
app you started yourself, not a CI suite (that's roadmap Phase 4). Load `run-locally`
first: Postgres running, the dev database seeded, and `composer dev` serving :8000.

Browsers aren't installed by `npm ci`. Each Playwright version pins its own Chromium
build, so on a fresh clone, and after any `@playwright/test` bump, run:

```sh
npx playwright install chromium
```

A run that fails with "Executable doesn't exist at …/ms-playwright/chromium-…" means
that step was skipped.

Look at every screenshot you cite (Read the image). A passing run only proves there
were no errors; it doesn't prove the page looks right.

## 1. Check pages

```sh
BROWSER_PATHS="/ /blog /blog/<slug>" npx playwright test
BROWSER_ROLE=admin BROWSER_PATHS="/admin/dashboard /admin/blog-posts" npx playwright test
```

`tests/browser/pages.check.ts` loads each path at desktop (1280×800) and phone (390×844)
width, in light and dark mode. Each load fails on console errors, uncaught page errors,
failed requests, 4xx/5xx responses, or a redirect away from the path.

| Variable | Meaning |
|---|---|
| `BROWSER_PATHS` | Paths to check, space- or comma-separated (default `/ /blog`). Find real slugs with `php artisan tinker --execute 'echo App\Models\BlogPost::whereNotNull("published_at")->value("slug");'` |
| `BROWSER_ROLE` | `guest` (default), `member`, `admin`, or `master_admin` |
| `BROWSER_FULL_PAGE=0` | First screen only. Full-page shots of long pages (a post can be 12,000 px tall) are scaled down too far to read when viewed, so use this for details and full page for layout |
| `BROWSER_OUT` | Output directory (default `test-results/browser`, gitignored). Use the scratchpad for throwaway runs |
| `BROWSER_BASE_URL` | App to check (default `http://127.0.0.1:8000`) |
| `BROWSER_ALLOW_BUILD=1` | Allow checking :8000 when `public/hot` is missing. Without it, the config refuses to run, because Laravel would serve the last `npm run build` instead of your working tree |

Screenshots land in `$BROWSER_OUT/shots/<role>-<path>-<variant>.png`. Read the ones
that matter for the change, at least one light and one dark, one desktop and one phone.

**Logging in:** for any role other than guest, `auth.setup.ts` runs
`tests/browser/support/browser-user.php <role>`. It creates or refreshes
`browser-check-<role>@rd-blog.test` with a known TOTP secret and a fresh password,
then logs in through the real `/login` and 2FA challenge pages. It refuses to run
unless `APP_ENV=local`. Never use a person's account (such as `local-admin@example.com`)
for this.

These are real rows in the dev database. They show up in the admin users list,
author lists, and dashboard counts. A `browser-check-master_admin` row also counts
toward the "at least one master admin must remain" guard in
`UserManagementController`. Use `admin` or `member` unless the check needs a master
admin. Both baseline and branch runs see the same rows, so comparisons aren't
affected.

## 2. Scripted interactions

For anything beyond loading a page (opening a menu or dialog, submitting a form,
keyboard focus), write a scratch check: `tests/browser/_scratch-<name>.check.ts`. These
names are gitignored.

```ts
import { expect, test } from '@playwright/test';
import { applyVariant, OUT, ROLE, settle, storageFor, VARIANTS, watchPage } from './support/page';

test.use({ storageState: storageFor(ROLE) });

test('search opens on phone', async ({ page }) => {
    const problems = watchPage(page);
    await applyVariant(page, VARIANTS[2]); // phone-light
    await page.goto('/');
    await settle(page);
    await page.getByRole('button', { name: 'Open search' }).click();
    await expect(page.getByRole('textbox', { name: 'Search Posts' })).toBeVisible();
    await page.screenshot({ path: `${OUT}/shots/search-open-phone.png`, animations: 'disabled' });
    expect(problems).toEqual([]);
});
```

```sh
npx playwright test tests/browser/_scratch-search.check.ts
```

- Use role- and label-based locators (`getByRole`, `getByLabel`), or a `data-test`
  attribute. Don't guess names: the accessibility tree in `error-context.md` (next to
  a failure, under `$BROWSER_OUT/results/`) shows the real ones. For example, guests
  get no hamburger menu at phone width, and the search panel isn't a `dialog`.
- **Pass `animations: 'disabled'` to `page.screenshot`** after opening anything that
  slides or fades in. Without it, the shot is taken mid-transition, and the test
  passes while the screenshot shows the panel missing.
- Wait for state with web-first assertions (`toBeVisible`, `toHaveURL`). Never use
  `waitForTimeout`.
- Delete scratch checks when done. If one is worth keeping as a regression check, give
  it a real name and say so in the PR.

## 3. Compare against develop (before/after)

Use this for dependency PRs, CSS and layout changes, and refactors that shouldn't
change the look.

1. **Baseline from develop**, served from a throwaway worktree on :8001 with built
   assets. It uses the same dev database, so the data matches.
   ```sh
   W=<scratchpad>/wt-develop
   git worktree add $W develop
   cp .env $W/.env
   (cd $W && composer install -q && npm ci && php artisan wayfinder:generate --with-form \
     && npm run build && rm -f public/hot)
   ```
   **Never symlink `vendor/` into the worktree.** Composer's autoloader takes its
   base directory from `vendor/`'s real path, so a symlinked `vendor/` makes the
   "develop" server load the branch's `app/` classes. Every backend change would then
   look identical before and after. `composer install` from the cache takes seconds.

   Start `php artisan serve --port=8001` from `$W` (Bash `run_in_background`), and wait
   until `curl -sf http://127.0.0.1:8001/` succeeds.
   ```sh
   BROWSER_BASE_URL=http://127.0.0.1:8001 BROWSER_COMPARE=1 BROWSER_OUT=<scratchpad>/cmp \
     BROWSER_PATHS="..." npx playwright test --update-snapshots=all
   ```
2. **Compare the branch** (:8000, the same `BROWSER_OUT` and paths, no update flag):
   ```sh
   BROWSER_COMPARE=1 BROWSER_OUT=<scratchpad>/cmp BROWSER_PATHS="..." npx playwright test
   ```
   A failure writes `-expected.png`, `-actual.png`, and `-diff.png` (changes in red)
   under `<scratchpad>/cmp/results/`. Read the diff. Then decide whether each
   difference is intended, a regression to fix, or noise.
3. **Clean up:** stop the :8001 server (the background task you started), then run
   `git worktree remove --force $W`.

Noise to expect: chart animations, "Updated: <time>" stamps, and relative dates.
`maxDiffPixelRatio` is 1%. Don't raise it to get a pass. Mask the element instead
(`toHaveScreenshot(name, { mask: [page.getByText(/Updated:/)] })` in a scratch check).

Vite dev mode and a production build render the same CSS, but the dev server injects
its client. For a strict comparison, serve the branch from a build as well: stop
`composer dev` (stopping only Vite takes the whole stack down via `--kill-others`), run
`npm run build`, start `php artisan serve` on its own in the background, then run with
`BROWSER_ALLOW_BUILD=1`.

The config refuses to check :8000 unless `public/hot` exists and the Vite server it
names answers. If a check still fails in a way your edit should have fixed, confirm the
page HTML contains `@vite/client`. Before `vite.config.ts` gave Vitest its own hot
file, every `npm run test:run` deleted `public/hot` while Vite kept running.

## 4. Visual evidence on a PR

For user-visible changes, put screenshots in the PR: before/after pairs, or the
relevant variants. Only do this once the user has approved pushing the PR.

```sh
tests/browser/support/publish-shots.sh <pr-number> $BROWSER_OUT/shots/<file>.png ...
```

The script puts the images in a **secret gist for that PR** (described as
"Screenshots for <owner>/<repo>#<n>", from `gh repo view`), and prints Markdown image
links. Running it again for the same PR adds to the same gist. A gist is its own git
repo, so nothing is committed to rd-blog and clones don't download any images.
- **Don't** commit screenshots to this repo, on any branch. A `pr-screenshots` branch
  was tried and removed, because every clone downloaded it and its history only grew.
- GitHub has no API for PR attachments (drag-and-drop uploads only work in the web
  editor). That's why images go to a gist.
- Links are pinned to the gist revision just pushed (`/raw/<sha>/<name>`), so a later
  edit to the gist can't change what reviewers saw.
- PNGs are converted to JPEG. Names may contain only letters, digits, `.`, `_` and `-`.
  The script refuses a name already in the PR's gist (case-insensitively), and refuses
  `README.md`.
- If a run fails after creating a new gist, it deletes that gist.
- Git operations use `gh auth git-credential` for that command only; the user's git
  config isn't changed.
- It assumes one person publishes per PR at a time. Concurrent runs, or a second
  account, can create a separate gist.
- To remove a PR's images later: `gh gist list` to find it, then
  `gh gist delete <id> --yes`. Its images then stop showing in the PR.

Put the links in the PR body under `## Screenshots`, as a table for before/after:

```markdown
| Before (develop) | After (this branch) |
|---|---|
| ![](…/guest-blog-phone-light-before.jpg) | ![](…/guest-blog-phone-light.jpg) |
```

Give baseline copies a `-before` suffix before publishing. The script refuses two
images with the same file name, so a before/after pair can't silently overwrite
itself.
`gh pr edit <n> --body-file <file>` follows the usual rule: write the body to a file,
and check its size before editing.

**Secret gists are unlisted, not private**: anyone with the link can open them, and
the PR (in a public repo) shows them. Publish only screenshots of seeded or fake data.
Never publish the 2FA setup page, QR codes, secret keys, recovery codes, `.env`
values, or real user data. Prefer first-screen shots (`BROWSER_FULL_PAGE=0`), plus a
full-page shot only when the whole layout is the point.

## Cleanup

- Delete scratch checks and scratchpad output. `test-results/` is gitignored, but
  remove large leftovers.
- Stop any server you started on :8001, and remove the worktree.
- Then follow `run-locally`'s cleanup (stop `composer dev` and Postgres when done).
