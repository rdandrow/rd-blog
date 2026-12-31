# Project profile

<!--
Read by agent-skills-kit skills (kit-dev, kit-testing, kit-browser, kit-ci, kit-agents).
Facts about THIS repo only. The workflows live in the kit; the Postgres procedure lives
in the local `postgres-local` skill; the rules live in CLAUDE.md.
-->

## Stack

Multi-author blog: Laravel 13 (PHP 8.4 in CI) · Inertia 3 · Vue 3 + TypeScript ·
Tailwind v4 · shadcn-vue (reka-ui) · Fortify (auth, mandatory 2FA) · PostgreSQL 16 ·
Pest 5 + Vitest 5. Composer and npm. Server app, not a SPA.

- **Published formats:** none that another program reads: no public API, feed, or export. The
  app reads back one thing it saved, the post form's auto-saved draft in the browser's
  local storage (`blog-post-create-draft`, `blog-post-edit-draft-<id>`): `AutoSaveData` in
  `resources/js/composables/useAutoSave.ts` around the form's fields
  (`PostDraftFields` in `usePostDraft.ts`), tests in `tests/frontend/composables/`. It has no
  version number. A draft is offered for seven days, so one saved before a deploy can be
  restored after it: give a new or renamed field a default in `restoreFoundDraft`.

## Run

- **Start:** first time only: `cp -n .env.example .env && php artisan key:generate`,
  then `php artisan migrate --seed` (seeds with `DB_SEED` for stable data). Then
  `composer dev` with the Bash tool's `run_in_background`. It stays in the foreground
  and runs `php artisan serve` :8000 + queue + pail + Vite :5173 via `concurrently
  --kill-others`.
- **Ready check:** `curl -sf http://127.0.0.1:8000/`
- **Port:** app 8000, Vite 5173, Postgres 5432. Check `lsof -nP -iTCP:8000 -iTCP:5173 -iTCP:5432 -sTCP:LISTEN`
  first. If 8000 is busy, `php artisan serve` picks the next free port; read the log
  for the URL. The before/after baseline in `browser-check` uses 8001.
- **Status / stop:** stop the background task you launched; `--kill-others` takes the
  whole group down. Don't kill by port.
- **Services:** PostgreSQL 16 on 127.0.0.1:5432, needed by the backend tests and the
  app. Start, ready check, stop, and the stale per-worker test databases are in the
  local **`postgres-local`** skill. Load it whenever Postgres is involved.
- **Production build:** `npm run build` → `public/build`. `vite build` does **not**
  type-check, so also run `npm run types`.
