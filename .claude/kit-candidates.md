# Kit candidates

<!--
General lessons from this repo that could improve the shared kit skills. The
work-step and wrap-up skills add them; the kit's harvest step reads them, brings each one into the
kit without project names, and reports the new status of each line it decided.
They live here, not in the project profile, so the skills that read the profile
don't read this list too.

Format, one lesson per entry:
  - KC-<n> [<status>] YYYY-MM-DD (<target>): <lesson>. Evidence: <commit/PR/what happened>
An entry that runs longer goes on over lines indented under it (a second paragraph
too, after a blank line, indented the same); an unindented line is read as a
malformed entry of its own. Two lessons are two entries, even from one incident:
an entry has one status, and the kit may take one lesson and decline the other.

<target> is the kit skill the lesson would change (kit-dev:run-locally). For a
procedure or guidance no kit skill holds, it is "new: <plugin>:<name>", the skill it
could become, and the lesson names the local skill it lives in here, if there is one
(.claude/skills/<name>/).

<n> counts up in this file: the next ID is one more than the highest here. Two
branches can pick the same number at once; the harvest renumbers the later line.
Status is one of:
  open               waiting for a harvest
  covered kit#<PR>   the kit took it in that PR
  deferred           the kit is waiting on a condition the harvest named (a
                     decision, a prototype, usage data). The harvest's report
                     says which, and the kit keeps the date it looks again
  declined           the kit won't take it; it stays a note for this repo
