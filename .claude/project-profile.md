# Project profile

<!--
Read by agent-skills-kit skills (kit-dev, kit-testing, kit-browser, kit-ci, kit-agents).
Facts about THIS repo only. The workflows live in the kit; the Postgres procedure lives
in the local `postgres-local` skill; the rules live in CLAUDE.md.
-->

## Stack

Multi-author blog: Laravel 12 (PHP 8.4 in CI) · Inertia 2 · Vue 3 + TypeScript ·
Tailwind v4 · shadcn-vue (reka-ui) · Fortify (auth, mandatory 2FA) · PostgreSQL 16 ·
Pest 4 + Vitest 4. Composer and npm. Server app, not a SPA.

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
- **Worktree setup** (`<wt>` is the worktree's path):
  1. From the main checkout: `cp .env <wt>/.env` (`.env` is gitignored, so the worktree
     has none).
  2. Inside the worktree: the **Dependencies** install command. **Never symlink
     `vendor/`** in instead: Composer autoloads `App\` and `Tests\` from `vendor/`'s
     real path, so the worktree would run the branch's classes. A real install from
     the cache takes seconds.
  3. Inside the worktree: `php artisan wayfinder:generate --with-form`.
  4. Only for a served baseline (`kit-browser:browser-check` section 3):
     `npm run build && rm -f public/hot`. Other skills run their own build step.
- **Quirks:**
  - **Stop `composer dev` before `npm ci`, `composer install`, or a branch switch that
    changes the lockfiles**, then start it again. `npm ci` deletes `node_modules` under
    Vite, Vite exits, and `--kill-others` stops the whole stack. Anything checked after
    that is served from a stale `public/build`.
  - Stopping only Vite takes the whole stack down (`--kill-others`).
  - Never `brew services start` (it launches at login); use `run`.

## Test

- **Baseline (all gates):**
  `composer test && npm run test:run && npm run types && npm run lint:check && npm run format:check && vendor/bin/pint --test`
  (needs Postgres running; see `postgres-local`).
- **Unit / one test:** `composer test` (Pest, parallel; clears config first),
  `composer test:sequential` (no `--parallel`, for debugging and isolation checks).
  One test: `vendor/bin/pest --filter "<name>"` (add `tests/Feature/X.php` for one
  file). Vitest: `npm run test:run`; one file `npx vitest run tests/frontend/<path>`,
  by name `-t "<name>"`. List tests: `vendor/bin/pest --list-tests`, `npx vitest list`.
- **Scoped runs:** n/a (single application, not a monorepo).
- **E2E:** n/a in CI yet (roadmap Phase 4). Local browser checks: see **Browser**.
- **Types / lint / format:** `npm run types` (vue-tsc), `npm run lint:check` (ESLint;
  `npm run lint` fixes), `npm run format:check` (Prettier on `resources/`,
  `tests/frontend/`, and `tests/browser/`; `npm run format` writes),
  `vendor/bin/pint --test` (`vendor/bin/pint` writes).
- **Generated code:** Wayfinder writes `resources/js/{actions,routes,wayfinder}`
  (gitignored) during Vite runs. On a fresh clone or in CI, run
  `php artisan wayfinder:generate --with-form` before `npm run types` (worktrees: see
  **Run → Worktree setup**). If the
  `wayfinder()` options in `vite.config.ts` change, update that flag in `lint.yml` too.
- **Mutation testing:** Pest 4's built-in `vendor/bin/pest --mutate --class='App\Policies' --parallel`
  (or `--covered-only`), scoped to one namespace. Run `php artisan config:clear`
  first, as the composer scripts do. It needs a coverage driver ("Mutation testing
  requires code coverage to be enabled"): PCOV 1.0.12 is installed in the local
  Homebrew PHP, loaded from php.ini (`extension="pcov.so"`), with no measurable
  slowdown of `composer test`. Check with `php -m | grep pcov`. If it's missing
  (for example after a PHP minor upgrade, which changes the extension directory),
  reinstall with `CPPFLAGS="-I$(brew --prefix pcre2)/include" pecl install pcov`;
  without that flag the build fails on `pcre2.h`. Local PHP is 8.5 while CI uses
  8.4. CI has no driver (`coverage: none`). Infection is also installed
  (`infection.json5`: Unit suite only, `minMsi` 70) but configured with
  `testFramework: phpunit` while the tests are Pest. Confirm it runs before relying on
  it; whether to keep it is a roadmap Phase 2 item.
- **Test locations:** Pest feature tests (HTTP, auth, redirects: `actingAs`,
  `assertForbidden`) in `tests/Feature`; policies, services, and model logic in
  `tests/Unit`; Vitest in `tests/frontend`, mirroring the `resources/js` path; Pest
  snapshots in `tests/.pest/snapshots` (never update them blindly); browser checks in
  `tests/browser`. Feature tests use factory users with `two_factor_confirmed_at` set. Flakiness causes
  seen here: `now()` without `travelTo`, cache state leaking
  (`CACHE_STORE=array` is per process and `--parallel` splits processes), DB queries
  without `orderBy`, and seeded Faker data.

## Plan

- **Source of work:** `docs/ROADMAP.md` (the cleanup plan). Read it before starting
  anything.
- **Picking the next item:** the first unticked item in the lowest unfinished phase,
  unless the user names one. If an item needs a product decision (for example "should
  admins see each other's drafts?"), ask before writing code.
- **Done when:** the item's text in `docs/ROADMAP.md`. Tick it there.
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
- **URLs / accounts:** guest pages `/`, `/blog`, a post; admin pages
  `/admin/dashboard`, `/admin/blog-posts`. For any role but guest, `auth.setup.ts` runs
  `tests/browser/support/browser-user.php <role>`, which creates or refreshes
  `browser-check-<role>@rd-blog.test` with a known TOTP secret and logs in through the
  real `/login` and 2FA pages (refuses unless `APP_ENV=local`). These are real dev
  database rows that show in admin lists and counts; a `master_admin` one counts toward
  the "at least one master admin must remain" guard, so prefer `admin` or `member`.
  Never use a person's account (such as `local-admin@example.com`). About 45% of seeded
  users, chosen at random, get fake confirmed 2FA (ROADMAP `DashboardSeeder` item),
  and their login shows a challenge no code passes; the rest go through 2FA setup on
  a manual first login: ask the user to scan the QR code, or confirm it in
  `php artisan tinker`. The README's Quick Start has a command that clears an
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
  - Guests get no hamburger menu at phone width, and the search panel isn't a `dialog`.
    Read real names from `error-context.md` under `$BROWSER_OUT/results/`.
  - Before `vite.config.ts` gave Vitest its own hot file, every `npm run test:run`
    deleted `public/hot` while Vite kept running. If it recurs, that's the cause.

## CI

- **Workflows:** `.github/workflows/lint.yml` (job `quality`: Pint, Prettier, ESLint,
  Wayfinder generate, type check) and `.github/workflows/tests.yml` (job `ci`: Postgres
  16 service, migrations, FTS language check, build, Pest, Vitest).
- **Required checks:** `quality` and `ci`, enforced on `develop` by the ruleset
  "develop: require CI": PR required, both checks green **and the branch up to date**
  with `develop`, no force-push or deletion, no bypass (the owner too). A stale
  Dependabot PR needs `@dependabot rebase`, not "Update branch". After pushing,
  confirm both actually ran (`gh pr checks <n>`). "No checks reported" usually means
  the PR conflicts with `develop`: check `gh pr view <n> --json mergeable`, merge
  `develop` in, and push again. Both workflows run on every PR whatever its base,
  so stacked PRs get checks too; pushes run them only on `develop` and `main`.
  `main` has its own ruleset, "main: release via PR": PR required (merge commits
  only), both checks green, no force-push or deletion, no bypass. It doesn't require
  the branch to be up to date, because each release's merge commit exists only on
  `main`: `develop` falls one more commit "behind" `main` with every release. That's
  expected; never merge `main` back into `develop` to "fix" it.
- **Lighthouse / perf budgets:** n/a

## Dependencies

- **Package managers / lockfiles:** Composer (`composer.lock`) and npm
  (`package-lock.json`). Install exactly: `composer install && npm ci`.
- **Upgrade policy:** Dependabot monthly (`.github/dependabot.yml`, target `develop`)
  for Composer, npm, and GitHub Actions, grouped production/development ×
  minor-patch/major. Security updates are enabled in repo settings. Majors are not
  ignored in config, and wait for roadmap Phase 3, one major per PR. The open-PR limit
  is 10. Packages that count as build tooling or framework for triage: vite,
  `@vitejs/*`, tailwindcss, `@tailwindcss/*`, laravel-vite-plugin, wayfinder,
  `@inertiajs/*`, inertiajs/inertia-laravel, laravel/framework, laravel/fortify.
  Companions that move together: `inertiajs/inertia-laravel` + `@inertiajs/vue3`,
  `pestphp/pest` + `pestphp/pest-plugin-laravel`. Upgrade guides: laravel.com/docs/<v>/upgrade,
  the Inertia upgrade guide, pestphp.com, vitest.dev/guide/migration,
  vite.dev/guide/migration. Config diff: `diff config/<file>.php vendor/laravel/framework/config/<file>.php`
  (or the package's stub, e.g. `vendor/laravel/fortify/stubs/fortify.php`); never
  `vendor:publish --force`. A failed bump gets its reason recorded in `docs/ROADMAP.md`.
- **Held packages:**
  - `@vue/test-utils` pinned to exactly `2.4.6`: 2.6 pulls `js-beautify` 2.x, which
    adds a glob advisory (GHSA-3g3m-2fjr-6pw4) and a Node `^22.22.2` floor. Re-check
    when `js-beautify` moves off glob 13.
  - `@types/node` held at CI's Node major (22) by an ignore rule in `dependabot.yml`.
    When CI moves Node majors, update that rule.
- **Tooling traps:**
  - vue-tsc 3.3.14 and earlier: any attribute value containing `//` inside a scoped
    slot (`<Form v-slot="{ errors }">`) makes later slot props "Cannot find name".
    `settings/Profile.vue` has a comment about it. On a vue-tsc bump, test
    `placeholder="a//b"` inside that slot; if it type-checks, remove the comment.
  - `@playwright/test` bumps need `npx playwright install chromium`.
  - Native optional packages (`@rollup/rollup-*`, `@tailwindcss/oxide-*`,
    `lightningcss-*`) are pinned in `optionalDependencies` for Linux and Windows, and ignored in `dependabot.yml`.
    Update them in the same PR if a tooling bump breaks CI with a missing binding.
  - A Pint upgrade that wants to reformat a shipped migration: add it to `notPath` in
    `pint.json`.
  - Any worktree (dependency PRs, review-tests' base listing, before/after
    baselines) follows **Run → Worktree setup**: copy `.env` from the main checkout,
    install for real (never symlink `vendor/`), then generate Wayfinder.

## Kit candidates

<!--
Format: - YYYY-MM-DD (<kit skill, or "new">): <lesson>. Evidence: <commit/PR/what happened>
-->

- 2026-12-04 (kit-dev:work-step): the docs rule ("update CLAUDE.md, the README, and
  the profile") depends on remembering which docs mention a change. Make it
  mechanical: for each name the diff changes (scripts, workflow triggers, config
  keys, versions), `git grep -n '<name>' -- '*.md'` and fix or confirm every hit in
  the same PR. Evidence: #103 updated CLAUDE.md and the profile but missed the
  README's CI-trigger line until a later audit.
- 2026-12-04 (kit-dev:wrap-up, or a phase-end checklist): audit every README and doc
  against the code once per phase (scripts that exist, versions, links, claims about
  CI), delegated to a read-only auditor. A per-PR grep can't catch claims no diff
  touches. Evidence: #103's audit found about 10 stale claims, including
  "coverage thresholds are enforced" (never true) and a broken link.
- 2026-12-04 (kit-dev:work-step, docs guidance): don't write numbers that change with
  every PR (test counts, durations) or facts copied from config (schedules, versions)
  into docs. Link to the source file; put counts in the PR test plan, where they're
  dated. Evidence: every hard-coded count in rd-blog was stale (912 and 906 vs 994),
  and the README said Dependabot ran weekly when it's monthly.
- 2026-12-04 (kit-dev:work-step, formatting commits): a reformat isn't automatically
  behavior-free. Plugins such as prettier-plugin-organize-imports remove and reorder
  imports. Compare each file's imported names before and after, and run the tests.
  Evidence: #103's `tests/frontend` reformat, checked with an import-diff script.
- 2026-12-04 (new: kit-testing:mutation-testing): scoped mutation runs (`pest --mutate`,
  Stryker, Infection) on the classes a change touches; the coverage-driver
  requirement; telling equivalent mutants from missing tests; a CI check on changed
  files. `review-tests`' `mutate.sh` only covers hand-picked single-line mutations.
  Evidence: ROADMAP Phase 1 step 1 and the Phase 2 CI item; no local coverage driver.
- 2026-12-04 (kit-dev:run-locally or new mutation-testing skill): `pecl install` of a
  C extension (PCOV) on Homebrew PHP fails with "'pcre2.h' file not found"; set
  `CPPFLAGS="-I$(brew --prefix pcre2)/include"`. Record the reinstall step, since a
  PHP minor upgrade drops PECL extensions. Evidence: PCOV install, 2026-12-04.
- 2026-12-04 (new: kit-dev:debug): a debugging routine. Reproduce first (failing test
  or scratch check); rule out hidden environment state before code (rate limiters,
  cache, sessions, a stale build); read server-log timings as clues; confirm a guess
  in the framework's source, not from memory; bisect with git for regressions.
  Evidence: the 2FA setup PR's browser check failed on reruns. A 0.2 ms login POST
  with no password hashing pointed at the rate limiter, and Laravel's
  `ThrottleRequests::resolveRequestSignature` showed unnamed throttles share one
  per-user key, which was a real bug in the new route.
- 2026-12-04 (kit-browser:browser-check): auth rate limiters and sessions live in the
  dev database (or cache) and persist between check runs. Runs that share a user must
  run serially (`--workers=1`), and the user helper should clear the limiter keys the
  flow uses. Evidence: the 2FA setup PR, two false failures (a parallel password reset
  race, then Fortify's 5/min login limit) before the helper cleared the keys.
- 2026-12-04 (kit-testing, review-tests or a new skill): "invariant tests" that sweep
  every route for a rule that must always hold (GET never writes; every admin route
  hits a policy; every state change is rate limited separately), instead of per-route
  tests that miss a route. Per-route tests also can't catch the Back-button class:
  check that pages with secrets encrypt browser history. Evidence: the 2FA GET wrote
  to the database (the original lockout), and the 2FA setup PR's review found recovery
  codes readable from `history.state`.
- 2026-12-04 (new: kit-ci:static-analysis): adopting PHPStan/Larastan, `tsc --strict`,
  or mypy: a starting level, a baseline that may only shrink, and raising the level
  one PR at a time. Evidence: ROADMAP Phase 1 Larastan item.
- 2026-12-04 (new: kit-dev:prune): prove code is dead before deleting it (routes,
  container bindings, dynamic calls, config), delete tests that exist only for it,
  and remove schema through a new migration with a CI rollback check. Evidence:
  ROADMAP Phase 2 (HasBatchOperations, ExplainQuery, index migrations).
