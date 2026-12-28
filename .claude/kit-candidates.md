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
- KC-31 [open] 2026-12-22 (kit-ci:dependency-upgrades, steps 1 and 4): a package's security fix can live in code the app copied from it, so the bump clears the audit but not the hole. After a bump, compare every published copy (a provider, a stub, a config file) with the package's new version, not only config, and grep the repo for the package's internal names (cache keys, limiter names). Evidence: Fortify 1.45's login-throttle fix needed our own `login` limiter to use its new key (the advisory says so; `composer audit` was clean without it), and a renamed cache key broke the browser harness's login helper.
- KC-32 [open] 2026-12-22 (kit-ci:dependency-upgrades, step 4): in a framework major, separate what the framework's defaults change for an existing app from what only its new-app skeleton sets. Diff both (the installed package's config before and after, and the skeleton repo's two branches), then check what the code does when the key is absent. Evidence: Laravel 13's guide lists `serializable_classes => false` and JSON sessions as changed defaults, but only `laravel/laravel` sets them; an upgraded app keeps the old behavior.
- KC-33 [open] 2026-12-22 (kit-ci:dependency-upgrades, step 4): for Composer, use `composer update <pkgs> -W --minimal-changes`, plus `--with <pkg>:<version>` when the newest release is hours old. Plain `-W` moves every shared dependency to its latest major. Evidence: the Laravel 13 bump changed 35 packages (Symfony 7 to 8, Guzzle 7 to 8) with `-W` alone and 4 with `--minimal-changes`.
- KC-34 [open] 2026-12-22 (kit-ci:dependency-upgrades, step 1; kit-ci:ci-github-actions): run the audit commands before picking the next upgrade, and don't leave an audit job on `continue-on-error` once it's clean: a green job with findings in its log is read as clean. Evidence: 35 advisories in 10 packages built up in 12 days behind a green `audit` job, found only because an unrelated `composer update` was followed by an audit.
- KC-35 [open] 2026-12-22 (kit-testing:review-tests, or kit-ci:dependency-upgrades step 1's "which test tiers can see this bump"): an in-memory cache or session store in tests hands back the same object, so it can't see a change in how values are serialized. Before a framework major, add a test that writes and reads each cached value through the store production uses, and requires the second read to run no other query. Evidence: with Laravel 13's new-app cache setting on, 9 of 10 such tests fail; the suite's array store serializes nothing.
- KC-36 [open] 2026-12-22 (kit-testing:review-tests, untrusted-input.md or the quick checklist): a model's hidden-fields list covers arrays and JSON, not a cache or queue that serializes the object, so a cached model carries its password hash and tokens. Test for the secret values, not the column names (the serialized object holds its own hidden list, so the names always appear), and check that each value the test looks for is set. Evidence: rd-blog's cached post lists held their authors' 2FA secrets; the first version of the test failed on names, and the second would have skipped an unset remember token but for a count check.
- KC-37 [open] 2026-12-23 (kit-ci:dependency-upgrades, step 4's config diff): read the new config keys for features that are on by default, not only for renamed ones, and ask of each what it writes or sends and whether its redaction list knows this app's field names. Evidence: Inertia 3's DevTools are on when the environment is local and save every page's props to an un-ignored storage folder. Their list hides `secret` but not this app's `secretKey`, `qrCode`, or `recoveryCodes`, so visiting the 2FA setup page wrote them to disk in plain text. Every existing test passed. Adding those names to the list wasn't enough either: another endpoint returns the codes as a bare list, and three review rounds each found another way through (a login form's field, a URL path, the Referer header), so turn such a feature off rather than document a safe setup.
- KC-38 [open] 2026-12-23 (kit-ci:dependency-upgrades, step 1's "which test tiers can see this bump"): grep the unit tests for mocks of the package being bumped. Where every page test mocks it, a green unit suite says nothing about the bump, and the evidence has to come from driving real flows (a rejected form, a file upload, Back, a server error, logout), kept as a committed check for the next major. Evidence: 2096 Vitest tests passed on Inertia 3 with `@inertiajs/vue3` mocked in all of the page tests; rd-blog's `tests/browser/flows.check.ts` now covers it.
- KC-39 [open] 2026-12-23 (kit-testing:review-tests, mutation.md or the quick checklist): when an upgrade turns a `false` field into an absent one, the adapted "is absent" assertion needs its own mutation. In Pest, `expect($a)->key->toBeTrue()->not->toHaveKey('b')` doesn't check `$a`: after `->key`, `->not` applies to the wrong value, so it always passes. Use a separate `->and($a)->not->toHaveKey('b')`. Evidence: the first version of rd-blog's clearHistory assertion passed with the bug put back.
- KC-40 [open] 2026-12-26 (kit-testing:review-tests, section 4 flakiness): when a fixed wait in a unit test is the suspected cause of a flake, repeats and load may never show it. Slow the thing being waited on (wrap the call in a 100 ms timer in a scratch edit): the old test must fail with the same error and the fixed one must pass. Evidence: rd-blog's upload test failed once in a full run, then passed 15 repeats and 24 runs under load; a slowed `FileReader` failed it with the same message, along with three siblings that hadn't flaked yet.
- KC-41 [open] 2026-12-26 (kit-ci:dependency-upgrades, step 4; kit-dev:work-step, step 2): after a test-runner major, compare the exit code as well as the counts, and when they disagree, rerun without parallel workers and with every issue type shown. A runner can fail on its own warning and not print it. Evidence: Pest 5 passed the same 1120 tests and 4754 assertions but exited 1; `--parallel` printed nothing, and the serial run named the cause, a group called `n+1` (PHPUnit 13 gave `+` a meaning in group names). Neither the upgrade guide nor a docs audit of the repo predicted it.
- KC-42 [open] 2026-12-26 (kit-testing:review-tests, sections 0 and 3): a runner's list command can change what it lists between majors, so a before/after list isn't proof that tests were kept or lost. Compare the names each side actually ran (a JSON report), with quotes stripped, since titles are formatted differently too. Evidence: `vitest list` went from 2096 lines to 2034 on Vitest 5 (each `it.each` printed once) while the same 2096 tests ran.
- KC-43 [open] 2026-12-26 (kit-ci:dependency-upgrades, step 4): after a tooling major, look for what it makes dead: native-binding pins and Dependabot ignore rules for packages that left the tree, and local workarounds the new release fixes itself. Grep the config's comments for the reason each workaround exists, then remove it and rerun the case it was for. Evidence: Vite 8 dropped Rollup, leaving two pins and an ignore rule for it, and laravel-vite-plugin 3.2 fixed the hot-file bug `vite.config.ts` worked around.
- KC-44 [open] 2026-12-26 (kit-browser:browser-check, before-after.md): shoot the base twice before changing anything, and diff those two runs. It proves the noise is gone, so every later difference belongs to the branch. One server can do both sides when only the built assets change. Evidence: rd-blog's Vite 8 bump, 52 shots identical base to base, then 52 identical base to branch.
- KC-45 [open] 2026-12-26 (kit-ci:dependency-upgrades, steps 1 and 4): before calling a major urgent for its security fixes, check whether the old major still gets them (`npm view <pkg> time`, then the changelog at the old line's newest tag). For a package that turns stored content into HTML, diff both versions over the stored content, the format's spec examples, and random mixes of the syntax's own pieces; check first that the random mixes find a difference you already know. Evidence: markdown-it 15's fixes were all in 14.4.0. Its links matched 14's on 25 posts, 652 CommonMark examples, and a hand-picked list once two options were set, but `/code-review` found five broken kinds of link, and 400,000 random texts then showed 10% differing. The first random generator was weak and reported none.
