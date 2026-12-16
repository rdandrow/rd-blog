---
name: split-large-component
description: Split an oversized Vue page or component (Phase 2's "no Vue file over about 400 lines" rule) without changing what it does or how it looks. Characterize first, move logic into tested modules, share duplicated fields as components, then prove the result with mutation checks and an exact pixel diff against develop. Use for any Vue file that grows past the limit, and when pulling logic out of a page into a tested module (the dashboard, the post page, the listings, the search panel, and the editor were split this way).
---

The procedure PR "chore/split-post-editor" used on `MarkdownEditor.vue` (1,690 lines)
and the post Create/Edit pages. Run it inside `kit-dev:work-step`: it replaces that
skill's step 4 for a split, and the rest (baseline, review, PR) still applies.

## 1. Pin today's behavior before touching it

1. List what the file does that a user would notice: clicks, keys, uploads, what
   shows when. The existing tests mostly check rendering (they were written after
   the code), so most of this list is untested.
2. Write behavior tests against the **current** file, through the DOM (`mount`,
   `trigger`, `attachTo: document.body` for focus). Put them in a new
   `<Name>Behavior.test.ts` or the page's test file.
   Share fixtures in a `<name>Fixtures.ts` beside the tests, and build expected dates
   and times with the same `toLocale...` options the code uses plus an explicit
   `timeZone`, never a literal like "Apr 14, 2026": the code formats in the reader's
   locale, and a literal fails under `LC_ALL=de_DE.UTF-8` (run the new tests once
   that way).
3. Run them, **and `npm run types`**: they must **pass** on the old code. (The
   dashboard's pinning commit went in with two type errors in its fixtures, because
   only Vitest was run.) A failure here is either a wrong
   test or a bug. A bug gets its own commit later, test-first; don't fold it into
   the split.

## 2. Move logic out, test-first

- Pure logic (text edits, parsing, validation, maps of keys to actions) goes to
  `resources/js/lib/<topic>.ts`, tested in `tests/frontend/lib/`. Write the test
  first; it fails on the missing module, which is the right reason.
- Move the code **unchanged**. If something looks wrong while moving it, write it down,
  keep it as it is, and fix it in a separate commit.
- State with a lifecycle (auto-save, timers, listeners) goes to a composable in
  `resources/js/composables/`.
- Set-up that runs on import (registering Chart.js parts, a global plugin) moves with
  the component that needs it, not the page: otherwise the new component only works
  when the page was imported first. Test it directly (an import, then the registry),
  since page tests usually replace such components: `chartRegistration.test.ts`
  empties Chart.js's registry first, because `vi.resetModules()` doesn't reload
  packages from `node_modules`.
- Payload types the page declared go in the lib module, and the fixtures take them
  from there.

## 3. Split the template

- Child components under `resources/js/components/<feature>/`. Keep the parent's
  import path, so callers and mocks don't change.
- Form fields: `defineModel` per field (`v-model:title="form.title"`), never a
  `form` prop mutated in place (`vue/no-mutating-props`). Arrays: emit a new array.
- Things only one caller needs (copy that differs, an extra panel) go in a prop such
  as `editing`, or stay in the page. Keep every id, label, and text the tests and
  users rely on.
- Data-driven repetition (toolbar buttons, help lists) beats copy-pasted markup,
  but the rendered HTML should stay the same.
- Two copies that turn out to differ (a link that is `<a>` on one page and Inertia's
  `Link` on the other, a class one copy lacks) become one component with a prop per
  difference, a test per prop, and a roadmap item to pick one. Don't unify them in
  the split.
- A scoped `<style>` block stops applying to markup that moves into a child (only
  the child's root element keeps it). Check each rule: delete it if a global rule
  already does the same, or move it with the markup; the pixel diff settles it.
- A split must not change the look. Don't take a "while I'm here" layout
  change: put it on the roadmap.

## 4. Prove it

1. All tests pass, the old ones included. If an old test needs a change, change
   only its set-up (a reactive `useForm` mock, a `flushPromises` between events; see
   the profile's **Testing traps**), never its assertions, and list it in the PR's
   "Changed existing tests".
2. Mutation-check the new tests with `kit-testing:review-tests`' `mutate.sh`: delete
   each wiring line (an emit, a listener, a guard) and each condition, one at a
   time. Survivors mean untested behavior: add a test. If a survivor shows a "bug" has
   no visible effect, correct what you wrote about it.
   Keep the spec file in the scratchpad and run the whole of it again after fixing
   review findings; `| grep -E '^\| [0-9]' | grep -v '| killed |'` prints only what
   needs reading. Put the spec's rows in the PR, so "all killed" can be checked.
3. Browser: before/after with the harness's compare mode (profile **Browser**), on
   every page that uses the file, all four variants. Then diff the pixels exactly,
   because 1% of a full page can hide a changed label:

   ```sh
   cp .claude/skills/split-large-component/pixdiff.mjs ./_pixdiff.mjs   # needs @playwright/test's resolution
   node ./_pixdiff.mjs "$BROWSER_OUT/baseline" "$BROWSER_OUT/shots"; rm ./_pixdiff.mjs
   ```

   Clear `$BROWSER_OUT/shots` first, then take the "after" shots in screenshot mode
   (no `BROWSER_COMPARE`) so they land there. Expect `identical` for every file
   (exit 0); read any difference, and rerun any page reported missing.
   **Compare a build with a build.** The develop baseline is a production build, so
   take the "after" shots from one too: stop `composer dev`, `npm run build`,
   `rm -f public/hot`, `php artisan serve --port=8000`, and set
   `BROWSER_ALLOW_BUILD=1`. Against the Vite dev server, a post's `h3` headings
   differed by a few hundred pixels on every shot, because the minified CSS rounds
   the typography plugin's `em` sizes (23.9999px against 24px).

   Seeded posts load pictures from picsum (random on every request) and Unsplash
   (some gone). Serve one fixed image for both runs:
   `page.route(/images\.unsplash\.com|picsum\.photos/, (route) => route.fulfill({ contentType: 'image/png', body: <a 1x1 PNG> }))`.

   A page with canvas charts, a time stamp, or states behind a click (the
   dashboard's scope switch) needs a scratch check instead of `pages.check`: use
   `stableShot` from `stable-shot.ts` in this directory, and shoot each state. Pick
   roles that reach every section (only a master admin sees the dashboard's global
   scope). Read the run's own lines (`grep -E '✘|passed|failed'`), not its tail:
   "1 passed" can be the login step alone, with every check failed.
4. A scratch check (`tests/browser/_scratch-*.check.ts`) for the interactions:
   keyboard shortcuts, uploads, and an actual save, against the dev server. Delete it
   afterwards. Find elements by role or a scoped CSS locator, not `getByText` with
   text you typed: it ignores case and matches any element whose whole text contains
   the string, so "my comment reply" also matches the card of "my comment", which
   ends with its "Reply" button. Clear the rate limiter between runs
   (`php artisan cache:clear`): the social routes allow ten requests a minute.
5. Line counts in the PR: before, after, and each new file.
