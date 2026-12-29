# Tests

How the suites are laid out and where a new test goes. The commands are in
[CLAUDE.md](../../CLAUDE.md), and the traps that have caused flaky or vacuous tests
here are in the **Test** section of
[.claude/project-profile.md](../../.claude/project-profile.md). Test names say what
each test covers, so this guide doesn't list them.

## Backend: Pest (`tests/Feature`, `tests/Unit`)

The suite runs against a real PostgreSQL database (`rd_blog_test`, from
`phpunit.xml`), never SQLite: search, JSONB, and partial indexes are
Postgres-only. `composer test` runs it in parallel, and each worker creates its
own database, so the database user needs `CREATEDB`.

| Testing | Goes in |
|---|---|
| HTTP: routes, redirects, auth, roles, validation, flash messages | `tests/Feature/<area>/` (`Admin`, `Auth`, `Public`, `Settings`, `Social`) |
| Rules that must hold for every route (GETs never write, rate limits, middleware) | `tests/Feature/System/` |
| Console commands and the schedule | `tests/Feature/Commands/` or `tests/Feature/<Command>Test.php` |
| Schema: migrations, indexes, the full-text search index | `tests/Feature/PostgreSQL*Test.php`, `BlogPostViewsMigrationTest.php` |
| Policies, services, models, actions, listeners, form requests | `tests/Unit/`, mirroring `app/` |

`tests/Pest.php` holds the shared pieces: factory shortcuts
(`createTestAdmin()`, `createTestMasterAdmin()`, `createTestMember()`,
`createPublishedPost()`, `createDraftPost()`, `createComment()`), request helpers
(`authenticatedGet()` and friends), and custom expectations
(`toBeSuccessfulInertiaResponse()`, `toBeForbidden()`, `toRedirectToLogin()`,
`toHaveValidationError()`, `toHaveEfficientQueryCount()`, ...). More assertion
helpers are in `tests/Traits/`. Use the `createTest*` helpers for users: they add
confirmed 2FA (`->withTwoFactor()`), which every route behind `ensure.2fa` needs. A
bare `User::factory()` user has none and is redirected to 2FA setup.

Most tests also carry Pest groups (`->group('blog-posts', 'admin')`) that cut
across directories, so `vendor/bin/pest --group=comments` runs the comment feature tests.
`vendor/bin/pest --list-groups` lists them.

Snapshots live in `tests/.pest/snapshots`. Never update one without checking the
new output against what the page should show.

## Frontend: Vitest (`tests/frontend`)

Mirrors `resources/js`: `components/`, `composables/`, `lib/`, `pages/`. `setup.ts` mocks
Inertia and the browser APIs happy-dom lacks; [tests/frontend/README.md](../frontend/README.md)
covers it.

## Browser checks (`tests/browser`)

Playwright checks against the running app, for looking at pages in light and dark
mode at desktop and phone widths. They aren't a CI suite yet (roadmap Phase 4). The
**Browser** section of the project profile explains how to run them and log in as
each role.
