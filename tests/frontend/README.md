# Frontend tests

Vitest with `@vue/test-utils` and Testing Library, in a `happy-dom` environment
(the `test` block of `vite.config.ts`). The layout mirrors `resources/js`:
`components/`, `composables/`, `pages/`. Commands are in
[CLAUDE.md](../../CLAUDE.md); `npm test` watches and `npm run test:ui` opens the UI.
`npm run test:coverage` prints a coverage report and then exits 1: `vite.config.ts`
sets thresholds (85% of lines, functions, and statements, 80% of branches) that the
suite is far below (about 52% of lines). CI doesn't run it, so read the report and
ignore the exit code.

## What `setup.ts` already does

- Replaces `localStorage` and `sessionStorage` with one in-memory store.
- Mocks `@inertiajs/vue3`'s `router` (`get`, `post`, `put`, `patch`, `delete`,
  `reload`, `visit`, `on`) and `usePage()`, which returns an admin user. That
  `usePage` is a plain function, not a spy, so `vi.mocked(usePage).mockReturnValue()`
  fails on it. A page that needs other props mocks `@inertiajs/vue3` again in its
  own file, with `usePage: vi.fn()` (see `pages/Blog.test.ts`).
- Adds a `csrf-token` meta tag and a `window.matchMedia` that never matches.
- **Silences `console.warn` and `console.error`.** Vue's warnings (a missing prop,
  an unknown component) don't show up in test output. When a test misbehaves for
  no visible reason, spy on them to see what Vue said.

`vite.config.ts` restores mocks, stubbed env vars, and stubbed globals after each
test, so a test doesn't need its own cleanup for those. Every test must still pass
alone and under `--sequence.shuffle`.

The traps that have caused flaky tests here (time zones, order dependence) are in
the **Test** section of [.claude/project-profile.md](../../.claude/project-profile.md).