- **Worktree setup:** (`<wt>` is the worktree's path)
  1. From the main checkout: `cp .env <wt>/.env` (`.env` is gitignored, so the worktree
     has none).
  2. Inside the worktree: the **Dependencies** install command. **Never symlink
     `vendor/`** in instead: Composer autoloads `App\` and `Tests\` from `vendor/`'s
     real path, so the worktree would run the branch's classes. A real install from
     the cache takes seconds.
  3. Inside the worktree: `php artisan wayfinder:generate --with-form`.
  4. Before `composer test`, and for a served baseline (`kit-browser:browser-check`
     section 3): `npm run build && rm -f public/hot`. Pest's Feature tests render
     the app's layout, whose `@vite` tag needs `public/build/manifest.json`; without
     it about 240 of them fail with `ViteManifestNotFoundException` (CI builds before
     Pest). Found by the audit of #131.
- **Quirks:**
  - **Stop `composer dev` before `npm ci`, `composer install`, or a branch switch that
    changes the lockfiles**, then start it again. `npm ci` deletes `node_modules` under
    Vite, Vite exits, and `--kill-others` stops the whole stack. Anything checked after
    that is served from a stale `public/build`.
  - Stopping only Vite takes the whole stack down (`--kill-others`).
  - Never `brew services start` (it launches at login); use `run`.
- **Images:** n/a (no container images)

## Test

- **Baseline (all gates):**
  `composer test && npm run test:run && npm run types && npm run lint:check && npm run format:check && vendor/bin/pint --test && composer analyse`
  (needs Postgres running; see `postgres-local`).
  Read Pest's `Tests: N passed` line before calling it green: a run that prints no
  count ran no tests. On 2026-12-14 `vendor/bin/pest` was a two-line stub left by an
  earlier session that only echoed a mutation summary, so `composer test` "passed"
  for a day. `head -2 vendor/bin/pest` should show `#!/usr/bin/env php`; if not,
  `composer reinstall pestphp/pest`.
- **Unit / one test:** `composer test` (Pest, parallel; clears config first),
  `composer test:sequential` (no `--parallel`, for debugging and isolation checks).
  One test: `vendor/bin/pest --filter "<name>"` (add `tests/Feature/X.php` for one
  file). Vitest: `npm run test:run`; one file `npx vitest run tests/frontend/<path>`,
  by name `-t "<name>"`. A `-t` pattern that spans a
  `describe` and its test needs the ` > ` between them (since Vitest 5). List tests:
  `vendor/bin/pest --list-tests`. `npx vitest list` prints each `it.each` once, so to
  compare the tests that ran, use `--reporter=json --outputFile=<file>`.
- **Scoped runs:** n/a (single application, not a monorepo).
- **E2E:** n/a in CI yet (roadmap Phase 4). Local browser checks: see **Browser**.
- **Types / lint / format:** `npm run types` (vue-tsc), `npm run lint:check` (ESLint;
  `npm run lint` fixes), `npm run format:check` (Prettier on `resources/`,
  `tests/frontend/`, and `tests/browser/`; `npm run format` writes),
  `vendor/bin/pint --test` (`vendor/bin/pint` writes), `composer analyse` (Larastan,
  level 5, `phpstan.neon`). There is no baseline: fix new errors rather than add
  one. Relations and scopes need their generic `@return` types, and `User::casts()`
  its exact array shape, or every use of those models loses its types.
- **Generated code:** Wayfinder writes `resources/js/{actions,routes,wayfinder}`
  (gitignored) during Vite runs. On a fresh clone or in CI, run
  `php artisan wayfinder:generate --with-form` before `npm run types` (worktrees: see
  **Run → Worktree setup**). If the
  `wayfinder()` options in `vite.config.ts` change, update that flag in `lint.yml` too.
- **Mutation testing:** Pest 5's built-in `vendor/bin/pest --mutate --class='App\Policies' --parallel`
  (or `--covered-only`), scoped to one namespace. Don't add `--everything`: it ignores
  `--class` and mutates the whole app (about 6 minutes). Run `php artisan config:clear`
  first, as the composer scripts do. It needs a coverage driver ("Mutation testing
  requires code coverage to be enabled"): PCOV 1.0.12 is installed for the local `php@8.4` only (CI's
  version), loaded from its php.ini (`extension="pcov.so"`), with no measurable
  slowdown of `composer test`. The default `php` (8.6) can't have it: PCOV 1.0.12 doesn't
  compile there (seen on 8.6.1). So start a mutation run with
  `export PATH="/opt/homebrew/opt/php@8.4/bin:$PATH"`, and check with
  `php -m | grep pcov`. PCOV is per PHP minor version: when CI moves to another, or if
  it's missing, put that version's `bin` first in `PATH` and install it with
  `CPPFLAGS="-I$(brew --prefix pcre2)/include" pecl install pcov`; without that flag the
  build fails on `pcre2.h`. One file or several: `--path=app/Models/User.php,app/Policies` (comma-separated
  files or directories, no `--class` needed). In CI, the `mutation` job in `tests.yml`
  runs that on the `app/` PHP files a PR adds or changes, with PCOV, and writes the
  score to the job summary. It only reports: no `--min`, not a required check, and
  surviving mutants exit 0. The `ci` job still has `coverage: none`. Infection was
  removed in Phase 2 in favour of `pest --mutate`.
  **Acting on the score:** when a PR's `mutation` summary lists UNTESTED mutants in
  classes the PR changed, each one needs a test that kills it, or a reason in the PR
  that it's equivalent (no input could tell it from the original; often the fix is to
  delete the dead code). Triage them with `kit-testing:review-tests`' `mutation.md`
  ("With a mutation tool"). Untested mutants in `App\Policies`, `App\Http\Middleware`,
  or `App\Http\Controllers\Auth` block the PR. Elsewhere, judge each one. UNCOVERED
  lines the PR added need a test too; uncovered lines it didn't touch are
  pre-existing, so note them and don't fix them in that PR. The exception is a
  declaration: a `const`, or a property default such as `$fillable` or `$hidden`.
  Those always show as UNCOVERED, because a coverage driver never counts a
  declaration as a line that ran, so Pest never runs a test against them. No test
  changes that; skip them, and expect a model's score to be low because of them.
  A high TIMEOUT count means the score may be too high (see the summary's note),
  not that the tests are good.
- **Test locations:** Pest feature tests (HTTP, auth, redirects: `actingAs`,
  `assertForbidden`) in `tests/Feature`; policies, services, and model logic in
  `tests/Unit`; Vitest in `tests/frontend`, mirroring the `resources/js` path; Pest
  snapshots in `tests/.pest/snapshots` (never update them blindly); browser checks in
  `tests/browser`. Feature tests get users from the `createTest*` helpers in `tests/Pest.php`, which add confirmed 2FA (`->withTwoFactor()`); a bare `User::factory()` user has none. Flakiness causes
  seen here: `now()` without `travelTo`, cache state leaking
  (`CACHE_STORE=array` is per process and `--parallel` splits processes), DB queries
  without `orderBy`, and seeded Faker data.
- **Testing traps:**
  - Pest datasets: nested closures (`fn () => fn () => ...`) break. Pass a string and
    `match` on it in the test.
  - `UploadedFile::fake()` guesses the type from the file name. Test content sniffing
    with a real `UploadedFile`. `Storage::fake` can throw where the real disk returns
    false.
  - CI runs in UTC, so pin `vi.stubEnv('TZ', 'America/New_York')` in date tests.
  - `$model->update([...])` silently drops attributes that aren't in `$fillable`
    (`User::last_active_at`, for one): nothing is saved and no model event fires, so
    a test built on it passes for the wrong reason. Write the way the app does
    (`$user->last_active_at = now(); $user->save();`), and mutation-check it.
  - `vendor/bin/pint --test <paths>` ignores `pint.json`'s `notPath`, so naming
    `database/` reports the excluded shipped migrations. Run it without paths.
  - Vue field components bound with `defineModel` (`blog-post-form/*`, for one)
    emit only when the new value differs from the prop they last rendered. So a
    page test's mocked `useForm` must return a `reactive` object, as the real one
    does, and a test that sets a form field and then fires the next event must
    `await flushPromises()` between them, as a browser renders between events.
  - `pest --filter "<text>"` matches test names, not groups: in `RateLimitingTest.php`,
    `--filter "two-factor"` ran 3 of the 12 tests that file had in that group. Use `--group=<name>` for a group, and read the count.
  - **Two sessions testing at once share `rd_blog_test` and its worker databases**, and
    each run migrates them: both fail with "relation already exists" or "does not
    exist". When another session's worktree is listed (`git worktree list`) or Postgres
    was already running, give this session its own database:
    `createdb -O rd_blog_user rd_blog_<name>_test`, then `DB_DATABASE=rd_blog_<name>_test`
    before every Pest command (`phpunit.xml` doesn't force its own). Drop it and its
    `_test_N` workers at the end.
  - `pest --parallel` (paratest) accepts one path only. To run several files in
    parallel, run `composer test`; repeat a few files without `--parallel`.
  - **`composer test` exits 1 but every test passed:** a PHPUnit warning, which the
    parallel run counts but doesn't print. Run `vendor/bin/pest --compact
    --display-all-issues` (no `--parallel`) to read it. Seen with a test group named
    `n+1`: since PHPUnit 13, `+` in a group name means "in all of these groups".

## Plan

- **Source of work:** `docs/ROADMAP.md` (the cleanup plan). Read it before starting
  anything.
- **Picking the next item:** the first unticked item in the lowest unfinished phase,
  unless the user names one. If an item needs a product decision (for example "should
  admins see each other's drafts?"), ask before writing code.
- **Done when:** the item's text in `docs/ROADMAP.md`. Tick it there.
- **Splitting a large Vue file** (Phase 2's size rule): the local
  `split-large-component` skill.
- **Conventions skill:** n/a. Rules (test-first, policies for authorization, no new
  infrastructure without a stated need, never edit a shipped migration) are in
  `CLAUDE.md`.

## Branching

- **Base branch:** `develop` (the default branch) for all work. `main` is the release
  branch: a release is a PR from `develop` into `main`, merged with a merge commit.
  Nothing deploys from it yet. (It was `master` until 2026-11-29, renamed and
  fast-forwarded to `develop`; `master` held no commits `develop` lacked.) Never
  commit to either directly.
- **Branch names:** `fix/<name>` for bugs, `feature/<name>` for features, `chore/<name>`
  for tooling, pruning, and upgrades (`chore/upgrade-<pkg>-<version>` for majors).
- **Merge method:** merge commit (GitHub "Create a merge commit"), by convention.
  Only `main`'s ruleset enforces it; `develop`'s also allows squash and rebase, so
  pick "Create a merge commit" there by hand.
- **Stacked PRs:** allowed when an item depends on an unmerged branch. Branch from it
  and say "Stacked on #N" in the PR.
- **PR body:** the `kit-dev:work-step` default, with Summary starting
  `Roadmap: <phase / item>.`, a Test plan listing `composer test` and
  `npm run test:run` counts plus the check-only gates, `## Screenshots` for
  user-visible changes, and `## Changed existing tests`.
- **Audit fixes:** on the audited PR's own branch, pushed to that PR. Open a PR only when the
  branch has none.

## Browser

- **Harness:** Playwright checks in `tests/browser/` (`playwright.config.ts`). Local
  checks against the app you started, not a CI suite. Load `kit-dev:run-locally` first:
  Postgres running, dev database seeded, `composer dev` serving :8000.
  `BROWSER_PATHS="/ /blog /blog/<slug>" npx playwright test` loads each path at desktop
  and phone width in light and dark, failing on console errors, page errors, failed
  requests, 4xx/5xx, or a redirect away from the path. Variables:
  - `BROWSER_PATHS`: space- or comma-separated (default `/ /blog`). Real slugs:
    `php artisan tinker --execute 'echo App\Models\BlogPost::whereNotNull("published_at")->value("slug");'`
  - `BROWSER_ROLE`: `guest` (default), `member`, `admin`, `master_admin`
  - `BROWSER_FULL_PAGE=0`: first screen only (a post can be 12,000 px tall)
  - `BROWSER_OUT`: output dir (default `test-results/browser`, gitignored); use the
    scratchpad for throwaway runs. Shots land in `$BROWSER_OUT/shots/<role>-<path>-<variant>.png`.
  - `BROWSER_BASE_URL`: default `http://127.0.0.1:8000`
  - `BROWSER_COMPARE=1`: `toHaveScreenshot` mode for before/after (`maxDiffPixelRatio` 1%;
    mask noise rather than raising it)
  - `BROWSER_ALLOW_BUILD=1`: allow checking :8000 without `public/hot`
  - Scratch checks: `tests/browser/_scratch-<name>.check.ts` (gitignored). Import
    `applyVariant, OUT, ROLE, settle, storageFor, VARIANTS, watchPage` from
    `./support/page`, and `test.use({ storageState: storageFor(ROLE) })`.
- **Real flows:** `BROWSER_FLOWS=1 BROWSER_ROLE=member npx playwright test flows.check`, then again
  with `admin`: comments, likes, form errors, post saves with image uploads, 2FA setup with
  encrypted history, server errors, and logout. Vitest's page tests mock `@inertiajs/vue3`, so
  they can't see any of this. Run it for a bump of Inertia, Vite, Vue, Laravel, or Fortify, and for
  a change to a form or to 2FA. It cleans up its own data (`support/flow-data.php cleanup` if a
  run was killed).
- **URLs / accounts:** guest pages `/`, `/blog`, a post; admin pages
  `/admin/dashboard`, `/admin/blog-posts`. For any role but guest, `auth.setup.ts` runs
  `tests/browser/support/browser-user.php <role>`, which creates or refreshes
  `browser-check-<role>@rd-blog.test` with a known TOTP secret and logs in through the
  real `/login` and 2FA pages (refuses unless `APP_ENV=local`). These are real dev
  database rows that show in admin lists and counts; a `master_admin` one counts toward
  the "at least one master admin must remain" guard, so prefer `admin` or `member`.
  Never use a person's account (such as `local-admin@example.com`). The README's seeded
  login accounts (`DatabaseSeeder::LOGIN_ACCOUNTS`) have no 2FA, so a manual first
  login goes through 2FA setup: ask the user to scan the QR code, or confirm it in
  `php artisan tinker`. Other seeded users may have confirmed 2FA whose secret
  nobody holds (for the dashboard's adoption metric), so don't log in as those. The README's Quick Start has a command that clears an
  account's 2FA.
- **Viewports / themes:** desktop 1280×800 and phone 390×844, light and dark.
- **Stale-build guard:** the config refuses to check :8000 unless `public/hot` exists
  and the Vite server it names answers; `BROWSER_ALLOW_BUILD=1` opts into checking a
  build. If a check still fails in a way your edit should have fixed, confirm the page
  HTML contains `@vite/client`.
- **PR screenshots:** the kit's `publish-shots.sh` (secret gist per PR). Only seeded or
  fake data; never the 2FA setup page, QR codes, or recovery codes.
- **Tool quirks:**
  - Before/after baseline (`kit-browser:browser-check` section 3): a worktree of
    `develop` in the scratchpad, set up per **Run → Worktree setup** (including the
    step 4 build), served with `php artisan serve --port=8001` from `$W`. It shares the
    dev database, so the data matches. Noise: chart animations, "Updated: <time>"
    stamps, relative dates.
  - For an exact pixel diff, serve the branch from a build as well (stop `composer
    dev`, `npm run build`, `rm -f public/hot`, `php artisan serve --port=8000`,
    `BROWSER_ALLOW_BUILD=1`): the dev server's CSS isn't minified, and post headings
    render a fraction of a pixel differently. Start `composer dev` again afterwards if
    more work follows.
  - Seeded posts use picsum's random image, so two loads of `/blog` differ. Route
    `picsum.photos` and `images.unsplash.com` to one fixed image before comparing.
  - Guests get no hamburger menu at phone width, and the search panel isn't a `dialog`.
    Read real names from `error-context.md` under `$BROWSER_OUT/results/`.
  - Scratch checks that share a role need `--workers=1`: in parallel they share a Laravel
    session, and one page consumes the other's flashed validation errors.
  - `browser.newContext()` inherits the file's `storageState`. For a real guest pass
    `{ storageState: { cookies: [], origins: [] } }`.
  - Uploaded images are 403 until `php artisan storage:link` has been run (it's in the
    README's setup, and done on this machine; a new worktree needs its own). `flows.check`
    stubs them.
  - Run checks by name (`npx playwright test pages.check`): a bare run also picks up
    leftover gitignored `_scratch-*` files.
  - The server returns query strings sorted by key, so match `?per_page=25&search=x`
    whatever order the page sent.
  - A regular `admin` gets 403 on another author's edit page (policy). To check an
    edit page, create a post owned by `browser-check-admin@rd-blog.test` in tinker
    (`BlogPost::factory()->create(['user_id' => ...])`), and delete it afterwards.
  - The compare mode's 1% tolerance can hide a changed label on a full page. For a
    change that should look identical, diff the pixels exactly: the
    `split-large-component` skill has a script.
  - Some seeded posts use an Unsplash image that no longer exists
    (`ERR_BLOCKED_BY_ORB`); it isn't a regression.
  - Load the page again for each theme before a screenshot. Switching `colorScheme` on an
    open page catches elements with `transition-colors` in the old theme's colors, so
    links can look invisible.
  - Emailed links are in `storage/logs/laravel.log` once the queue worker has run. Queued
    ones use `APP_URL`, so it must be `http://127.0.0.1:8000` or their signature fails.
  - Before `laravel-vite-plugin` 3.2, every `npm run test:run` deleted `public/hot` while
    Vite kept running. The plugin now leaves it alone under Vitest. If it recurs, that's
    the cause.

## CI

- **Workflows:** `.github/workflows/lint.yml` (job `quality`: Pint, Prettier, ESLint,
  Wayfinder generate, type check, PHPStan; job `audit`: `composer audit` and `npm audit`,
  which fails on any PHP finding or a high npm one) and `.github/workflows/tests.yml` (job `ci`: Postgres
  16 service, migrations, FTS language check, build, Pest, Vitest; job `mutation`, PRs
  only: `pest --mutate` on the changed `app/` files, report-only, not required).
- **Required checks:** `quality`, `ci`, and `audit`, enforced on `develop` by the ruleset
  "develop: require CI": PR required, all three green **and the branch up to date**
  with `develop`, no force-push or deletion, no bypass (the owner too). A stale
  Dependabot PR needs `@dependabot rebase`, not "Update branch". After pushing,
  confirm they actually ran (`gh pr checks <n>`). "No checks reported" usually means
  the PR conflicts with `develop`: check `gh pr view <n> --json mergeable`, merge
  `develop` in, and push again. Both workflows run on every PR whatever its base,
  so stacked PRs get checks too; pushes run them only on `develop` and `main`.
  `main` has its own ruleset, "main: release via PR": PR required (merge commits
  only), `quality` and `ci` green, no force-push or deletion, no bypass. It doesn't require
  the branch to be up to date, because each release's merge commit exists only on
  `main`: `develop` falls one more commit "behind" `main` with every release. That's
  expected; never merge `main` back into `develop` to "fix" it.
  **`audit` red on a PR that didn't touch dependencies** means a new advisory: fix it in its
  own PR (`kit-ci:dependency-upgrades`), merge that, then update the other branches.
  **If it has no fixed release,** `audit` would block every PR, and the ruleset has no bypass.
  Once you've checked that the app isn't exposed, ignore that one advisory by its id (GHSA,
  CVE, or PKSA) in `composer.json`, with the reason, and remove it when a fix is out:
  `"config": {"policy": {"advisories": {"ignore-id": {"GHSA-…": "why, and when to re-check"}}}}`
  (Composer 2.10 or later; it also lets `composer update` install that version). npm has no
  ignore by id: use an `overrides` entry, or replace the package.
- **Lighthouse / perf budgets:** n/a
- **Artifacts:** n/a (no workflow uploads artifacts)
- **CI quirks:** CI's Postgres user is the container's superuser; locally
  `rd_blog_user` is not. So a migration that needs superuser (`CREATE EXTENSION`)
  succeeds in CI and is skipped or fails locally. To reproduce CI, run migrations
  on a throwaway database as your own macOS user (Homebrew's superuser):
  `createdb <name>`, then `DB_DATABASE=<name> DB_USERNAME=$(whoami) DB_PASSWORD=`
  before `php artisan migrate`; `dropdb` it after. `tests.yml` also runs
  `migrate:rollback` and `migrate` again, so every `down()` must work.

## Dependencies

- **Package managers / lockfiles:** Composer (`composer.lock`) and npm
  (`package-lock.json`). Install exactly: `composer install && npm ci`.
- **Upgrade policy:** Dependabot monthly (`.github/dependabot.yml`, target `develop`)
  for Composer, npm, and GitHub Actions, grouped production/development ×
  minor-patch/major, with Vite and its plugins in a major group of their own. Security updates are enabled in repo settings. Majors are not
  ignored in config, apart from the holds below. Take them one per PR, when the user schedules them. The open-PR limit
  is 10. Packages that count as build tooling or framework for triage: vite,
  `@vitejs/*`, tailwindcss, `@tailwindcss/*`, laravel-vite-plugin, wayfinder,
  `@inertiajs/*`, inertiajs/inertia-laravel, laravel/framework, laravel/fortify.
  Companions that move together: `inertiajs/inertia-laravel` + `@inertiajs/vue3`,
  `vite` + `laravel-vite-plugin`, `vitest` + `@vitest/*`,
  `pestphp/pest` + `pestphp/pest-plugin-laravel`. Upgrade guides: laravel.com/docs/<v>/upgrade,
  the Inertia upgrade guide, pestphp.com, vitest.dev/guide/migration,
  vite.dev/guide/migration. Config diff: `diff config/<file>.php vendor/laravel/framework/config/<file>.php`
  (or the package's stub, e.g. `vendor/laravel/fortify/stubs/fortify.php`); never
  `vendor:publish --force`. A failed bump gets its reason recorded in `docs/ROADMAP.md`.
  For a targeted Composer bump use `composer update <pkgs> -W --minimal-changes` (and
  `--with <pkg>:<version>` to skip a release that's only hours old): without it, the
  Laravel 13 bump also moved Symfony and Guzzle a major each.
- **Copies of package code to compare on a bump:** a fix in the package doesn't reach
  these.
  - `app/Providers/FortifyServiceProvider.php` against
    `vendor/laravel/fortify/stubs/FortifyServiceProvider.php` (the `login` limiter's key).
  - `tests/browser/support/browser-user.php` clears Fortify's used-2FA-code cache key,
    whose name is internal: compare it with `TwoFactorAuthenticationProvider::verify`. When
    it's wrong, a second browser-check login within a minute or so times out.
  - `config/inertia.php`'s `devtools` block against the package's: ours only turns it off, and
    replaces the package's block whole, redaction list included.
- **Held packages:**
  - `@vue/test-utils` pinned to exactly `2.4.6`, with an ignore rule for minor and patch
    updates in `dependabot.yml`: 2.6 pulls `js-beautify` 2.x, whose glob 13 has an open
    advisory (GHSA-qxr8-q827-836c, fixed only in glob 14.0.6) and whose `nopt` needs Node
    `^22.22.2`. Re-check when `npm view js-beautify dependencies.glob` allows 14.0.6 or
    later, then remove both the pin and the rule. All Vitest tests passed on 2.6.0 (#162).
  - `linkify-it` held at 5, by an ignore rule in `dependabot.yml`: `markdownLinks.ts` uses it
    in place of the 6 that `markdown-it` 15 brings, which links post text differently (it
    makes `vue@3.5.1` an email link and cuts URLs at an en dash). Re-check when 5 stops
    getting security fixes, or a new 6 passes the link tests in `useMarkdown.test.ts`.
  - `typescript` held at 6, by an ignore rule in `dependabot.yml`: `typescript-eslint` 8.77
    accepts only versions below 6.1. Re-check when `npm view typescript-eslint
    peerDependencies` allows 7, and check then that `vue-tsc` runs on it too.
  - `@types/node` held at CI's Node major (22) by an ignore rule in `dependabot.yml`.
    When CI moves Node majors, update that rule.
  - Two npm `overrides` in `package.json`, both for dev-only advisories:
    - `@tailwindcss/typography` → `postcss-selector-parser` `6.1.6`: typography (0.5.20, its
      latest) pins exactly `6.0.10`, which has GHSA-rj75-hqrm-r3gf and GHSA-67xj-gfww-g738.
      The built CSS was byte-identical to `develop`'s with the override. Remove it when
      `npm view @tailwindcss/typography dependencies` allows 6.1.6 or later. Both advisories
      are moderate, so CI's `npm audit --audit-level=high` won't flag them if they come back.
    - `editorconfig` → `minimatch` `^11.0.25` (the lockfile has `11.0.27`): `editorconfig` 1.x (from the held
      `@vue/test-utils` → `js-beautify` 1.14) wants `^9.0.1`, and no 9.x has the fixes for
      GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4. Only `js-beautify`'s CLI loads
      `editorconfig`; tests never do. The CLI still applied `.editorconfig` globs with 11.
      Lifting the `@vue/test-utils` pin isn't enough: 2.6 → `js-beautify` 2 → `editorconfig`
      3.0.2 wants `~10.2.4`, still affected. Remove the override only when the resolved
      `editorconfig`'s `minimatch` range allows nothing below 11.0.25, the first version clear of GHSA-p9q2-3w37-w9wr and GHSA-3924-r96c-gp9w too (4.x's `~11.0.10` still allows older ones);
      CI's `npm audit --audit-level=high` won't flag it if it comes back. Keep the override a
      range, not an exact version: npm dedupes `editorconfig`'s copy into the one
      `node_modules/minimatch` that eslint and typescript-eslint share, so an exact pin
      froze theirs too, and `npm update minimatch` couldn't move it (audit of #166).
      `minimatch` released almost daily in December 2026, so when you re-resolve it, take a
      version a few days old (`npm install --before=<date>`), not latest.
- **Two copies of `@vueuse/core`:** ours (15) and `reka-ui`'s (14). When `reka-ui` accepts
  15, update both so only one ships.
- **Tooling traps:**
  - **PHP 8.6 works locally since Pest 5** (checked 2026-12-26 on 8.6.1: platform
    requirements, `wayfinder:generate`, Pest, Pint, PHPStan, and the build). CI runs 8.4, so
    use `php@8.4` to reproduce a CI failure:
    `export PATH="/opt/homebrew/opt/php@8.4/bin:$PATH"`. Branches from before Pest 5 still
    need 8.4, because their paratest accepts up to 8.5.
  - `@playwright/test` bumps need `npx playwright install chromium`.
  - Prettier doesn't sort or remove imports in `.vue` files: `prettier-plugin-tailwindcss`, listed
    last, turns `prettier-plugin-organize-imports` off for them. `.ts` files are still
    organized. Seen with vue-tsc 3.4.4 and 3.4.5.
  - Native optional packages (`@tailwindcss/oxide-*`, `lightningcss-*`) are pinned in `optionalDependencies` for Linux and Windows, and ignored in `dependabot.yml`.
    Update them in the same PR if a tooling bump breaks CI with a missing binding.
  - A Pint upgrade that wants to reformat a shipped migration: add it to `notPath` in
    `pint.json`.
  - Any worktree (dependency PRs, review-tests' base listing, before/after
    baselines) follows **Run → Worktree setup**: copy `.env` from the main checkout,
    install for real (never symlink `vendor/`), then generate Wayfinder.

## Audit

- **Gates:** the **Baseline** line in **Test**; there's no other suite. For a user-visible
  change, also the browser checks (**Browser → Harness**), which CI doesn't run. Name each
  gate that was skipped.
- **Lenses:**
  - **What a page test mocks.** A page test that mocks a component can't see what that
    component sets up. Remove the set-up and see whether anything fails. Found: with the
    Chart.js registration gone, all 2000 Vitest tests passed (#131).
  - **Text cut by position.** `slice` and `charAt` split an emoji in two. Try one at the cut.
    Found: the dashboard's chart labels (#131) and the comment avatar (#132).
  - **Shortcuts on other keyboards.** Windows types AltGr characters as Ctrl+Alt, so a
    shortcut matched by physical key can swallow `#` or `@`. Try the key with Alt held.
    Found: Ctrl/Cmd+1, 2, and 3 in the post editor (#130).
  - **A spec's description of the page.** Read `docs/ADMIN_DASHBOARD_METRICS_SPEC.md` against
    what the page draws when a PR touches either. Found: charts still called tables (#132).
  - **A green `audit` is as old as its run.** Run `composer audit --locked` and `npm audit
    --audit-level=high` again on the head: an advisory can land after CI passed. Found: one
    17 hours after the green run, on the PR that made the check required (#134).
  - **An npm override reaches past its scope.** A scoped override (`"a": { "b": "x" }`) pins
    every package that dedupes onto the same copy of `b`. Run `npm ls b --all` (an edge marked
    `overridden` outside `a`), and `npm update b --package-lock-only` on a copy of the
    lockfile to see whether the shared copy can still move. Found: `editorconfig`'s exact
    `minimatch` pin froze eslint's and typescript-eslint's copy (#166).
  - **A flow behind two limits.** Clearing one leaves the other: run the whole flow more times
    than the lowest limit, as a user with two-factor. Found: logins stopped being refused at the
    password step and were refused at the code step instead (#170).
  - **A surviving mutant called harmless.** When a PR explains one away ("only drops the
    separator"), build two inputs the mutant would confuse and run them. Found: without the
    `|` in the two-factor limit's key, user 9001 at 13.0.0.1 and user 90011 at 3.0.0.1 shared
    a count (#171).
  - **Text a library passes on with its markup.** A rule about how a text ends may be given
    more than the text: `markdown-it` hands a bare link over with the `**` that closes bold.
    Try the rule inside bold, italic, and a list. Found: a quoted link in bold kept the
    closing quote (#177).
- **Probes:**
  - **A function in `resources/js/lib`, in plain Node:** a scratch `.mts` outside the repo that
    imports the file by its absolute path runs with `node <file>`. A file that imports through
    `@/` won't load that way: use a scratch Vitest test.
  - **Server code:** `php artisan tinker --execute '<code>'`. It runs on the dev database, so
    only read, or delete what you made.
  - **"Nothing looks different":** build and serve both sides (**Browser → Tool quirks**) and
    compare them with the `split-large-component` skill's `pixdiff.mjs`.
- **Report:** a new PR comment headed "Audit report", posted once the user has answered its
  decisions, then a second one headed "Audit report: CI" once CI has finished. Never in the
  PR body.
- **After the fixes** (the user's standing go-ahead, 2026-12-29): once the fixes are committed,
  reviewed, and the gates pass, ask one thing, whether to push the fix commits to the PR's
  branch. After a yes, do the rest without asking: push, post the report, watch CI, post its
  result, and clean up. With nothing to push, post the report and CI's result without asking.
  The yes covers that push only: a CI fix needs its own, and so does any merge, close, or
  force-push. If the branch moved only by a merge of `develop`, merge it in, run the gates
  again, and say so in the push question; if it gained any other commit, stop and tell the user.