A covered line shrinks to
  - KC-<n> [covered kit#<PR>] YYYY-MM-DD (<target>): <one-line summary>
with no Evidence part: the kit now holds the lesson. If it named a local skill, the
summary keeps that path ("Local skill: .claude/skills/<name>/."), and the local
skill is deleted once this repo has the kit's. Deferred and declined lines keep
their evidence (a later harvest weighs it again, and a declined line stays this
repo's note). Never delete a line, so its ID isn't reused. Lines in the older
format (no ID) are still read; they get IDs when a harvest's report is applied.
-->

- KC-1 [covered kit#38] 2026-12-04 (kit-dev:work-step): grep the docs for each name a diff changes, in the same PR
- KC-2 [covered kit#38] 2026-12-04 (kit-dev:wrap-up, or a phase-end checklist): audit the docs against the code when an item finishes a phase
- KC-3 [covered kit#38] 2026-12-04 (kit-dev:work-step, docs guidance): no per-PR numbers or config copies in prose docs; link the source
- KC-4 [covered kit#38] 2026-12-04 (kit-dev:work-step, formatting commits): a formatter plugin can remove imports: compare imported names and run the tests
- KC-5 [covered kit#74] 2026-12-04 (new: kit-testing:mutation-testing): Scoped mutation-tool runs, equivalent mutants, timeouts, declarations, and a report-only CI run: kit-testing:review-tests mutation.md ("With a mutation tool")
- KC-6 [declined] 2026-12-04 (kit-dev:run-locally or new mutation-testing skill): `pecl install` of a C extension (PCOV) on Homebrew PHP fails with "'pcre2.h' file not found"; set `CPPFLAGS="-I$(brew --prefix pcre2)/include"`. Record the reinstall step, since a PHP minor upgrade drops PECL extensions. Evidence: PCOV install, 2026-12-04.
- KC-7 [declined] 2026-12-04 (new: kit-dev:debug): a debugging routine. Reproduce first (failing test or scratch check); rule out hidden environment state before code (rate limiters, cache, sessions, a stale build); read server-log timings as clues; confirm a guess in the framework's source, not from memory; bisect with git for regressions. Evidence: the 2FA setup PR's browser check failed on reruns. A 0.2 ms login POST with no password hashing pointed at the rate limiter, and Laravel's `ThrottleRequests::resolveRequestSignature` showed unnamed throttles share one per-user key, which was a real bug in the new route.
- KC-8 [covered kit#38] 2026-12-04 (kit-browser:browser-check): auth rate limiters persist between browser checks: run shared-user checks serially and clear the limiter keys
- KC-9 [covered kit#38] 2026-12-04 (kit-testing, review-tests or a new skill): sweep every route for rules that must always hold
- KC-10 [covered kit#40] 2026-12-04 (new: kit-ci:static-analysis): kit-ci:quality-gates covers adopting or tightening a checker
- KC-11 [covered kit#74] 2026-12-04 (new: kit-dev:prune): Prove code, schema, and build inputs unused before removing them: kit-dev:work-step removing-code.md
- KC-12 [covered kit#74] 2026-12-12 (kit-dev:work-step): After git rm every deletion is staged: check each commit's contents (kit-dev:work-step commits.md)
- KC-13 [covered kit#74] 2026-12-12 (new: kit-dev:prune, with KC-11): Find unused indexes without production statistics by EXPLAIN on a copy: kit-dev:work-step removing-code.md
- KC-14 [covered kit#74] 2026-12-12 (kit-testing:review-tests, mutation section): A "must not happen" test needs the mutation that makes it happen, and a setup write that really writes: kit-testing:review-tests mutation.md
- KC-15 [covered kit#74] 2026-12-12 (new: kit-dev:prune, with KC-11): Compare clean builds with and without a build input before removing it: kit-dev:work-step removing-code.md
- KC-16 [covered kit#86] 2026-12-14 (kit-dev:work-step, step 2 baseline): work-step step 2: green only with a test count
- KC-17 [covered kit#86] 2026-12-14 (new: kit-dev:split-component): work-step refactoring.md, opened from step 4 Local skill: .claude/skills/split-large-component/.
- KC-18 [covered kit#86] 2026-12-14 (kit-dev:work-step, commit and PR text): work-step step 7: say what a bug did only once reproduced
- KC-19 [covered kit#83] 2026-12-14 (kit-testing:review-tests, or kit-testing:playwright-e2e for keyboard tests): A Shift+digit shortcut tested with the unshifted key: kit-testing review-tests quick checklist
- KC-20 [covered kit#83] 2026-12-14 (kit-dev:work-step, PR test plan; kit-testing:review-tests, mutation section): A test plan's "all killed" lists the mutations; a faked setTimeout needs a faked clearTimeout: review-tests mutation.md and quick checklist
- KC-21 [covered kit#87] 2026-12-15 (kit-browser:browser-check, before/after section): Canvas charts redraw on resize; mask that matches nothing; hide and assert the count: kit-browser browser-check before-after.md Local skill: .claude/skills/split-large-component/.
- KC-22 [covered kit#83] 2026-12-15 (kit-browser:browser-check, or kit-testing:playwright-debug): Read every count of a Playwright summary (a setup project's "1 passed"): kit-testing playwright-debug step 1
- KC-23 [covered kit#83] 2026-12-15 (kit-testing:review-tests, quick checklist): Locale-formatted literals; run new formatting tests once under another locale: review-tests quick checklist
- KC-24 [declined] 2026-12-15 (kit-dev:work-step, step 6): while `/code-review` runs in the background, the tree and HEAD must stay as they are, but the next item's characterization tests can be written as new untracked files against the current code: they aren't in the review's range, and they move to the next branch with `git switch -c`. Evidence: rd-blog chore/split-dashboard, 86 pinning tests for the next four files written and passing during a four-minute review.
- KC-25 [covered kit#86] 2026-12-15 (kit-dev:work-step, step 4): work-step step 4: run the type checker before a tests-only commit
- KC-26 [covered kit#87] 2026-12-15 (kit-browser:browser-check, before/after section): Serve both sides as production builds; minifier rounding: browser-check before-after.md
- KC-27 [covered kit#87] 2026-12-15 (kit-browser:browser-check, before/after section): Route per-request hosts to one fixed response in both runs: browser-check before-after.md
- KC-28 [covered kit#83] 2026-12-15 (kit-testing:playwright-e2e, locator priority): getByText matches a substring of an ancestor's text; print what a locator matched: playwright-e2e cases-and-traps.md
- KC-29 [covered kit#87] 2026-12-15 (kit-agents:codebase-auditor): A failed search tool is reported first; a brief for every file carries the list: kit-agents codebase-auditor, delegate
- KC-30 [covered kit#86] 2026-12-16 (kit-testing:review-tests, mutation section; kit-dev:audit-pr, lenses): audit-pr lenses.md and refactoring.md: set-up run on import
