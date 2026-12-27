# rd-blog

A multi-author blog. Laravel 13 (PHP 8.4 in CI) · Inertia 3 · Vue 3 + TypeScript ·
Tailwind v4 · shadcn-vue (reka-ui) · Fortify (auth, mandatory 2FA) · PostgreSQL 16 ·
Pest 4 + Vitest 4.

**Current work is the cleanup in `docs/ROADMAP.md`.** Read it before starting anything.
It lists every known issue and which phase fixes it.

## Skills: load before acting

The shared workflows come from the
[agent-skills-kit](https://github.com/rdandrow/agent-skills-kit) plugins enabled in
`.claude/settings.json`. This repo's facts (commands, ports, harness variables, held
packages) are in `.claude/project-profile.md`, which every kit skill reads first.

- `kit-dev:work-step`: any roadmap item, bug fix, or feature. Covers branch →
  baseline → test-first → verify → review → PR. Every change to how the app behaves goes
  through it, however small (a one-line rule, a changed default): load it before the
  first edit.
- `kit-testing:review-tests`: before trusting, rewriting, or deleting existing tests,
  and after `/code-review` on any branch that changes tests.
- `kit-dev:run-locally`: the dev server and running the app, with the local
  `postgres-local` skill for PostgreSQL (setup, start/stop, stale test databases).
- `kit-ci:dependency-upgrades`: Dependabot PRs and alerts, `npm audit` /
  `composer audit` fixes, and major upgrades (Phase 3).
- `kit-browser:browser-check`: see and drive the running app in Chromium through the
  `tests/browser` harness (screenshots in light, dark, desktop, and phone; console and
  network errors; logged-in pages through 2FA; before/after diffs against develop;
  screenshots as PR evidence). Use it for every user-visible change.
- `kit-dev:wrap-up`: at the end of a session. General lessons go in
  `.claude/kit-candidates.md`.
- `split-large-component` (local): splitting an oversized Vue file (Phase 2's size
  rule) without changing its behavior or look.
- `kit-agents:delegate`: when answering means reading across many files or docs (an
  audit, mapping tests to requirements, checking official docs before an upgrade).
  Load it first: it picks the read-only sub-agent and must be followed to verify
  every finding before acting. Always call those agents by their full `kit-agents:`
  names.

## Commands

```sh
composer test            # Pest, parallel (needs local Postgres; see postgres-local)
composer test:sequential # Pest without --parallel, for debugging
npm run test:run         # Vitest (tests/frontend), once
npm run types            # vue-tsc --noEmit; `vite build` does NOT type-check
npm run lint:check       # ESLint, check-only (`npm run lint` auto-fixes)
npm run format:check     # Prettier on resources/, tests/frontend/, tests/browser/ (`npm run format` writes)
composer analyse         # PHPStan/Larastan, level 5, no baseline: fix new errors
vendor/bin/pint --test   # PHP style, check-only (`vendor/bin/pint` writes)
npm run build            # production assets
composer dev             # server + queue + logs + vite
npx playwright test      # browser checks against the running app (see kit-browser:browser-check)
                         # flows.check: real forms, uploads, 2FA, and history, which Vitest mocks
```

CI runs all of the check-only commands (`lint.yml`) and both test suites
(`tests.yml`). Run them before every commit, and don't commit a red suite.

`npm run types` needs the gitignored Wayfinder output. Vite generates it locally; on a
fresh clone, or in CI, run `php artisan wayfinder:generate --with-form` first. If you
change the `wayfinder()` options in `vite.config.ts`, update that flag in `lint.yml`
too.

## Where things live

- Routes: `routes/web.php` (public, admin, social) and `routes/settings.php`.
- Roles: `users.role` is `master_admin`, `admin`, or `member`. The checks are
  `User::isMasterAdmin()` / `isAdmin()` / `isRegularAdmin()` / `isMember()` and the
  `admin` / `master.admin` / `ensure.2fa` middleware.
- Authorization: `app/Policies`, called from FormRequest `authorize()` or
  `$this->authorize()`. Middleware is not a substitute for a policy.
- Business logic: `app/Services` (`BlogPostService`, `DashboardMetricsService`, ...).
  Controllers stay thin.
- Caching: `app/Services/Concerns/CachesBlogData.php` uses versioned keys that
  `BlogPost::invalidateBlogCache()` bumps on save and delete.
  The cache only reads back the classes `config/cache.php` lists: add a newly cached
  class there, with a case in `CacheRoundTripTest`. Sessions are JSON: plain values only.
- Frontend: pages in `resources/js/pages`, shared types in
  `resources/js/types/index.d.ts` (keep them in sync with what the server sends,
  especially `HandleInertiaRequests::share`), and generated shadcn components in
  `resources/js/components/ui` (excluded from ESLint; don't hand-edit them).
- Frontend logic lives outside pages: pure functions in `resources/js/lib` (tested
  in `tests/frontend/lib`), state with a lifecycle in `resources/js/composables`,
  and a page's parts in `resources/js/components/<feature>` (`dashboard`, `blog`,
  `search`, `markdown-editor`, `blog-post-form`). Keep Vue files under about 400
  lines; the `split-large-component` skill has the procedure.
- `resources/js/actions`, `resources/js/routes`, and `resources/js/wayfinder` are
  generated by Wayfinder and gitignored.

## Rules

- **Test-first.** For any behavior change, write the test, run it, see it fail for the
  right reason, then implement. Bug fixes start with a test that reproduces the bug.
  Styling and copy don't need tests first.
- **Existing tests were written after the code.** A passing test may lock in a bug
  (for example, `BlogPostPolicyTest` used to assert that any user can create posts). When
  the intended behavior is unclear, ask; don't assume the test is right.
- **Authorization belongs in policies.** Every admin and owner action needs a policy
  check, even when middleware already guards the route.
- **Requests that change state are never GETs.**
- **No new infrastructure without a stated need**: indexes, caching layers,
  monitoring, batch helpers, and docs included. The roadmap's Phase 2 exists because
  this happened before. Ask first.
- Never edit a migration that has already shipped. Add a new one. That includes
  formatter changes: when a Pint upgrade wants to touch a shipped migration, add the
  file to `notPath` in `pint.json` instead.
- One branch per roadmap item, merged through a PR into `develop`. Never commit to
  `develop` or `main` directly. Releases are a PR from `develop` into `main`. Push
  and open PRs only when asked.
- Formatting-only commits go in `.git-blame-ignore-revs`.
- **Leave no running state behind.** When you finish, stop any Postgres server, dev
  server, or Vite process you started, and drop the parallel test databases. See
  `kit-dev:run-locally` and `postgres-local`. Never use `brew services start`, which launches the server at login.
- Versions here are newer than most training data. Check the official Laravel,
  Inertia, Fortify, Pest, and Vitest docs rather than relying on memory.
