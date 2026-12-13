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
- KC-5 [deferred] 2026-12-04 (new: kit-testing:mutation-testing): scoped mutation runs (`pest --mutate`, Stryker, Infection) on the classes a change touches; the coverage-driver requirement; telling equivalent mutants from missing tests; a CI check on changed files. `review-tests`' `mutate.sh` only covers hand-picked single-line mutations. Evidence: ROADMAP Phase 1 step 1 and the Phase 2 CI item; no local coverage driver.
  2026-12-13, chore/pest-mutate-check: a working CI recipe for Pest. `git diff --name-only --diff-filter=d origin/<base>...HEAD -- 'app/*.php'` (the pathspec recurses; needs `fetch-depth: 0`), joined with commas into `--path=`, which takes files as well as directories; `coverage: pcov` in setup-php. Without `--min`, surviving mutants exit 0, so a report-only check needs no `|| true`, and a real error still fails it. Grep `Mutations:`/`Score:` from `--colors=never` output into `$GITHUB_STEP_SUMMARY`.
- KC-6 [declined] 2026-12-04 (kit-dev:run-locally or new mutation-testing skill): `pecl install` of a C extension (PCOV) on Homebrew PHP fails with "'pcre2.h' file not found"; set `CPPFLAGS="-I$(brew --prefix pcre2)/include"`. Record the reinstall step, since a PHP minor upgrade drops PECL extensions. Evidence: PCOV install, 2026-12-04.
- KC-7 [declined] 2026-12-04 (new: kit-dev:debug): a debugging routine. Reproduce first (failing test or scratch check); rule out hidden environment state before code (rate limiters, cache, sessions, a stale build); read server-log timings as clues; confirm a guess in the framework's source, not from memory; bisect with git for regressions. Evidence: the 2FA setup PR's browser check failed on reruns. A 0.2 ms login POST with no password hashing pointed at the rate limiter, and Laravel's `ThrottleRequests::resolveRequestSignature` showed unnamed throttles share one per-user key, which was a real bug in the new route.
- KC-8 [covered kit#38] 2026-12-04 (kit-browser:browser-check): auth rate limiters persist between browser checks: run shared-user checks serially and clear the limiter keys
- KC-9 [covered kit#38] 2026-12-04 (kit-testing, review-tests or a new skill): sweep every route for rules that must always hold
- KC-10 [covered kit#40] 2026-12-04 (new: kit-ci:static-analysis): kit-ci:quality-gates covers adopting or tightening a checker
- KC-11 [deferred] 2026-12-04 (new: kit-dev:prune): prove code is dead before deleting it (routes, container bindings, dynamic calls, config), delete tests that exist only for it, and remove schema through a new migration with a CI rollback check. Evidence: ROADMAP Phase 2 (HasBatchOperations, ExplainQuery, index migrations).
- KC-12 [open] 2026-12-12 (kit-dev:work-step): when splitting work into several commits after `git rm`, the deletions are already staged, so check that each `git add <paths> && git commit` succeeded before the next one: if one `git add` fails (a pathspec for a file `git rm` already removed), the next commit sweeps in every staged deletion. Run `git status --short` before each commit, or `git reset` first and stage each commit's paths from scratch (`git add -A <paths>`). Evidence: chore/prune-backend, where a docs commit briefly held the whole code prune.
- KC-13 [open] 2026-12-12 (new: kit-dev:prune, with KC-11): to decide which database indexes are unused when production statistics don't exist, capture every query the test suite runs (a temporary `DB::listen` hook writing SQL and prepared bindings to a file, never committed), `EXPLAIN` each distinct query on a copy of the dev schema with `enable_seqscan = off` so the planner names the index it would pick, then drop the candidates on the copy and diff plans: any query that falls back to a sequential scan lost real index access. A full-index scan over a covering index's INCLUDE columns, with no key condition, is the planner dodging the disabled sequential scan, not real use. Small data shows which indexes can serve the queries, not their performance, and it hides indexes whose value is sort order: before dropping one the check calls unused, read its queries' filter, ORDER BY, and LIMIT. Evidence: chore/prune-indexes, 21 of the 43 indexes on four tables dropped with no query losing index access. The check also called the (post, parent, created_at) comment-thread index unused, but code review showed it serves the post page's unlimited, ordered comment load, so it stayed. Method in docs/architecture.md.
- KC-14 [open] 2026-12-12 (kit-testing:review-tests, mutation section): a test of "this write must NOT trigger X" (a guard against over-invalidation, an event that must not fire) needs a mutation that makes X fire on every write. It is easy to set up the write through an API that silently does nothing (an ORM's mass assignment dropping a non-fillable attribute, a setter on a frozen object), and the guard then passes against both the right code and the mutation. Evidence: fix/small-backend-fixes, where a blog-cache guard used `User::update(['last_active_at' => ...])`, which saved nothing, and survived an "invalidate on every update" mutation until it wrote the attribute the way the middleware does.
- KC-15 [open] 2026-12-12 (new: kit-dev:prune, with KC-11): to prove that removing a build input (a Tailwind `@source`, a glob in a bundler or content config) drops nothing the app uses, clear the caches it could read, build once with it and once without, and `cmp` the outputs: byte-identical clean builds settle it with no class-by-class audit. A build with warm caches shows what the stray input was adding. Evidence: chore/prune-leftovers, where `@source storage/framework/views` added about 15 KB of CSS from cached exception pages, and the clean builds with and without it were identical.
